import { describe, expect, it } from "vitest";
import { isUnauthorizedError } from "./api-error";

describe("isUnauthorizedError", () => {
	it("is true only for an API error with code 401", () => {
		expect(isUnauthorizedError({ code: 401, message: "no" })).toBe(true);
		expect(isUnauthorizedError({ code: 403, message: "no" })).toBe(false);
		expect(isUnauthorizedError({ code: 500, message: "no" })).toBe(false);
	});

	it("is false for anything that is not an API error", () => {
		expect(isUnauthorizedError(undefined)).toBe(false);
		expect(isUnauthorizedError(null)).toBe(false);
		expect(isUnauthorizedError(new Error("boom"))).toBe(false);
		expect(isUnauthorizedError("401")).toBe(false);
	});
});
