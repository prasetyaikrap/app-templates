import type { BaseKey, CrudFilter, CrudSort } from "@/types";
import { HTTPError } from "@/utils";
import type {
	BaseResourceKeys,
	DataProvider,
	GetListMetaQuery,
	ResponseBody,
	ResponsesBody,
} from "./type";

export type ShowcaseStatus = "active" | "paused" | "archived";

export type ShowcaseItem = {
	id: string;
	name: string;
	owner: string;
	status: ShowcaseStatus;
	amount: number;
	created_at: string;
};

export type ShowcaseComment = {
	id: string;
	author: string;
	text: string;
};

type ShowcaseResourceKeys =
	| BaseResourceKeys
	| "showcaseItems"
	| "showcaseComments"
	| "showcaseReply";

const LATENCY_MS = 350;
const COMMENT_PAGE_SIZE = 5;
const OWNERS = ["Ada", "Grace", "Linus", "Margaret", "Dennis"];
const STATUSES: ShowcaseStatus[] = ["active", "paused", "archived"];

function createSeed(): ShowcaseItem[] {
	return Array.from({ length: 47 }, (_, index) => ({
		id: String(index + 1),
		name: `Item ${String(index + 1).padStart(2, "0")}`,
		owner: OWNERS[index % OWNERS.length],
		status: STATUSES[index % STATUSES.length],
		amount: ((index * 7919) % 9000) + 100,
		created_at: new Date(2026, 0, 1 + index).toISOString(),
	}));
}

const comments: ShowcaseComment[] = Array.from({ length: 23 }, (_, index) => ({
	id: String(index + 1),
	author: OWNERS[index % OWNERS.length],
	text: `Comment number ${index + 1}`,
}));

function wait(ms: number, signal?: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		const timer = setTimeout(resolve, ms);
		signal?.addEventListener(
			"abort",
			() => {
				clearTimeout(timer);
				reject(new DOMException("Aborted", "AbortError"));
			},
			{ once: true },
		);
	});
}

function notFound(resource: string): HTTPError {
	return new HTTPError(`Resource "${resource}" not found`, 404, undefined);
}

function applyFilters(items: ShowcaseItem[], filters: CrudFilter[] = []) {
	return filters.reduce((result, { field, value }) => {
		if (value === undefined || value === null || value === "") return result;
		const wanted = String(value).toLowerCase().split(",");
		return result.filter((item) => {
			const actual = String(item[field as keyof ShowcaseItem]).toLowerCase();
			return field === "name" || field === "owner"
				? actual.includes(wanted[0])
				: wanted.includes(actual);
		});
	}, items);
}

function applySorters(items: ShowcaseItem[], sorters: CrudSort[] = []) {
	if (sorters.length === 0) return items;
	return [...items].sort((a, b) => {
		for (const { field, order } of sorters) {
			const left = a[field as keyof ShowcaseItem];
			const right = b[field as keyof ShowcaseItem];
			if (left === right) continue;
			const result = left > right ? 1 : -1;
			return order === "desc" ? -result : result;
		}
		return 0;
	});
}

// An in-memory data provider for the showcase page: no network, the data lives in this module (reload to reset it).
// Copy it as the starting point of a real provider: each method gets { resource, ... } and answers in the
// `{ code, message, data, metadata }` envelope the hooks expect
export function showcaseProvider(): DataProvider<ShowcaseResourceKeys> {
	let items = createSeed();

	const ok = <T>(data: T): ResponseBody<T> => ({
		code: 200,
		message: "Success",
		data,
	});

	return {
		getList: async ({ resource, filters, sorters, pagination, meta }) => {
			if (resource === "showcaseComments") {
				await wait(LATENCY_MS, meta?.signal);
				const start = Number(meta?.cursor ?? 0);
				const next = start + COMMENT_PAGE_SIZE;
				return {
					code: 200,
					message: "Success",
					data: comments.slice(start, next),
					metadata: {
						total_count: comments.length,
						total_page: Math.ceil(comments.length / COMMENT_PAGE_SIZE),
						current_page: start / COMMENT_PAGE_SIZE + 1,
						per_page: COMMENT_PAGE_SIZE,
						next_cursor: next < comments.length ? String(next) : null,
					},
				} satisfies ResponsesBody<ShowcaseComment>;
			}
			if (resource !== "showcaseItems") throw notFound(resource);
			await wait(LATENCY_MS, meta?.signal);
			const rows = applySorters(applyFilters(items, filters), sorters);
			const pageSize = pagination?.pageSize ?? 10;
			const currentPage = pagination?.currentPage ?? 1;
			const page = rows.slice(
				(currentPage - 1) * pageSize,
				currentPage * pageSize,
			);
			return {
				code: 200,
				message: "Success",
				data: page,
				metadata: {
					total_count: rows.length,
					total_page: Math.max(1, Math.ceil(rows.length / pageSize)),
					current_page: currentPage,
					per_page: pageSize,
				},
			} satisfies ResponsesBody<ShowcaseItem>;
		},
		getOne: async ({ resource, id, meta }) => {
			await wait(LATENCY_MS, meta?.signal);
			if (resource === "showcaseItems") {
				const item = items.find((candidate) => candidate.id === String(id));
				if (!item) throw new HTTPError("Item not found", 404, undefined);
				return ok(item);
			}
			throw notFound(resource);
		},
		create: async ({ resource, variables }) => {
			if (resource !== "showcaseItems") throw notFound(resource);
			await wait(LATENCY_MS);
			const item: ShowcaseItem = {
				id: String(Date.now()),
				name: "New item",
				owner: "You",
				status: "active",
				amount: 0,
				created_at: new Date().toISOString(),
				...(variables as Partial<ShowcaseItem>),
			};
			items = [item, ...items];
			return ok(item);
		},
		update: async ({ resource, id, variables }) => {
			if (resource !== "showcaseItems") throw notFound(resource);
			await wait(LATENCY_MS);
			const index = items.findIndex(
				(item) => item.id === String(id as BaseKey),
			);
			if (index < 0) throw new HTTPError("Item not found", 404, undefined);
			items[index] = {
				...items[index],
				...(variables as Partial<ShowcaseItem>),
			};
			return ok(items[index]);
		},
		delete: async ({ resource, id }) => {
			if (resource !== "showcaseItems") throw notFound(resource);
			await wait(LATENCY_MS);
			items = items.filter((item) => item.id !== String(id as BaseKey));
			return ok({ id });
		},
		stream: async ({ resource, variables, meta }) => {
			if (resource !== "showcaseReply") throw notFound(resource);
			const prompt = String((variables as { prompt?: string })?.prompt ?? "");
			const reply = `You asked "${prompt}". This reply is streamed token by token from the in-memory showcase provider, the same way a real server-sent events endpoint would send it.`;
			const tokens = reply.match(/\S+\s*/g) ?? [];
			const encoder = new TextEncoder();
			const send = (event: string, data: unknown) =>
				encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

			const stream = new ReadableStream<Uint8Array>({
				async start(controller) {
					try {
						for (const token of tokens) {
							await wait(60, meta?.signal);
							controller.enqueue(send("token", { token }));
						}
						controller.enqueue(send("complete", reply));
						controller.close();
					} catch {
						controller.close();
					}
				},
			});
			return { data: stream };
		},
	};
}

export type ShowcaseListMeta = GetListMetaQuery;
