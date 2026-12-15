import type z from "zod";
import type { schema as authSchema } from "./auth-schema";
import type { schema as baseAPISchema } from "./base";

export type BaseAPISchema = typeof baseAPISchema;

export type BaseIdResponse = z.infer<BaseAPISchema["BaseIdResponse"]>;
export type BaseResponse = z.infer<BaseAPISchema["BaseResponse"]>;
export type BaseResponses = z.infer<BaseAPISchema["BaseResponses"]>;
export type BaseErrorResponse = z.infer<BaseAPISchema["BaseErrorResponse"]>;
export type BaseMetadata = z.infer<BaseAPISchema["BaseMetadata"]>;

export type AuthSchema = typeof authSchema;

export type AuthAuthorizePayload = z.infer<AuthSchema["AuthAuthorizePayload"]>;
export type AuthAuthorizeResponse = z.infer<
	AuthSchema["AuthAuthorizeResponse"]
>;
export type AuthRegisterPayload = z.infer<AuthSchema["AuthRegisterPayload"]>;
export type AuthVerifyEmailPayload = z.infer<
	AuthSchema["AuthVerifyEmailPayload"]
>;
export type AuthForgotPasswordPayload = z.infer<
	AuthSchema["AuthForgotPasswordPayload"]
>;
export type AuthResetPasswordPayload = z.infer<
	AuthSchema["AuthResetPasswordPayload"]
>;

export type AuthRegisterResponse = z.infer<AuthSchema["AuthRegisterResponse"]>;
export type AuthMeResponse = z.infer<AuthSchema["AuthMeResponse"]>;
