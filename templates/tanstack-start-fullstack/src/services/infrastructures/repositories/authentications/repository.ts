import { and, count, eq, gt, gte, isNull, lt, lte } from "drizzle-orm";
import type {
	Profile,
	ProfileInsert,
	Session,
	User,
	UserInsert,
} from "@/services/commons/models/authentications";
import type { DatabaseInstances } from "@/services/infrastructures/databases";
import {
	loginAttemptsTable,
	sessionsTable,
	userProfilesTable,
	usersTable,
} from "@/services/infrastructures/databases/postgres/schema";

type AuthenticationsRepositoryProps = {
	databases: DatabaseInstances;
};

export type AuthenticationsRepository = ReturnType<
	typeof newAuthenticationsRepository
>;

// The authentications module's data access: users, sessions and failed logins.
// Method names carry what they touch (findUserByEmail, createSession, recordLoginFailure).
export function newAuthenticationsRepository({
	databases,
}: AuthenticationsRepositoryProps) {
	const db = databases.postgres;

	return {
		// Users
		findUserByEmail: async (email: string): Promise<User | undefined> => {
			const [row] = await db
				.select()
				.from(usersTable)
				.where(eq(usersTable.email, email))
				.limit(1);
			return row;
		},

		// The profile is null for a user that has none yet
		findUserWithProfileById: async (
			id: string,
		): Promise<{ user: User; profile: Profile | null } | undefined> => {
			const [row] = await db
				.select({ user: usersTable, profile: userProfilesTable })
				.from(usersTable)
				.leftJoin(
					userProfilesTable,
					eq(userProfilesTable.user_id, usersTable.id),
				)
				.where(eq(usersTable.id, id))
				.limit(1);
			return row;
		},

		findSystemUser: async (): Promise<User | undefined> => {
			const [row] = await db
				.select()
				.from(usersTable)
				.where(eq(usersTable.is_system, true))
				.limit(1);
			return row;
		},

		// One transaction, so a user never exists without its profile
		createUserWithProfile: (
			values: UserInsert,
			profile: Omit<ProfileInsert, "user_id"> = {},
		): Promise<User> =>
			db.transaction(async (tx) => {
				const [user] = await tx.insert(usersTable).values(values).returning();
				await tx
					.insert(userProfilesTable)
					.values({ ...profile, user_id: user.id });
				return user;
			}),

		// For users created before profiles existed; does nothing when there is one
		createUserProfileIfMissing: async (userId: string): Promise<void> => {
			await db
				.insert(userProfilesTable)
				.values({ user_id: userId })
				.onConflictDoNothing({ target: userProfilesTable.user_id });
		},

		updateUser: async (
			id: string,
			values: Partial<UserInsert>,
		): Promise<User | undefined> => {
			const [row] = await db
				.update(usersTable)
				.set({ ...values, updated_at: new Date() })
				.where(eq(usersTable.id, id))
				.returning();
			return row;
		},

		// One transaction: a changed credential never leaves old sessions alive
		updateUserAndRevokeSessions: (
			id: string,
			values: Partial<UserInsert>,
		): Promise<User> =>
			db.transaction(async (tx) => {
				const [row] = await tx
					.update(usersTable)
					.set({ ...values, updated_at: new Date() })
					.where(eq(usersTable.id, id))
					.returning();
				await tx.delete(sessionsTable).where(eq(sessionsTable.user_id, id));
				return row;
			}),

		// Sessions
		createSession: async (values: {
			user_id: string;
			token_hash: string;
			expires_at: Date;
		}): Promise<Session> => {
			const [row] = await db.insert(sessionsTable).values(values).returning();
			return row;
		},

		// Only unexpired sessions of users that are not disabled
		findActiveSessionWithUser: async (
			tokenHash: string,
			now: Date,
		): Promise<{ session: Session; user: User } | undefined> => {
			const [row] = await db
				.select({ session: sessionsTable, user: usersTable })
				.from(sessionsTable)
				.innerJoin(usersTable, eq(sessionsTable.user_id, usersTable.id))
				.where(
					and(
						eq(sessionsTable.token_hash, tokenHash),
						gt(sessionsTable.expires_at, now),
						isNull(usersTable.disabled_at),
					),
				)
				.limit(1);
			return row;
		},

		extendSession: async (id: string, expiresAt: Date): Promise<void> => {
			await db
				.update(sessionsTable)
				.set({ expires_at: expiresAt })
				.where(eq(sessionsTable.id, id));
		},

		deleteSessionByTokenHash: async (tokenHash: string): Promise<void> => {
			await db
				.delete(sessionsTable)
				.where(eq(sessionsTable.token_hash, tokenHash));
		},

		deleteSessionsByUserId: async (userId: string): Promise<void> => {
			await db.delete(sessionsTable).where(eq(sessionsTable.user_id, userId));
		},

		deleteExpiredSessionsByUserId: async (
			userId: string,
			now: Date,
		): Promise<void> => {
			await db
				.delete(sessionsTable)
				.where(
					and(
						eq(sessionsTable.user_id, userId),
						lte(sessionsTable.expires_at, now),
					),
				);
		},

		// Failed logins, per client IP
		countLoginFailuresSince: async (
			ip: string,
			since: Date,
		): Promise<number> => {
			const [row] = await db
				.select({ value: count() })
				.from(loginAttemptsTable)
				.where(
					and(
						eq(loginAttemptsTable.ip, ip),
						gte(loginAttemptsTable.created_at, since),
					),
				);
			return row.value;
		},

		recordLoginFailure: async (ip: string): Promise<void> => {
			await db.insert(loginAttemptsTable).values({ ip });
		},

		deleteLoginFailuresByIp: async (ip: string): Promise<void> => {
			await db.delete(loginAttemptsTable).where(eq(loginAttemptsTable.ip, ip));
		},

		deleteLoginFailuresOlderThan: async (before: Date): Promise<void> => {
			await db
				.delete(loginAttemptsTable)
				.where(lt(loginAttemptsTable.created_at, before));
		},
	};
}
