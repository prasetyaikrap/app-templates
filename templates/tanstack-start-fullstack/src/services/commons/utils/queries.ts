import {
	DEFAULT_LIMIT,
	type Queries,
	type QueriesOptions,
	type QueriesRequest,
} from "@/services/commons/models/queries";
import { ClientError } from "./exceptions";

// Identity helper that type-checks an allowlist
export function defineQueries<T extends QueriesOptions>(options: T): T {
	return options;
}

function parseFilters(queries: string | undefined): Record<string, unknown> {
	if (!queries) return {};
	try {
		const parsed: unknown = JSON.parse(queries);
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
			return parsed as Record<string, unknown>;
		}
	} catch {}
	throw new ClientError("queries must be a JSON object");
}

// Applies a usecase's allowlist and defaults to a request
export function generateFilterQueries(
	request: QueriesRequest | undefined,
	options: QueriesOptions,
	defaultLimit = DEFAULT_LIMIT,
): Queries {
	const requested = parseFilters(request?.queries);
	const filters: Queries["filters"] = [];
	for (const [key, item] of Object.entries(options.filters ?? {})) {
		const value = requested[key] ?? item.default;
		if (value === undefined || value === null || value === "") continue;
		filters.push({
			column: item.column ?? key,
			operator: item.operator,
			value,
		});
	}

	const sorts = options.sorts ?? {};
	const sorters: string[] = [];
	for (const field of (request?._sort ?? "").split(",")) {
		const clean = field.trim();
		const descending = clean.startsWith("-");
		const key = descending ? clean.slice(1) : clean;
		const item = sorts[key];
		if (!key || !item) continue;
		sorters.push(`${descending ? "-" : ""}${item.column ?? key}`);
	}
	if (sorters.length === 0) {
		for (const [key, item] of Object.entries(sorts)) {
			if (item.default) {
				sorters.push(`${item.descending ? "-" : ""}${item.column ?? key}`);
			}
		}
	}

	return {
		filters,
		sorters,
		page: request?._page ?? 1,
		limit: request?._limit ?? defaultLimit,
	};
}
