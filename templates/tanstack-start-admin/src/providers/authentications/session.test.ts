import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COOKIES } from "@/configs/cookies";
import { ENVS } from "@/configs/envs";

const cookies = vi.hoisted(() => ({
	jar: {} as Record<string, string>,
	setCookies: vi.fn(),
	getCookies: vi.fn(),
	deleteCookies: vi.fn(),
}));

vi.mock("@/utils/common/server-actions", () => ({
	setCookies: cookies.setCookies,
	getCookies: cookies.getCookies,
	deleteCookies: cookies.deleteCookies,
}));

import {
	authRequestInterceptor,
	authResponseInterceptor,
} from "@/providers/data/interceptors";
import {
	clearTokens,
	createPkcePair,
	exchangeCode,
	getAccessToken,
	refreshSession,
	revokeSession,
	storeTokens,
} from "./session";

const fetchMock = vi.fn();
const host = ENVS.APP_AUTH_SERVICE_HOST;

function tokenResponse(overrides: Record<string, unknown> = {}) {
	return new Response(
		JSON.stringify({
			access_token: "access-2",
			refresh_token: "refresh-2",
			expires_in: 600,
			token_type: "Bearer",
			...overrides,
		}),
		{ status: 200, headers: { "Content-Type": "application/json" } },
	);
}

function errorResponse(status: number, body: unknown) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

async function lastRequest() {
	const request = fetchMock.mock.calls.at(-1)?.[0] as Request;
	return {
		url: request.url,
		form: new URLSearchParams(await request.clone().text()),
	};
}

beforeEach(() => {
	cookies.jar = {};
	cookies.getCookies.mockImplementation(async ({ data }: { data: string[] }) =>
		data.map((name) => ({ name, value: cookies.jar[name] })),
	);
	cookies.setCookies.mockImplementation(
		async ({ data }: { data: { name: string; value: string }[] }) => {
			for (const { name, value } of data) cookies.jar[name] = value;
		},
	);
	cookies.deleteCookies.mockImplementation(
		async ({ data }: { data: { name: string }[] }) => {
			for (const { name } of data) delete cookies.jar[name];
		},
	);
	vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.clearAllMocks();
});

describe("createPkcePair", () => {
	it("makes a 43 character verifier and its S256 challenge", () => {
		const { verifier, challenge } = createPkcePair();

		expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(challenge).toBe(
			createHash("sha256").update(verifier).digest("base64url"),
		);
		expect(createPkcePair().verifier).not.toBe(verifier);
	});
});

describe("storeTokens and clearTokens", () => {
	it("writes both tokens as cookies with their lifetimes", async () => {
		await storeTokens({
			accessToken: "a",
			refreshToken: "r",
			expiresIn: 600,
		});

		expect(cookies.setCookies).toHaveBeenCalledWith({
			data: [
				{ name: COOKIES.accessToken, value: "a", sameSite: "lax", maxAge: 600 },
				{
					name: COOKIES.refreshToken,
					value: "r",
					sameSite: "lax",
					maxAge: ENVS.APP_REFRESH_TOKEN_TTL_SECONDS,
				},
			],
		});
	});

	it("removes both cookies", async () => {
		cookies.jar = {
			[COOKIES.accessToken]: "a",
			[COOKIES.refreshToken]: "r",
		};

		await clearTokens();

		expect(cookies.jar).toEqual({});
	});
});

describe("exchangeCode", () => {
	it("posts the code and verifier to /oauth/token and stores the tokens", async () => {
		fetchMock.mockResolvedValue(tokenResponse());

		await exchangeCode("code-1", "verifier-1");

		const { url, form } = await lastRequest();
		expect(url).toBe(`${host}/oauth/token`);
		expect(Object.fromEntries(form)).toEqual({
			grant_type: "authorization_code",
			client_id: ENVS.APP_OAUTH_CLIENT_ID,
			code: "code-1",
			code_verifier: "verifier-1",
		});
		expect(cookies.jar[COOKIES.accessToken]).toBe("access-2");
		expect(cookies.jar[COOKIES.refreshToken]).toBe("refresh-2");
	});

	it("throws the OAuth error and stores nothing when the code is rejected", async () => {
		fetchMock.mockResolvedValue(
			errorResponse(400, {
				error: "invalid_grant",
				error_description: "bad code",
			}),
		);

		await expect(exchangeCode("x", "y")).rejects.toMatchObject({
			code: "invalid_grant",
			description: "bad code",
		});
		expect(cookies.jar).toEqual({});
	});
});

describe("refreshSession", () => {
	it("returns undefined without a refresh cookie and calls nothing", async () => {
		expect(await refreshSession()).toBeUndefined();
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("rotates the refresh cookie and stores the new tokens", async () => {
		cookies.jar[COOKIES.refreshToken] = "refresh-1";
		fetchMock.mockResolvedValue(tokenResponse());

		expect(await refreshSession()).toBe("access-2");

		const { url, form } = await lastRequest();
		expect(url).toBe(`${host}/oauth/token`);
		expect(Object.fromEntries(form)).toEqual({
			grant_type: "refresh_token",
			client_id: ENVS.APP_OAUTH_CLIENT_ID,
			refresh_token: "refresh-1",
		});
		expect(cookies.jar[COOKIES.refreshToken]).toBe("refresh-2");
	});

	it("shares one request between refreshes made at the same time", async () => {
		cookies.jar[COOKIES.refreshToken] = "refresh-1";
		fetchMock.mockImplementation(async () => tokenResponse());

		const results = await Promise.all([refreshSession(), refreshSession()]);

		expect(results).toEqual(["access-2", "access-2"]);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("stores the new tokens for every caller that shared the request", async () => {
		cookies.jar[COOKIES.refreshToken] = "refresh-1";
		fetchMock.mockImplementation(async () => tokenResponse());

		await Promise.all([refreshSession(), refreshSession()]);

		expect(cookies.setCookies).toHaveBeenCalledTimes(2);
	});

	it("reads the refresh cookie again for every refresh", async () => {
		fetchMock.mockImplementation(async () => tokenResponse());

		cookies.jar[COOKIES.refreshToken] = "refresh-1";
		await refreshSession();
		cookies.jar[COOKIES.refreshToken] = "refresh-9";
		await refreshSession();

		expect((await lastRequest()).form.get("refresh_token")).toBe("refresh-9");
	});

	it("clears the cookies when the auth service rejects the refresh token", async () => {
		cookies.jar = {
			[COOKIES.accessToken]: "a",
			[COOKIES.refreshToken]: "refresh-1",
		};
		fetchMock.mockResolvedValue(
			errorResponse(400, { error: "invalid_grant", error_description: "gone" }),
		);

		expect(await refreshSession()).toBeUndefined();
		expect(cookies.jar).toEqual({});
	});

	it("keeps the cookies on a server or network error", async () => {
		cookies.jar[COOKIES.refreshToken] = "refresh-1";

		fetchMock.mockResolvedValueOnce(errorResponse(503, { message: "down" }));
		expect(await refreshSession()).toBeUndefined();

		fetchMock.mockRejectedValueOnce(new Error("offline"));
		expect(await refreshSession()).toBeUndefined();

		expect(cookies.jar[COOKIES.refreshToken]).toBe("refresh-1");
	});
});

describe("getAccessToken", () => {
	it("returns the access cookie without calling the auth service", async () => {
		cookies.jar[COOKIES.accessToken] = "access-1";

		expect(await getAccessToken()).toBe("access-1");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("refreshes when only the refresh cookie is left", async () => {
		cookies.jar[COOKIES.refreshToken] = "refresh-1";
		fetchMock.mockResolvedValue(tokenResponse());

		expect(await getAccessToken()).toBe("access-2");
	});

	it("returns undefined without a session", async () => {
		expect(await getAccessToken()).toBeUndefined();
	});
});

describe("revokeSession", () => {
	it("revokes the refresh token and clears the cookies", async () => {
		cookies.jar = {
			[COOKIES.accessToken]: "a",
			[COOKIES.refreshToken]: "refresh-1",
		};
		fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

		await revokeSession();

		const { url, form } = await lastRequest();
		expect(url).toBe(`${host}/oauth/revoke`);
		expect(form.get("token")).toBe("refresh-1");
		expect(form.get("client_id")).toBe(ENVS.APP_OAUTH_CLIENT_ID);
		expect(cookies.jar).toEqual({});
	});

	it("still clears the cookies when the revoke call fails", async () => {
		cookies.jar[COOKIES.refreshToken] = "refresh-1";
		fetchMock.mockRejectedValue(new Error("offline"));

		await revokeSession();

		expect(cookies.jar).toEqual({});
	});
});

describe("a rejected refresh token across the interceptors", () => {
	it("calls /oauth/token once and ends the session", async () => {
		cookies.jar = { [COOKIES.refreshToken]: "refresh-1" };
		fetchMock.mockResolvedValue(
			errorResponse(400, { error: "invalid_grant", error_description: "gone" }),
		);

		const config = await authRequestInterceptor({ method: "GET" });
		const res = new Response(null, { status: 401 });
		const result = await authResponseInterceptor(res, config);

		expect(result).toBe(res);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(cookies.jar).toEqual({});
	});
});
