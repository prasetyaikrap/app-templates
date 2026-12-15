import Cookies from "js-cookie";
import type { CookieType } from "@/types";

// Delays calling `callback` until `timeout` ms after the last call. The returned function has `cancel()` to drop a
// pending call, e.g. on unmount
export function debounce<T extends (...args: never[]) => void>(
	callback: T,
	timeout = 300,
): ((...args: Parameters<T>) => void) & { cancel: () => void } {
	let timer: ReturnType<typeof setTimeout> | undefined;

	const debounced = (...args: Parameters<T>) => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			callback(...args);
		}, timeout);
	};
	debounced.cancel = () => {
		clearTimeout(timer);
		timer = undefined;
	};

	return debounced;
}

type NumberFormatOptions = {
	absoluteFormat?: boolean;
	locales?: Intl.LocalesArgument;
} & Intl.NumberFormatOptions;

export const IntlNumberFormat = (
	value: number,
	options?: NumberFormatOptions,
) => {
	const locales = options?.locales ?? "id-ID";
	const numberFormat = new Intl.NumberFormat(locales, {
		...options,
	}).format(Math.abs(value));

	if (options?.absoluteFormat && value < 0) return `(${numberFormat})`;
	return numberFormat;
};

type DownloadBlobFileProps = {
	file: Blob;
	filename?: string;
};
export function downloadBlobFile({
	file,
	filename = "file",
}: DownloadBlobFileProps) {
	const url = URL.createObjectURL(file);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(url);
}

export async function setCookies(cookieItems: CookieType[]) {
	const defaultMaxAge = 365;
	cookieItems.forEach(({ name, value, ...cookie }) => {
		Cookies.set(name, value, {
			path: "/",
			secure: true,
			expires: defaultMaxAge,
			...cookie,
		});
	});
}

export async function getCookies(keys: string[]) {
	return keys.map((key) => ({
		name: key,
		value: Cookies.get(key),
	}));
}

export async function deleteCookies(keys: string[]) {
	keys.map((key) => Cookies.remove(key));
}

// Date formatting utility
export function formatDate(dateStr: string) {
	return new Date(dateStr).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
	});
}

export function convertToSlug(text: string) {
	return text
		.normalize("NFD") // Separate accents from letters
		.replace(/[\u0300-\u036f]/g, "") // Remove the accent marks
		.toLowerCase()
		.trim()
		.replace(/\s+/g, "-")
		.replace(/[^\w-]+/g, "")
		.replace(/--+/g, "-");
}

// Puts text on the clipboard, falling back to execCommand on insecure pages. False when the browser refuses
export async function copyText(text: string): Promise<boolean> {
	try {
		if (navigator.clipboard?.writeText) {
			await navigator.clipboard.writeText(text);
			return true;
		}
	} catch {
		// Falls through to the copy command
	}

	try {
		const field = document.createElement("textarea");
		field.value = text;
		field.setAttribute("readonly", "");
		field.style.position = "fixed";
		field.style.opacity = "0";
		document.body.appendChild(field);
		field.select();
		try {
			return document.execCommand("copy");
		} finally {
			document.body.removeChild(field);
		}
	} catch {
		return false;
	}
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// "just now", "5 min ago", "3 h ago", "2 d ago", else a short date; "" for an invalid date
export function formatRelativeTime(value: string | Date): string {
	const date = new Date(value);
	const diff = Date.now() - date.getTime();
	if (Number.isNaN(diff)) return "";
	if (diff < MINUTE) return "just now";
	if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
	if (diff < DAY) return `${Math.floor(diff / HOUR)} h ago`;
	if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} d ago`;
	const day = date.toLocaleDateString("en-GB", {
		day: "numeric",
		month: "short",
	});
	const time = date.toLocaleTimeString("en-GB", {
		hour: "2-digit",
		minute: "2-digit",
	});
	return `${day}, ${time}`;
}

// 512 B, 1.5 KB, 2.3 MB
export function formatFileSize(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isImageMimeType(mimeType?: string): boolean {
	return Boolean(mimeType?.startsWith("image/"));
}

// Images, PDFs and plain text: files the browser can show as they are
export function isPreviewableMimeType(mimeType?: string): boolean {
	if (!mimeType) return false;
	return (
		mimeType === "application/pdf" ||
		mimeType.startsWith("text/") ||
		isImageMimeType(mimeType)
	);
}

// True when the user asked the OS to reduce motion; false on the server
export function prefersReducedMotion(): boolean {
	if (typeof window === "undefined" || !window.matchMedia) return false;
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
