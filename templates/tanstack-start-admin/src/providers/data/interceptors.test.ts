import { afterEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({
	getAccessToken: vi.fn(),
	refreshSession: vi.fn(),
}));

vi.mock("@/providers/authentications/session", () => session);

import {
	authRequestInterceptor,
	authResponseInterceptor,
} from "./interceptors";

function responseWithUrl(status: number) {
	const res = new Response(null, { status });
	Object.defineProperty(res, "url", { value: "http://api.test/users" });
	return res;
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.clearAllMocks();
});

describe("authRequestInterceptor", () => {
	it("adds the Bearer token and the client headers", async () => {
		session.getAccessToken.mockResolvedValue("access-1");

		const config = await authRequestInterceptor({ method: "GET" });

		expect(config.headers).toMatchObject({
			Authorization: "Bearer access-1",
			"Content-Type": "application/json",
			"X-Client-Id": expect.any(String),
		});
	});

	it("adds no Authorization header without a session", async () => {
		session.getAccessToken.mockResolvedValue(undefined);

		const config = await authRequestInterceptor({ method: "GET" });

		expect(config.headers).not.toHaveProperty("Authorization");
	});

	it("lets a header already on the request win and leaves FormData alone", async () => {
		session.getAccessToken.mockResolvedValue("access-1");

		const config = await authRequestInterceptor({
			method: "POST",
			body: new FormData(),
			headers: { Authorization: "Bearer other" },
		});

		expect(config.headers).toMatchObject({ Authorization: "Bearer other" });
		expect(config.headers).not.toHaveProperty("Content-Type");
	});
});

describe("authResponseInterceptor", () => {
	it("passes a response that is not a 401 through", async () => {
		const res = responseWithUrl(200);

		expect(await authResponseInterceptor(res, {})).toBe(res);
		expect(session.refreshSession).not.toHaveBeenCalled();
	});

	it("renews the session on a 401 and repeats the request with the new token", async () => {
		const retried = new Response(null, { status: 200 });
		const fetchMock = vi.fn(async () => retried);
		vi.stubGlobal("fetch", fetchMock);
		session.refreshSession.mockResolvedValue("access-2");

		const result = await authResponseInterceptor(responseWithUrl(401), {
			method: "GET",
			headers: { Authorization: "Bearer stale", "X-Client-Id": "app" },
		});

		expect(result).toBe(retried);
		const [url, init] = fetchMock.mock.calls[0] as unknown as [
			string,
			RequestInit,
		];
		expect(url).toBe("http://api.test/users");
		const headers = new Headers(init.headers);
		expect(headers.get("Authorization")).toBe("Bearer access-2");
		expect(headers.get("X-Client-Id")).toBe("app");
	});

	it("returns the 401 when the session cannot be renewed", async () => {
		const fetchMock = vi.fn();
		vi.stubGlobal("fetch", fetchMock);
		session.refreshSession.mockResolvedValue(undefined);
		const res = responseWithUrl(401);

		expect(await authResponseInterceptor(res, {})).toBe(res);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
