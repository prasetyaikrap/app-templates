import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import * as metadataScraper from "metadata-scraper";
import { isBlockedAddress } from "../common/network-address";

// Reads the title and description of a web page, for link previews. It runs on the server (the browser
// can't read another site's page: CORS), and metadata-scraper is a Node package.
//
// It needs no sign-in: it only reads public pages and sends no cookies. The server opens an address a user typed, so it
// is guarded against being pointed at the internal network (SSRF):
//   - only http and https; an address that is, or resolves to, a private, loopback or link-local IP is refused. The
//     host is resolved and checked before each connection, and again on every redirect. (A DNS answer that changes
//     between that check and the connection is not caught: pinning the checked IP breaks HTTPS under Bun)
//   - at most MAX_REDIRECTS redirects, MAX_BYTES of the page, TIMEOUT_MS in all, and only an HTML answer
// metadata-scraper only parses the HTML we hand it; it never opens the address itself, because it would follow
// redirects without these checks. Any failure gives an empty result: the form just stays as the user filled it

const MAX_REDIRECTS = 3;
const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 5000;
const USER_AGENT = "Mozilla/5.0 (compatible; LinkPreview/1.0)";

// What a link's card shows: the page's title and description, its preview image and its site's icon ("" for what the
// page doesn't have)
export type LinkMetadata = {
	title: string;
	description: string;
	image: string;
	icon: string;
};

const EMPTY: LinkMetadata = { title: "", description: "", image: "", icon: "" };

type Page = { html: string; url: string };

// Whether every address a host resolves to is public. An IP written in the address is judged as it is
async function isPublicHost(host: string): Promise<boolean> {
	if (net.isIP(host)) return !isBlockedAddress(host);
	try {
		const answers = await dns.promises.lookup(host, { all: true });
		return (
			answers.length > 0 &&
			answers.every((item) => !isBlockedAddress(item.address))
		);
	} catch {
		return false;
	}
}

// Reads the first MAX_BYTES of an HTML page, following a few redirects, each one checked again
async function readPage(
	address: string,
	redirectsLeft: number,
): Promise<Page | null> {
	let url: URL;
	try {
		url = new URL(address);
	} catch {
		return null;
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") return null;

	// Checked before connecting, and for every redirect
	const host = url.hostname.replace(/^\[|\]$/g, "");
	if (!(await isPublicHost(host))) return null;

	return new Promise((resolve) => {
		const client = url.protocol === "https:" ? https : http;
		const request = client.get(
			url,
			{
				timeout: TIMEOUT_MS,
				headers: {
					"user-agent": USER_AGENT,
					accept: "text/html,application/xhtml+xml",
					// Plain text, so the bytes read are the page itself
					"accept-encoding": "identity",
				},
			},
			(response) => {
				const status = response.statusCode ?? 0;

				if (status >= 300 && status < 400 && response.headers.location) {
					response.resume();
					if (redirectsLeft <= 0) return resolve(null);
					let next: string;
					try {
						next = new URL(response.headers.location, url).toString();
					} catch {
						return resolve(null);
					}
					return resolve(readPage(next, redirectsLeft - 1));
				}

				const contentType = String(response.headers["content-type"] ?? "");
				if (status < 200 || status >= 300 || !/html/i.test(contentType)) {
					response.resume();
					return resolve(null);
				}

				const chunks: Buffer[] = [];
				let size = 0;
				const finish = () =>
					resolve({
						html: Buffer.concat(chunks).toString("utf8"),
						url: url.toString(),
					});
				response.on("data", (chunk: Buffer) => {
					size += chunk.length;
					chunks.push(chunk);
					// Titles and descriptions sit in the head: the rest of a big page isn't needed
					if (size >= MAX_BYTES) {
						request.destroy();
						finish();
					}
				});
				response.on("end", finish);
				response.on("error", () =>
					resolve(
						chunks.length > 0
							? {
									html: Buffer.concat(chunks).toString("utf8"),
									url: url.toString(),
								}
							: null,
					),
				);
			},
		);
		request.on("timeout", () => {
			request.destroy();
			resolve(null);
		});
		request.on("error", () => resolve(null));
	});
}

// metadata-scraper is a CommonJS package whose default export can arrive as the module or as the function itself,
// depending on how the server bundles it
type GetMetaData = (
	input: Partial<metadataScraper.Options>,
) => Promise<metadataScraper.MetaData>;
function getScraper(): GetMetaData {
	const mod = metadataScraper as unknown as { default?: unknown };
	const candidate = mod.default as
		| { default?: unknown }
		| GetMetaData
		| undefined;
	if (typeof candidate === "function") return candidate;
	return (candidate?.default ?? candidate) as GetMetaData;
}

const clean = (value: string | undefined, max: number) =>
	(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// An image or icon address is kept only when it is a web address
const webAddress = (value: string | undefined) => {
	try {
		const url = new URL(value ?? "");
		const isWeb = url.protocol === "http:" || url.protocol === "https:";
		return isWeb && url.toString().length <= 2048 ? url.toString() : "";
	} catch {
		return "";
	}
};

export async function getLinkMetadataServerFn(
	address: string,
): Promise<LinkMetadata> {
	try {
		const page = await readPage(address.trim(), MAX_REDIRECTS);
		if (!page) return EMPTY;

		const metadata = await getScraper()({ url: page.url, html: page.html });
		return {
			title: clean(metadata.title, 255),
			description: clean(metadata.description, 500),
			image: webAddress(metadata.image),
			icon: webAddress(metadata.icon),
		};
	} catch {
		return EMPTY;
	}
}
