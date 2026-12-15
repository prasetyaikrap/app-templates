import { z } from "zod";

export const OPERATORS = [
	"equal",
	"not-equal",
	"ilike",
	"like",
	"starts-with",
	"ends-with",
	"slice-in",
	"slice-not-in",
	"greater-than",
	"greater-than-or-equal-to",
	"less-than",
	"less-than-or-equal-to",
	"between",
	"not-between",
	"is-null",
	"is-not-null",
	"null-conditional",
	"boolean",
	"or",
] as const;

export type Operator = (typeof OPERATORS)[number];

export const DEFAULT_LIMIT = 10;

// List request, as built by generateParams with useQueryField. _limit 0 returns every row
export const queriesSchema = z.object({
	queries: z.string().optional(),
	_sort: z.string().optional(),
	_page: z.number().int().min(1).optional(),
	_limit: z.number().int().min(0).optional(),
});

export type QueriesRequest = z.infer<typeof queriesSchema>;

// Allowlist of a usecase. column defaults to the key; "or" takes several, separated by ";"
export type QueriesItem = {
	column?: string;
	operator: Operator;
	default?: unknown;
};

export type SortItem = {
	column?: string;
	default?: boolean;
	descending?: boolean;
};

export type QueriesOptions = {
	filters?: Record<string, QueriesItem>;
	sorts?: Record<string, SortItem>;
};

export type FilterQueries = {
	column: string;
	operator: Operator;
	value: unknown;
};

// Request after the allowlist is applied. limit 0 means no limit
export type Queries = {
	filters: FilterQueries[];
	sorters: string[];
	page: number;
	limit: number;
};

export type QueryListMetadata = {
	total_count: number;
	total_page: number;
	current_page: number;
	per_page: number;
};
