import {
	and,
	asc,
	between,
	type Column,
	desc,
	eq,
	gt,
	gte,
	ilike,
	inArray,
	isNotNull,
	isNull,
	like,
	lt,
	lte,
	ne,
	notBetween,
	notInArray,
	or,
	type SQL,
	type SQLWrapper,
} from "drizzle-orm";
import type {
	FilterQueries,
	Queries,
	QueryListMetadata,
} from "@/services/commons/models/queries";
import { ClientError } from "@/services/commons/utils/exceptions";

type QueryColumn = Column | SQL;

// Logical column name -> drizzle column
export type ColumnMap = Record<string, QueryColumn>;

export type BuiltQueries = {
	where: SQL | undefined;
	orderBy: SQL[];
	limit: number | undefined;
	offset: number | undefined;
	page: number;
};

function fail(key: string, expected: string): never {
	throw new ClientError(`Filter "${key}" expects ${expected}`);
}

function toList(key: string, value: unknown): unknown[] {
	if (Array.isArray(value)) return value;
	if (typeof value === "string") {
		return value
			.split(",")
			.map((item) => item.trim())
			.filter(Boolean);
	}
	return fail(key, "a list or a comma separated string");
}

function toPair(key: string, value: unknown): [unknown, unknown] {
	if (Array.isArray(value) && value.length === 2) return [value[0], value[1]];
	return fail(key, "a list of two values");
}

function toBoolean(key: string, value: unknown): boolean {
	if (typeof value === "boolean") return value;
	if (value === "true") return true;
	if (value === "false") return false;
	return fail(key, "a boolean");
}

function toText(key: string, value: unknown): string {
	if (typeof value === "string" || typeof value === "number") {
		return String(value);
	}
	return fail(key, "a string");
}

// User-typed % and _ are literals, not wildcards
function escapeLike(value: string): string {
	return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function resolve(columns: ColumnMap, name: string): QueryColumn {
	const column = columns[name];
	if (!column) throw new Error(`Unknown query column "${name}"`);
	return column;
}

function buildFilter(
	columns: ColumnMap,
	{ column: name, operator, value }: FilterQueries,
): SQL | undefined {
	if (operator === "or") {
		return or(
			...name
				.split(";")
				.map((part) => eq(resolve(columns, part) as SQLWrapper, value)),
		);
	}

	const column = resolve(columns, name) as Column;
	const v = (input: unknown) => input as never;

	switch (operator) {
		case "equal":
			return eq(column, v(value));
		case "not-equal":
			return ne(column, v(value));
		case "ilike":
			return ilike(column, `%${escapeLike(toText(name, value))}%`);
		case "like":
			return like(column, `%${escapeLike(toText(name, value))}%`);
		case "starts-with":
			return like(column, `${escapeLike(toText(name, value))}%`);
		case "ends-with":
			return like(column, `%${escapeLike(toText(name, value))}`);
		case "slice-in": {
			const list = toList(name, value);
			// IN () is invalid SQL
			return list.length > 0 ? inArray(column, list.map(v)) : undefined;
		}
		case "slice-not-in": {
			const list = toList(name, value);
			return list.length > 0 ? notInArray(column, list.map(v)) : undefined;
		}
		case "greater-than":
			return gt(column, v(value));
		case "greater-than-or-equal-to":
			return gte(column, v(value));
		case "less-than":
			return lt(column, v(value));
		case "less-than-or-equal-to":
			return lte(column, v(value));
		case "between": {
			const [from, to] = toPair(name, value);
			return between(column, v(from), v(to));
		}
		case "not-between": {
			const [from, to] = toPair(name, value);
			return notBetween(column, v(from), v(to));
		}
		// Applied only when the value is true
		case "is-null":
			return toBoolean(name, value) ? isNull(column) : undefined;
		case "is-not-null":
			return toBoolean(name, value) ? isNotNull(column) : undefined;
		case "null-conditional":
			return toBoolean(name, value) ? isNull(column) : isNotNull(column);
		case "boolean":
			return eq(column, toBoolean(name, value) as never);
	}
}

// Turns Queries into drizzle where, orderBy, limit and offset
export function applyQueries(
	columns: ColumnMap,
	queries: Queries | undefined,
): BuiltQueries {
	const conditions = (queries?.filters ?? [])
		.map((filter) => buildFilter(columns, filter))
		.filter((condition): condition is SQL => condition !== undefined);

	const orderBy = (queries?.sorters ?? []).map((sorter) => {
		const descending = sorter.startsWith("-");
		const column = resolve(columns, descending ? sorter.slice(1) : sorter);
		return descending ? desc(column as SQLWrapper) : asc(column as SQLWrapper);
	});

	const limit = queries?.limit ?? 0;
	const page = queries?.page ?? 1;

	return {
		where: conditions.length > 0 ? and(...conditions) : undefined,
		orderBy,
		limit: limit > 0 ? limit : undefined,
		offset: limit > 0 ? (page - 1) * limit : undefined,
		page,
	};
}

export function newQueryListMetadata(
	totalCount: number,
	limit: number | undefined,
	page: number,
): QueryListMetadata {
	if (!limit) {
		return {
			total_count: totalCount,
			total_page: 1,
			current_page: 1,
			per_page: totalCount,
		};
	}
	return {
		total_count: totalCount,
		total_page: Math.max(1, Math.ceil(totalCount / limit)),
		current_page: page,
		per_page: limit,
	};
}
