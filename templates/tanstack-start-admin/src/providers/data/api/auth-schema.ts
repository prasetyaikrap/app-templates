import z from "zod";
import { contract } from "@/providers/rest-client/handler";
import { schema as BaseSchema } from "./base";

const { BaseErrorResponse, BaseResponse, BaseIdResponse } = BaseSchema;

const AuthRegisterPayload = z
	.object({
		email: z.string(),
		password: z.string(),
		full_name: z.string(),
		client_id: z.string(),
	})
	.loose();

const AuthVerifyEmailPayload = z.object({ token: z.string() }).loose();

const AuthForgotPasswordPayload = z
	.object({ email: z.string(), client_id: z.string() })
	.loose();

const AuthResetPasswordPayload = z
	.object({ token: z.string(), new_password: z.string() })
	.loose();

const AuthAuthorizePayload = z
	.object({
		client_id: z.string(),
		email: z.string(),
		password: z.string(),
		code_challenge: z.string(),
		code_challenge_method: z.literal("S256"),
	})
	.loose();

const AuthAuthorizeResponse = BaseResponse.and(
	z
		.object({
			data: z.object({ authorization_code: z.string() }).loose(),
		})
		.loose(),
);

const AuthRegisterResponse = BaseIdResponse;

const AuthMeResponse = BaseResponse.and(
	z
		.object({
			data: z
				.object({
					id: z.string(),
					email: z.string(),
					full_name: z.string(),
					email_verified: z.boolean(),
					access: z
						.object({
							global: z.array(z.string()).nullish(),
							scopes: z
								.record(z.string(), z.record(z.string(), z.array(z.string())))
								.nullish(),
						})
						.loose(),
				})
				.loose(),
		})
		.loose(),
);

export const schema = {
	AuthAuthorizePayload,
	AuthRegisterPayload,
	AuthVerifyEmailPayload,
	AuthForgotPasswordPayload,
	AuthResetPasswordPayload,

	AuthAuthorizeResponse,
	AuthRegisterResponse,
	AuthMeResponse,
};

export const authRouter = contract({
	authAuthorize: {
		method: "POST",
		path: "/oauth/authorize",
		summary:
			"Log in with email and password and get an authorization code (PKCE)",
		payload: AuthAuthorizePayload,
		response: {
			200: AuthAuthorizeResponse,
			400: BaseErrorResponse,
			401: BaseErrorResponse,
			403: BaseErrorResponse,
			429: BaseErrorResponse,
		},
	},
	authRegister: {
		method: "POST",
		path: "/auth/register",
		summary: "Create an account",
		payload: AuthRegisterPayload,
		response: {
			201: AuthRegisterResponse,
			400: BaseErrorResponse,
			409: BaseErrorResponse,
			429: BaseErrorResponse,
		},
	},
	authVerifyEmail: {
		method: "POST",
		path: "/auth/verify-email",
		summary: "Verify an email address",
		payload: AuthVerifyEmailPayload,
		response: {
			200: BaseResponse,
			400: BaseErrorResponse,
		},
	},
	authForgotPassword: {
		method: "POST",
		path: "/auth/password/forgot",
		summary: "Request a password reset email",
		payload: AuthForgotPasswordPayload,
		response: {
			202: BaseResponse,
			400: BaseErrorResponse,
			429: BaseErrorResponse,
			503: BaseErrorResponse,
		},
	},
	authResetPassword: {
		method: "POST",
		path: "/auth/password/reset",
		summary: "Reset a password with the emailed token",
		payload: AuthResetPasswordPayload,
		response: {
			200: BaseResponse,
			400: BaseErrorResponse,
		},
	},
	authMe: {
		method: "GET",
		path: "/auth/me",
		summary: "The signed-in user and their access",
		response: {
			200: AuthMeResponse,
			401: BaseErrorResponse,
			403: BaseErrorResponse,
		},
	},
});
