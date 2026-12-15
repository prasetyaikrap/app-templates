import { ENVS } from "@/configs/envs";
import { MOCK_USER } from "@/configs/mock-user";
import { authRouter } from "@/providers/data/api/auth-schema";
import type { AuthMeResponse } from "@/providers/data/api/type";
import {
	authRequestInterceptor,
	authResponseInterceptor,
	requestInterceptor,
} from "@/providers/data/interceptors";
import RestClient from "@/providers/rest-client";
import type { UserInfo } from "@/types";
import { mapMeToUserInfo } from "./mapper";
import { createPkcePair, exchangeCode, revokeSession } from "./session";
import type {
	AuthActionResponse,
	AuthError,
	AuthProviderReturnType,
	CheckResponse,
} from "./type";

type BaseParams = {
	resource?: string;
};

type LoginParams = {
	email: string;
	password: string;
	redirectTo?: string;
} & BaseParams;

type RegisterParams = {
	email: string;
	name: string;
	password: string;
	confirmPassword: string;
	redirectTo?: string;
} & BaseParams;

type CheckParams = {} & BaseParams;

type ForgotPasswordParams = {
	email: string;
	redirectTo?: string;
} & BaseParams;

type VerifyEmailParams = {
	token: string;
	redirectTo?: string;
} & BaseParams;

type UpdatePasswordParams = {
	password: string;
	confirmPassword: string;
	token?: string;
	redirectTo?: string;
} & BaseParams;

type ErrorBody = {
	message?: string;
	error?: { data?: { error?: string } };
};

/**
 * Builds an AuthError from an error response of the auth service. The OAuth error code of
 * `/oauth/authorize` (in `error.data.error`) becomes the `type` when there is one.
 * @param body The response body.
 * @param type Error type used when the body has no OAuth code.
 * @param fallback Message used when the body has none.
 * @returns The AuthError.
 */
function toAuthError(body: unknown, type: string, fallback: string): AuthError {
	const parsed = (body ?? {}) as ErrorBody;
	return {
		type: parsed.error?.data?.error || type,
		message: parsed.message || fallback,
	};
}

/**
 * AuthProvider backed by go-echo-auth's OAuth2 (authorization code + PKCE). The browser calls the auth service
 * directly; the tokens live in httpOnly cookies written and read through server functions (`session.ts`), so
 * page scripts never see a cookie value except through them. With `VITE_APP_USE_MOCK=true` every method returns a
 * mock result and `getIdentity` returns `MOCK_USER`, so the app runs without the auth service.
 */
export class AuthProvider implements AuthProviderReturnType {
	private publicApi: ReturnType<RestClient<typeof authRouter>["init"]>;
	private api: ReturnType<RestClient<typeof authRouter>["init"]>;

	constructor() {
		const publicClient = new RestClient({
			baseUrl: ENVS.APP_AUTH_SERVICE_HOST,
			routers: authRouter,
		});
		publicClient.addRequestInterceptor(requestInterceptor);
		this.publicApi = publicClient.init();

		const client = new RestClient({
			baseUrl: ENVS.APP_AUTH_SERVICE_HOST,
			routers: authRouter,
		});
		client.addRequestInterceptor(authRequestInterceptor);
		client.addResponseInterceptor(authResponseInterceptor);
		this.api = client.init();

		this.login = this.login.bind(this);
		this.register = this.register.bind(this);
		this.check = this.check.bind(this);
		this.logout = this.logout.bind(this);
		this.getIdentity = this.getIdentity.bind(this);
		this.forgotPassword = this.forgotPassword.bind(this);
		this.updatePassword = this.updatePassword.bind(this);
		this.verifyEmail = this.verifyEmail.bind(this);
	}

	/**
	 * Logs in with email and password: PKCE authorize, code exchange, then the tokens are stored in httpOnly cookies.
	 * @param params Email, password and where to go on success.
	 * @returns `success` with `redirectTo`, or the error with `redirectTo: "/login"`.
	 */
	async login({
		email,
		password,
		redirectTo,
	}: LoginParams): Promise<AuthActionResponse> {
		if (ENVS.APP_USE_MOCK) return { success: true, redirectTo };
		try {
			const { verifier, challenge } = createPkcePair();
			const res = await this.publicApi.authAuthorize({
				payload: {
					client_id: ENVS.APP_OAUTH_CLIENT_ID,
					email,
					password,
					code_challenge: challenge,
					code_challenge_method: "S256",
				},
			});
			const code = (res.body as { data?: { authorization_code?: string } })
				?.data?.authorization_code;
			if (res.status !== 200 || !code) {
				return {
					success: false,
					redirectTo: "/login",
					error: toAuthError(res.body, "provider_auth_login", "Login Failed"),
				};
			}

			await exchangeCode(code, verifier);
			return { success: true, redirectTo };
		} catch (error) {
			const oauthError = error as { code?: string; description?: string };
			return {
				success: false,
				redirectTo: "/login",
				error: {
					type: oauthError.code || "provider_auth_login",
					message:
						oauthError.description ||
						(error as Error)?.message ||
						"Something Went Wrong",
				},
			};
		}
	}

	/**
	 * Creates an account (it does not log in).
	 * @param params Email, name, password and where to go on success.
	 * @returns `success` with `redirectTo`, or the error.
	 */
	async register({
		email,
		name,
		password,
		redirectTo,
	}: RegisterParams): Promise<AuthActionResponse> {
		if (ENVS.APP_USE_MOCK) return { success: true, redirectTo };
		try {
			const res = await this.publicApi.authRegister({
				payload: {
					email,
					password,
					full_name: name,
					client_id: ENVS.APP_OAUTH_CLIENT_ID,
				},
			});
			if (res.status !== 201) {
				return {
					success: false,
					error: toAuthError(
						res.body,
						"provider_auth_register",
						"Registration Failed",
					),
				};
			}
			return { success: true, redirectTo };
		} catch (error) {
			return {
				success: false,
				error: {
					type: "provider_auth_register",
					message: (error as Error)?.message || "Registration Failed",
				},
			};
		}
	}

	/**
	 * Checks the session with `/auth/me`; the response interceptor renews it once on a 401.
	 * @returns `authenticated: true`, or `authenticated: false` with `logout: true` and `redirectTo: "/login"`.
	 */
	async check(_params?: CheckParams): Promise<CheckResponse> {
		if (ENVS.APP_USE_MOCK) return { authenticated: true };
		try {
			const res = await this.api.authMe();
			if (res.status === 200) return { authenticated: true };
			return {
				authenticated: false,
				redirectTo: "/login",
				logout: true,
				error: toAuthError(
					res.body,
					"provider_auth_check",
					"Authentication Failed",
				),
			};
		} catch (error) {
			return {
				authenticated: false,
				redirectTo: "/login",
				logout: true,
				error: {
					type: "provider_auth_check",
					message: (error as Error)?.message || "Authentication Failed",
				},
			};
		}
	}

	/**
	 * Revokes the refresh token and clears the session cookies.
	 * @returns `success` with `redirectTo: "/login"`.
	 */
	async logout(): Promise<AuthActionResponse> {
		if (ENVS.APP_USE_MOCK) return { success: true, redirectTo: "/login" };
		try {
			await revokeSession();
			return { success: true, redirectTo: "/login" };
		} catch (error) {
			return {
				success: false,
				error: {
					type: "provider_auth_logout",
					message: (error as Error)?.message || "Logout Failed",
				},
			};
		}
	}

	/**
	 * Reads the signed-in user (`/auth/me`) as UserInfo.
	 * @returns The user, or null without a valid session.
	 */
	async getIdentity<T = UserInfo | null>(): Promise<T> {
		if (ENVS.APP_USE_MOCK) return MOCK_USER as T;
		try {
			const res = await this.api.authMe();
			if (res.status !== 200) return null as T;
			return mapMeToUserInfo((res.body as AuthMeResponse).data) as T;
		} catch {
			return null as T;
		}
	}

	/**
	 * Requests a password reset email. The auth service answers 202 whether or not the email has an account.
	 * @param params The account email and where to go on success.
	 * @returns `success` with `redirectTo`, or the error.
	 */
	async forgotPassword({
		email,
		redirectTo,
	}: ForgotPasswordParams): Promise<AuthActionResponse> {
		if (ENVS.APP_USE_MOCK) return { success: true, redirectTo };
		try {
			const res = await this.publicApi.authForgotPassword({
				payload: { email, client_id: ENVS.APP_OAUTH_CLIENT_ID },
			});
			if (res.status !== 202) {
				return {
					success: false,
					error: toAuthError(
						res.body,
						"provider_auth_forgot_password",
						"Request Failed",
					),
				};
			}
			return { success: true, redirectTo };
		} catch (error) {
			return {
				success: false,
				error: {
					type: "provider_auth_forgot_password",
					message: (error as Error)?.message || "Request Failed",
				},
			};
		}
	}

	/**
	 * Sets a new password with the token from the reset email.
	 * @param params The reset token, the new password and where to go on success.
	 * @returns `success` with `redirectTo`, or the error.
	 */
	async updatePassword({
		token,
		password,
		redirectTo,
	}: UpdatePasswordParams): Promise<AuthActionResponse> {
		if (ENVS.APP_USE_MOCK) return { success: true, redirectTo };
		try {
			const res = await this.publicApi.authResetPassword({
				payload: { token: token ?? "", new_password: password },
			});
			if (res.status !== 200) {
				return {
					success: false,
					error: toAuthError(
						res.body,
						"provider_auth_update_password",
						"Update Failed",
					),
				};
			}
			return { success: true, redirectTo };
		} catch (error) {
			return {
				success: false,
				error: {
					type: "provider_auth_update_password",
					message: (error as Error)?.message || "Update Failed",
				},
			};
		}
	}

	/**
	 * Verifies an email address with the token from the verification email.
	 * @param params The verification token and where to go on success.
	 * @returns `success` with `redirectTo`, or the error.
	 */
	async verifyEmail({
		token,
		redirectTo,
	}: VerifyEmailParams): Promise<AuthActionResponse> {
		if (ENVS.APP_USE_MOCK) return { success: true, redirectTo };
		try {
			const res = await this.publicApi.authVerifyEmail({ payload: { token } });
			if (res.status !== 200) {
				return {
					success: false,
					error: toAuthError(
						res.body,
						"provider_auth_verify_email",
						"Verification Failed",
					),
				};
			}
			return { success: true, redirectTo };
		} catch (error) {
			return {
				success: false,
				error: {
					type: "provider_auth_verify_email",
					message: (error as Error)?.message || "Verification Failed",
				},
			};
		}
	}
}
