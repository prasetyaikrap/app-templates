import { describe, expect, it } from "vitest";
import { getSafeRedirect } from "./redirect";

describe("getSafeRedirect", () => {
	it("keeps same-site paths", () => {
		expect(getSafeRedirect("/dashboard")).toBe("/dashboard");
		expect(getSafeRedirect("/projects/1?tab=a#b")).toBe("/projects/1?tab=a#b");
	});

	it("drops anything that could leave the site", () => {
		for (const value of [
			"https://evil.example",
			"//evil.example",
			"/\\evil.example",
			"evil.example",
			"",
			undefined,
			42,
		]) {
			expect(getSafeRedirect(value)).toBeUndefined();
		}
	});

	it("drops control characters, which browsers remove from URLs", () => {
		for (const value of [
			"/\t/evil.example",
			"/\n/evil.example",
			"/\r/evil.example",
			"/\u0000/evil.example",
			"/ok\u007f",
		]) {
			expect(getSafeRedirect(value)).toBeUndefined();
		}
	});

	it("keeps encoded characters, which stay inside the path", () => {
		expect(getSafeRedirect("/%2F/evil.example")).toBe("/%2F/evil.example");
		expect(getSafeRedirect("/a%0Ab")).toBe("/a%0Ab");
	});
});
