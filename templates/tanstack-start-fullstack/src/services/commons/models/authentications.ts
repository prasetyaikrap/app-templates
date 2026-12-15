import { z } from "zod";
import type {
	sessionsTable,
	userProfilesTable,
	usersTable,
} from "@/services/infrastructures/databases/postgres/schema";
import { passwordByteLength } from "../utils/authentications";
import {
	ERR_ADMIN_EMAIL_INVALID,
	ERR_ADMIN_SEED_NOT_PAIRED,
	ERR_PASSWORD_TOO_LONG,
	errAdminPasswordTooLong,
	errAdminPasswordTooShort,
} from "./errors";

const DAY_MS = 24 * 60 * 60 * 1000;

export const USER_ROLES = ["admin", "contributor"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export type RouteAccess = "public" | "auth" | "admin";

// Sessions
export const SESSION_TTL_MS = 7 * DAY_MS;
// A verified session with less time left than this is extended to a full TTL
export const SESSION_RENEW_BEFORE_MS = 3.5 * DAY_MS;
export const SESSION_TOKEN_BYTES = 32;
export const SESSION_COOKIE_OPTIONS = {
	httpOnly: true,
	sameSite: "lax",
	path: "/",
} as const;

// Login throttle: failures per client IP
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

// Passwords
export const PASSWORD_HASH_COST = 12;
export const PASSWORD_DUMMY = "dummy-password-for-timing";
// bcrypt ignores everything after 72 bytes
export const MAX_PASSWORD_BYTES = 72;
export const MIN_ADMIN_PASSWORD_LENGTH_PRODUCTION = 12;

export const emailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.pipe(z.email().max(255));

export const loginSchema = z.object({
	email: emailSchema,
	password: z
		.string()
		.min(1)
		.refine(
			(password) => passwordByteLength(password) <= MAX_PASSWORD_BYTES,
			ERR_PASSWORD_TOO_LONG,
		),
});
export type LoginPayload = z.infer<typeof loginSchema>;

// Both unset (or empty): nothing to seed
export type AdminSeedInput = { email?: string; password?: string };

// Validates and normalizes the admin env before the seed usecase sees it
export const newAdminSeedSchema = ({
	isProduction,
}: {
	isProduction: boolean;
}) =>
	z
		.object({ email: z.string().optional(), password: z.string().optional() })
		.transform((input, ctx): AdminSeedInput => {
			const rawEmail = input.email?.trim();
			const password = input.password || undefined;
			if (!rawEmail && !password) return {};

			const fail = (message: string) => {
				ctx.addIssue({ code: "custom", message });
				return z.NEVER;
			};
			if (!rawEmail || !password) return fail(ERR_ADMIN_SEED_NOT_PAIRED);

			const email = emailSchema.safeParse(rawEmail);
			if (!email.success) return fail(ERR_ADMIN_EMAIL_INVALID);
			if (passwordByteLength(password) > MAX_PASSWORD_BYTES) {
				return fail(errAdminPasswordTooLong(MAX_PASSWORD_BYTES));
			}
			if (
				isProduction &&
				password.length < MIN_ADMIN_PASSWORD_LENGTH_PRODUCTION
			) {
				return fail(
					errAdminPasswordTooShort(MIN_ADMIN_PASSWORD_LENGTH_PRODUCTION),
				);
			}
			return { email: email.data, password };
		});

export type AdminSeedResult =
	| { status: "skipped" } // both env vars unset
	| { status: "created"; userId: string }
	| {
			status: "updated";
			userId: string;
			changed: ("email" | "password" | "enabled")[]; // sessions revoked
	  }
	| { status: "unchanged"; userId: string };

// The signed-in user, passed to handlers of non-public routes
export type AuthUser = {
	id: string;
	email: string;
	role: UserRole;
};

export type UserProfile = AuthUser & {
	first_name: string | null;
	last_name: string | null;
	avatar: string | null;
	created_at: Date;
	updated_at: Date;
};

export type User = typeof usersTable.$inferSelect;
export type UserInsert = typeof usersTable.$inferInsert;
export type Profile = typeof userProfilesTable.$inferSelect;
export type ProfileInsert = typeof userProfilesTable.$inferInsert;
export type Session = typeof sessionsTable.$inferSelect;
