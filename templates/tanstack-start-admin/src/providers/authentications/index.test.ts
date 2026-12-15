import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENVS } from "@/configs/envs";
import { MOCK_USER } from "@/configs/mock-user";

const session = vi.hoisted(() => ({
	createPkcePair: vi.fn(() => ({
		verifier: "verifier",
		challenge: "challenge",
	})),
	exchangeCode: vi.fn(),
	revokeSession: vi.fn(),
	getAccessToken: vi.fn(async () => "access-1" as string | undefined),
	refreshSession: vi.fn(async () => undefined as string | undefined),
}));

vi.mock("./session", () => session);

import { AuthProvider } from "./index";

const fetchMock = vi.fn();

function json(status: number, body: unknown) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

function lastCall() {
	const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
	return {
		url,
		init,
		body: init.body ? JSON.parse(init.body as string) : null,
	};
}

beforeEach(() => {
	vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
	ENVS.APP_USE_MOCK = false;
	vi.unstubAllGlobals();
	vi.clearAllMocks();
});

describe("mock mode", () => {
	it("returns mock results and MOCK_USER without calling the auth service", async () => {
		ENVS.APP_USE_MOCK = true;
		const provider = new AuthProvider();

		expect(
			await provider.login({ email: "a", password: "b", redirectTo: "/x" }),
		).toEqual({ success: true, redirectTo: "/x" });
		expect(await provider.check()).toEqual({ authenticated: true });
		expect(await provider.getIdentity()).toBe(MOCK_USER);
		expect(await provider.logout()).toEqual({
			success: true,
			redirectTo: "/login",
		});
		expect(await provider.verifyEmail({ token: "t" })).toEqual({
			success: true,
			redirectTo: undefined,
		});

		expect(fetchMock).not.toHaveBeenCalled();
		expect(session.exchangeCode).not.toHaveBeenCalled();
		expect(session.revokeSession).not.toHaveBeenCalled();
	});
});

describe("login", () => {
	it("authorizes with PKCE, exchanges the code and keeps the redirect", async () => {
		fetchMock.mockResolvedValue(
			json(200, {
				code: 200,
				message: "OK",
				data: { authorization_code: "code-1" },
			}),
		);

		const result = await new AuthProvider().login({
			email: "a@b.co",
			password: "pw",
			redirectTo: "/dashboard",
		});

		const call = lastCall();
		expect(call.url).toBe(`${ENVS.APP_AUTH_SERVICE_HOST}/oauth/authorize`);
		expect(call.body).toMatchObject({
			client_id: ENVS.APP_OAUTH_CLIENT_ID,
			email: "a@b.co",
			password: "pw",
			code_challenge: "challenge",
			code_challenge_method: "S256",
		});
		expect(session.exchangeCode).toHaveBeenCalledWith("code-1", "verifier");
		expect(result).toEqual({ success: true, redirectTo: "/dashboard" });
	});

	it("returns the auth service error and does not exchange a code", async () => {
		fetchMock.mockResolvedValue(
			json(401, {
				code: 401,
				message: "invalid email or password",
				error: { data: { error: "access_denied" } },
			}),
		);

		const result = await new AuthProvider().login({
			email: "a",
			password: "b",
		});

		expect(session.exchangeCode).not.toHaveBeenCalled();
		expect(result).toEqual({
			success: false,
			redirectTo: "/login",
			error: { type: "access_denied", message: "invalid email or password" },
		});
	});

	it("maps an OAuth error of the code exchange", async () => {
		fetchMock.mockResolvedValue(
			json(200, {
				code: 200,
				message: "OK",
				data: { authorization_code: "code-1" },
			}),
		);
		session.exchangeCode.mockRejectedValueOnce({
			code: "invalid_grant",
			description: "code expired",
		});

		const result = await new AuthProvider().login({
			email: "a",
			password: "b",
		});

		expect(result).toEqual({
			success: false,
			redirectTo: "/login",
			error: { type: "invalid_grant", message: "code expired" },
		});
	});

	it("reports a network failure as a login error", async () => {
		fetchMock.mockRejectedValue(new Error("offline"));

		const result = await new AuthProvider().login({
			email: "a",
			password: "b",
		});

		expect(result).toMatchObject({
			success: false,
			redirectTo: "/login",
			error: { type: "provider_auth_login" },
		});
	});
});

describe("session", () => {
	it("check sends the Bearer token and reports authenticated on a 200", async () => {
		fetchMock.mockResolvedValue(
			json(200, { code: 200, message: "OK", data: {} }),
		);

		expect(await new AuthProvider().check()).toEqual({ authenticated: true });
		expect(
			(lastCall().init.headers as Record<string, string>).Authorization,
		).toBe("Bearer access-1");
	});

	it("check reports logout and /login when the session is gone", async () => {
		fetchMock.mockResolvedValue(json(401, { code: 401, message: "expired" }));

		expect(await new AuthProvider().check()).toEqual({
			authenticated: false,
			redirectTo: "/login",
			logout: true,
			error: { type: "provider_auth_check", message: "expired" },
		});
	});

	it("getIdentity maps /auth/me and returns null without a session", async () => {
		fetchMock.mockResolvedValueOnce(
			json(200, {
				code: 200,
				message: "OK",
				data: {
					id: "u-1",
					email: "jane@example.com",
					full_name: "Jane Doe",
					email_verified: true,
					access: { global: ["rbac_access"], scopes: {} },
				},
			}),
		);
		expect(await new AuthProvider().getIdentity()).toEqual({
			id: "u-1",
			email: "jane@example.com",
			name: "Jane Doe",
			avatar: "",
			access: { global: ["rbac_access"], scopes: {} },
		});

		fetchMock.mockResolvedValueOnce(json(401, { code: 401, message: "no" }));
		expect(await new AuthProvider().getIdentity()).toBeNull();

		fetchMock.mockRejectedValueOnce(new Error("boom"));
		expect(await new AuthProvider().getIdentity()).toBeNull();
	});

	it("logout revokes the session and goes to /login", async () => {
		expect(await new AuthProvider().logout()).toEqual({
			success: true,
			redirectTo: "/login",
		});
		expect(session.revokeSession).toHaveBeenCalledTimes(1);
	});
});

describe("account calls", () => {
	it("register sends full_name and the client id and expects a 201", async () => {
		fetchMock.mockResolvedValue(
			json(201, { code: 201, message: "Created", data: { id: "u" } }),
		);

		const result = await new AuthProvider().register({
			email: "a@b.co",
			name: "Ann",
			password: "pw",
			confirmPassword: "pw",
			redirectTo: "/login",
		});

		expect(lastCall().url).toBe(`${ENVS.APP_AUTH_SERVICE_HOST}/auth/register`);
		expect(lastCall().body).toEqual({
			email: "a@b.co",
			password: "pw",
			full_name: "Ann",
			client_id: ENVS.APP_OAUTH_CLIENT_ID,
		});
		expect(result).toEqual({ success: true, redirectTo: "/login" });
	});

	it("register returns the message of a failed response", async () => {
		fetchMock.mockResolvedValue(
			json(409, { code: 409, message: "email taken" }),
		);

		expect(
			await new AuthProvider().register({
				email: "a",
				name: "n",
				password: "p",
				confirmPassword: "p",
			}),
		).toEqual({
			success: false,
			error: { type: "provider_auth_register", message: "email taken" },
		});
	});

	it("forgotPassword expects a 202", async () => {
		fetchMock.mockResolvedValue(
			json(202, { code: 202, message: "Accepted", data: null }),
		);

		const result = await new AuthProvider().forgotPassword({
			email: "a@b.co",
			redirectTo: "/login",
		});

		expect(lastCall().body).toEqual({
			email: "a@b.co",
			client_id: ENVS.APP_OAUTH_CLIENT_ID,
		});
		expect(result).toEqual({ success: true, redirectTo: "/login" });
	});

	it("updatePassword sends the token and new_password", async () => {
		fetchMock.mockResolvedValue(
			json(200, { code: 200, message: "OK", data: null }),
		);

		await new AuthProvider().updatePassword({
			token: "t",
			password: "pw",
			confirmPassword: "pw",
		});

		expect(lastCall().url).toBe(
			`${ENVS.APP_AUTH_SERVICE_HOST}/auth/password/reset`,
		);
		expect(lastCall().body).toEqual({ token: "t", new_password: "pw" });
	});

	it("verifyEmail sends the token", async () => {
		fetchMock.mockResolvedValue(
			json(200, { code: 200, message: "OK", data: null }),
		);

		const result = await new AuthProvider().verifyEmail({ token: "t" });

		expect(lastCall().body).toEqual({ token: "t" });
		expect(result.success).toBe(true);
	});
});
