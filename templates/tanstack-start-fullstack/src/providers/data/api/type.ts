import type z from "zod";
import type { schema as baseAPISchema } from "./base";

export type BaseAPISchema = typeof baseAPISchema;

export type BaseIdResponse = z.infer<BaseAPISchema["BaseIdResponse"]>;
export type BaseResponse = z.infer<BaseAPISchema["BaseResponse"]>;
export type BaseResponses = z.infer<BaseAPISchema["BaseResponses"]>;
export type BaseErrorResponse = z.infer<BaseAPISchema["BaseErrorResponse"]>;
export type BaseMetadata = z.infer<BaseAPISchema["BaseMetadata"]>;
