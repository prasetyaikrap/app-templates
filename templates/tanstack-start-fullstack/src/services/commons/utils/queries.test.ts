import { describe, expect, it } from "vitest";
import { defineQueries, generateFilterQueries } from "./queries";

const options = defineQueries({
	filters: {
		key: { operator: "slice-in" },
		group: { column: "app_group", operator: "ilike" },
		either: { column: "key;app_group", operator: "or" },
		fixed: { column: "app_group", operator: "equal", default: "web" },
	},
	sorts: {
		key: { default: true },
		created: { column: "created_at" },
	},
});

describe("generateFilterQueries", () => {
	it("applies the default limit, page and default filters without a request", () => {
		expect(generateFilterQueries(undefined, options)).toEqual({
			filters: [{ column: "app_group", operator: "equal", value: "web" }],
			sorters: ["key"],
			page: 1,
			limit: 10,
		});
	});

	it("maps filter keys to their column and keeps the operator", () => {
		const { filters } = generateFilterQueries(
			{ queries: JSON.stringify({ key: "a,b", group: "x", either: "y" }) },
			options,
		);
		expect(filters).toEqual([
			{ column: "key", operator: "slice-in", value: "a,b" },
			{ column: "app_group", operator: "ilike", value: "x" },
			{ column: "key;app_group", operator: "or", value: "y" },
			{ column: "app_group", operator: "equal", value: "web" },
		]);
	});

	it("lets the request override a default", () => {
		const { filters } = generateFilterQueries(
			{ queries: JSON.stringify({ fixed: "api" }) },
			options,
		);
		expect(filters).toEqual([
			{ column: "app_group", operator: "equal", value: "api" },
		]);
	});

	it("ignores filter keys and empty values outside the allowlist", () => {
		const { filters } = generateFilterQueries(
			{
				queries: JSON.stringify({
					password: "x",
					key: "",
					group: null,
					fixed: "api",
				}),
			},
			options,
		);
		expect(filters.map((f) => f.column)).toEqual(["app_group"]);
	});

	it("keeps allowed sorts, maps columns and falls back to the default", () => {
		expect(
			generateFilterQueries({ _sort: "-created,nope" }, options).sorters,
		).toEqual(["-created_at"]);
		expect(generateFilterQueries({ _sort: "nope" }, options).sorters).toEqual([
			"key",
		]);
	});

	it("passes page and limit through, and limit 0 stays 0", () => {
		const queries = generateFilterQueries({ _page: 3, _limit: 0 }, options);
		expect([queries.page, queries.limit]).toEqual([3, 0]);
	});

	it("rejects queries that aren't a JSON object", () => {
		for (const queries of ["{oops", "[1]", "null", "3"]) {
			expect(() => generateFilterQueries({ queries }, options)).toThrow(
				"queries must be a JSON object",
			);
		}
	});
});
