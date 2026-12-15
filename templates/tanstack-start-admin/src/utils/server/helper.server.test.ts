import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
	request: {} as Request,
	jar: {} as Record<string, string>,
	setCookie: vi.fn(),
	deleteCookie: vi.fn(),
	getCookie: vi.fn((name: string) => server.jar[name]),
	getRequest: vi.fn(() => server.request),
	setResponseHeader: vi.fn(),
}));

vi.mock("@tanstack/react-start/server", () => ({
	setCookie: server.setCookie,
	deleteCookie: server.deleteCookie,
	getCookie: server.getCookie,
	getRequest: server.getRequest,
	setResponseHeader: server.setResponseHeader,
}));

import {
	deleteCookiesServerFn,
	getCookiesServerFn,
	setCookiesServerFn,
} from "./helper.server";

beforeEach(() => {
	vi.clearAllMocks();
	server.request = new Request("http://app.test/");
	server.jar = { access: "old-access", refresh: "old-refresh" };
});

describe("setCookiesServerFn", () => {
	it("writes httpOnly cookies on / and keeps the options it is given", async () => {
		await setCookiesServerFn([
			{ name: "access", value: "a", maxAge: 600, sameSite: "lax" },
		]);

		expect(server.setCookie).toHaveBeenCalledWith(
			"access",
			"a",
			expect.objectContaining({
				httpOnly: true,
				path: "/",
				maxAge: 600,
				sameSite: "lax",
			}),
		);
	});

	it("sets Secure only in production", async () => {
		vi.stubEnv("NODE_ENV", "production");
		await setCookiesServerFn([{ name: "access", value: "a" }]);
		vi.stubEnv("NODE_ENV", "development");
		await setCookiesServerFn([{ name: "access", value: "b" }]);
		vi.unstubAllEnvs();

		expect(server.setCookie.mock.calls[0][2].secure).toBe(true);
		expect(server.setCookie.mock.calls[1][2].secure).toBe(false);
	});
});

describe("getCookiesServerFn", () => {
	it("reads the cookies of the request and marks the answer as not cacheable", async () => {
		const result = await getCookiesServerFn(["access", "missing"]);

		expect(result).toEqual([
			{ name: "access", value: "old-access" },
			{ name: "missing", value: undefined },
		]);
		expect(server.setResponseHeader).toHaveBeenCalledWith(
			"Cache-Control",
			"no-store",
		);
	});

	it("sees a cookie written earlier in the same request instead of the request's old one", async () => {
		await setCookiesServerFn([
			{ name: "access", value: "new-access" },
			{ name: "refresh", value: "new-refresh" },
		]);

		expect(await getCookiesServerFn(["access", "refresh"])).toEqual([
			{ name: "access", value: "new-access" },
			{ name: "refresh", value: "new-refresh" },
		]);
	});

	it("sees a cookie removed earlier in the same request as not set", async () => {
		await deleteCookiesServerFn([{ name: "refresh" }]);

		expect(await getCookiesServerFn(["refresh", "access"])).toEqual([
			{ name: "refresh", value: undefined },
			{ name: "access", value: "old-access" },
		]);
		expect(server.deleteCookie).toHaveBeenCalledWith(
			"refresh",
			expect.objectContaining({ path: "/" }),
		);
	});

	it("keeps the changes of one request out of the next one", async () => {
		await setCookiesServerFn([{ name: "access", value: "new-access" }]);

		server.request = new Request("http://app.test/other");

		expect(await getCookiesServerFn(["access"])).toEqual([
			{ name: "access", value: "old-access" },
		]);
	});
});
