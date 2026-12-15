import { z } from "zod";
import type { configurationsTable } from "@/services/infrastructures/databases/postgres/schema";
import { queriesSchema } from "./queries";

export type Configuration = typeof configurationsTable.$inferSelect;

const keySchema = z.string().trim().min(1).max(100);

export const configurationKeySchema = z.object({ key: keySchema });

export const listConfigurationsSchema = queriesSchema.optional();

export const createConfigurationSchema = z.object({
	key: keySchema,
	app_group: z.string().trim().min(1).max(100),
	data: z.record(z.string(), z.json()).optional(),
	is_private: z.boolean().optional(),
});

export const updateConfigurationSchema = z.object({
	app_group: z.string().trim().min(1).max(100).optional(),
	data: z.record(z.string(), z.json()).optional(),
	is_private: z.boolean().optional(),
});

export type ConfigurationKeyParams = z.infer<typeof configurationKeySchema>;
export type ListConfigurationsQuery = z.infer<typeof listConfigurationsSchema>;
export type CreateConfigurationPayload = z.infer<
	typeof createConfigurationSchema
>;
export type UpdateConfigurationPayload = z.infer<
	typeof updateConfigurationSchema
>;
