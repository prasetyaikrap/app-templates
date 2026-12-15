import { z } from "zod";

const envSchema = z.object({
	DATABASE_DSN: z.string().min(1),
	DATABASE_POOL_MAX: z.coerce.number().int().positive().default(5),
	CLIENT_IP_HEADER: z
		.string()
		.optional()
		.transform((value) => value?.trim().toLowerCase() || undefined),
	NODE_ENV: z
		.enum(["development", "production", "test"])
		.default("development"),
});

export type ServerEnv = z.infer<typeof envSchema>;

// Read lazily, never at import time
export function loadServerEnv(): ServerEnv {
	return envSchema.parse(process.env);
}
