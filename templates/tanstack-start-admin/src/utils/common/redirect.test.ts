import { describe, expect, it } from "vitest";
import { getRedirectTarget, getSafeRedirect } from "./redirect";

describe("getSafeRedirect", () => {
	it("accepts same-site paths with query and hash", () => {
		expect(getSafeRedirect("/projects/1?tab=a#x")).toBe("/projects/1?tab=a#x");
	});

	it("rejects anything that could leave the site", () => {
		expect(getSafeRedirect("//evil.example")).toBeUndefined();
		expect(getSafeRedirect("/\\evil.example")).toBeUndefined();
		expect(getSafeRedirect("https://evil.example")).toBeUndefined();
		expect(getSafeRedirect("javascript:alert(1)")).toBeUndefined();
		expect(getSafeRedirect("evil.example")).toBeUndefined();
		expect(getSafeRedirect(undefined)).toBeUndefined();
		expect(getSafeRedirect(42)).toBeUndefined();
	});
});

describe("getSafeRedirect control characters", () => {
	it("rejects tabs, newlines and other control characters, which browsers drop from URLs", () => {
		expect(getSafeRedirect("/\t/evil.example")).toBeUndefined();
		expect(getSafeRedirect("/\n/evil.example")).toBeUndefined();
		expect(getSafeRedirect("/\r/evil.example")).toBeUndefined();
		expect(getSafeRedirect("/\u0000/evil.example")).toBeUndefined();
		expect(getSafeRedirect("/ok\u007f")).toBeUndefined();
	});

	it("accepts encoded characters, which stay inside the path", () => {
		expect(getSafeRedirect("/%2F/evil.example")).toBe("/%2F/evil.example");
		expect(getSafeRedirect("/a%0Ab")).toBe("/a%0Ab");
	});
});

describe("getRedirectTarget", () => {
	it("defaults to the dashboard", () => {
		expect(getRedirectTarget(undefined)).toBe("/dashboard");
		expect(getRedirectTarget("//evil.example")).toBe("/dashboard");
		expect(getRedirectTarget("/\t/evil.example")).toBe("/dashboard");
	});

	it("keeps a safe target", () => {
		expect(getRedirectTarget("/settings")).toBe("/settings");
	});
});
