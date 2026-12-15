import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import type { Queries } from "@/services/commons/models/queries";
import { configurationsTable as t } from "@/services/infrastructures/databases/postgres/schema";
import { applyQueries, type ColumnMap, newQueryListMetadata } from "./queries";

const dialect = new PgDialect();
const render = (sql: Parameters<PgDialect["sqlToQuery"]>[0] | undefined) => {
	if (!sql) throw new Error("expected a condition");
	return dialect.sqlToQuery(sql);
};

const columns: ColumnMap = {
	key: t.key,
	app_group: t.app_group,
	created_at: t.created_at,
};

const queries = (overrides: Partial<Queries>): Queries => ({
	filters: [],
	sorters: [],
	page: 1,
	limit: 10,
	...overrides,
});

describe("applyQueries", () => {
	it("returns no condition for no filters", () => {
		expect(applyQueries(columns, queries({})).where).toBeUndefined();
	});

	it("splits a comma separated slice-in value", () => {
		const { where } = applyQueries(
			columns,
			queries({
				filters: [{ column: "key", operator: "slice-in", value: "a, b,,c" }],
			}),
		);
		const { sql, params } = render(where);
		expect(sql).toContain(" in ($1, $2, $3)");
		expect(params).toEqual(["a", "b", "c"]);
	});

	it("skips an empty slice-in list instead of emitting IN ()", () => {
		const { where } = applyQueries(
			columns,
			queries({
				filters: [{ column: "key", operator: "slice-in", value: [] }],
			}),
		);
		expect(where).toBeUndefined();
	});

	it("escapes wildcards in ilike", () => {
		const { where } = applyQueries(
			columns,
			queries({
				filters: [{ column: "app_group", operator: "ilike", value: "50%_x" }],
			}),
		);
		expect(render(where).params).toEqual(["%50\\%\\_x%"]);
	});

	it("builds an or across ';' separated columns", () => {
		const { where } = applyQueries(
			columns,
			queries({
				filters: [{ column: "key;app_group", operator: "or", value: "x" }],
			}),
		);
		const { sql, params } = render(where);
		expect(sql).toContain(" or ");
		expect(params).toEqual(["x", "x"]);
	});

	it("rejects malformed values with a ClientError", () => {
		expect(() =>
			applyQueries(
				columns,
				queries({
					filters: [{ column: "created_at", operator: "between", value: "x" }],
				}),
			),
		).toThrow('Filter "created_at" expects a list of two values');
	});

	it("throws a plain error for a column the repository doesn't expose", () => {
		expect(() =>
			applyQueries(
				columns,
				queries({ filters: [{ column: "nope", operator: "equal", value: 1 }] }),
			),
		).toThrow('Unknown query column "nope"');
	});

	it("orders by resolved columns, with '-' meaning descending", () => {
		const { orderBy } = applyQueries(
			columns,
			queries({ sorters: ["-created_at", "key"] }),
		);
		expect(orderBy.map((o) => render(o).sql)).toEqual([
			'"configurations"."created_at" desc',
			'"configurations"."key" asc',
		]);
	});

	it("computes limit and offset from page, and limit 0 means no limit", () => {
		const paged = applyQueries(columns, queries({ page: 3, limit: 5 }));
		expect([paged.limit, paged.offset]).toEqual([5, 10]);
		const all = applyQueries(columns, queries({ limit: 0 }));
		expect([all.limit, all.offset]).toEqual([undefined, undefined]);
	});
});

describe("newQueryListMetadata", () => {
	it("computes pages", () => {
		expect(newQueryListMetadata(23, 10, 2)).toEqual({
			total_count: 23,
			total_page: 3,
			current_page: 2,
			per_page: 10,
		});
	});

	it("collapses to one page without a limit", () => {
		expect(newQueryListMetadata(23, undefined, 1)).toEqual({
			total_count: 23,
			total_page: 1,
			current_page: 1,
			per_page: 23,
		});
	});
});
