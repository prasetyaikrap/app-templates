import { sql } from "drizzle-orm";
import {
	boolean,
	index,
	jsonb,
	pgEnum,
	pgTable,
	timestamp,
	uniqueIndex,
	uuid,
	varchar,
} from "drizzle-orm/pg-core";
import type { JsonObject } from "@/services/commons/models/json";

const defaultTimestamps = {
	created_at: timestamp().defaultNow().notNull(),
	updated_at: timestamp().defaultNow().notNull(),
};

export const userRoleEnum = pgEnum("user_role", ["admin", "contributor"]);

export const usersTable = pgTable.withRLS(
	"users",
	{
		id: uuid().primaryKey().defaultRandom(),
		email: varchar({ length: 255 }).notNull().unique(), // always stored lowercased + trimmed
		password_hash: varchar({ length: 255 }).notNull(),
		role: userRoleEnum().notNull().default("contributor"),
		is_system: boolean().notNull().default(false),
		disabled_at: timestamp(),
		...defaultTimestamps,
	},
	(t) => [
		// At most one seeded system user
		uniqueIndex("users_single_system_idx")
			.on(t.is_system)
			.where(sql`${t.is_system} = true`),
	],
);

// One profile per user: who they are, apart from how they sign in
export const userProfilesTable = pgTable.withRLS("user_profiles", {
	id: uuid().primaryKey().defaultRandom(),
	user_id: uuid()
		.notNull()
		.unique()
		.references(() => usersTable.id, { onDelete: "cascade" }),
	first_name: varchar({ length: 100 }),
	last_name: varchar({ length: 100 }),
	avatar: varchar({ length: 2048 }), // image URL
	...defaultTimestamps,
});

export const sessionsTable = pgTable.withRLS(
	"sessions",
	{
		id: uuid().primaryKey().defaultRandom(),
		user_id: uuid()
			.notNull()
			.references(() => usersTable.id, { onDelete: "cascade" }),
		token_hash: varchar({ length: 64 }).notNull().unique(), // sha256 hex
		expires_at: timestamp().notNull(),
		created_at: timestamp().defaultNow().notNull(),
	},
	(t) => [index("sessions_user_id_idx").on(t.user_id)],
);

// Failures only
export const loginAttemptsTable = pgTable.withRLS(
	"login_attempts",
	{
		id: uuid().primaryKey().defaultRandom(),
		ip: varchar({ length: 64 }).notNull(),
		created_at: timestamp().defaultNow().notNull(),
	},
	(t) => [index("login_attempts_ip_created_at_idx").on(t.ip, t.created_at)],
);

export const configurationsTable = pgTable.withRLS("configurations", {
	id: uuid().primaryKey().defaultRandom(),
	key: varchar({ length: 100 }).notNull().unique(),
	app_group: varchar({ length: 100 }).notNull(),
	is_private: boolean().notNull().default(false),
	data: jsonb().$type<JsonObject>().notNull().default({}),
	...defaultTimestamps,
});
