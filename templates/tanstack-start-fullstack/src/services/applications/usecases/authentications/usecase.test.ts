import { describe, expect, it, vi } from "vitest";
import {
	LOGIN_MAX_FAILURES,
	LOGIN_WINDOW_MS,
	type Profile,
	SESSION_RENEW_BEFORE_MS,
	SESSION_TTL_MS,
	type User,
} from "@/services/commons/models/authentications";
import { ERR_INVALID_CREDENTIALS } from "@/services/commons/models/errors";
import {
	ClientError,
	TooManyRequestsError,
	UnauthorizedError,
} from "@/services/commons/utils/exceptions";
import type { AuthenticationsRepository } from "@/services/infrastructures/repositories/authentications/repository";
import { newPasswordHash } from "@/services/infrastructures/security/password-hash";
import { newSessionToken } from "@/services/infrastructures/security/session-token.server";
import { newAuthenticationsUsecase } from "./usecase";

// Shared by the tests of this module's concerns (login, sessions, profiles, admin seed)
const NOW = new Date("2026-01-01T00:00:00.000Z");
const PASSWORD = "correct horse";
const DAY_MS = 24 * 60 * 60 * 1000;

const passwordHash = newPasswordHash({ cost: 4 });
const sessionToken = newSessionToken();

async function newUser(overrides: Partial<User> = {}): Promise<User> {
	return {
		id: "user-1",
		email: "admin@example.com",
		password_hash: await passwordHash.hash(PASSWORD),
		role: "admin",
		is_system: true,
		disabled_at: null,
		created_at: NOW,
		updated_at: NOW,
		...overrides,
	};
}

// `user` is what the user lookups (by email, by id, system user) return
function setup(user?: User) {
	const repository = {
		findUserByEmail: vi.fn(async (_email: string) => user),
		findUserWithProfileById: vi.fn(async (_id: string) =>
			user ? { user, profile: null as Profile | null } : undefined,
		),
		findSystemUser: vi.fn(async () => user),
		createUserWithProfile: vi.fn(async (values: Partial<User>) => ({
			id: "new-1",
			...values,
		})),
		createUserProfileIfMissing: vi.fn(async (_userId: string) => undefined),
		updateUserAndRevokeSessions: vi.fn(
			async (_id: string, _values: Partial<User>) => undefined,
		),
		createSession: vi.fn(async () => undefined),
		findActiveSessionWithUser: vi.fn(),
		extendSession: vi.fn(async () => undefined),
		deleteSessionByTokenHash: vi.fn(async () => undefined),
		deleteExpiredSessionsByUserId: vi.fn(async () => undefined),
		countLoginFailuresSince: vi.fn(async () => 0),
		recordLoginFailure: vi.fn(async () => undefined),
		deleteLoginFailuresByIp: vi.fn(async () => undefined),
		deleteLoginFailuresOlderThan: vi.fn(async () => undefined),
	};
	const compareDummy = vi.spyOn(passwordHash, "compareDummy");
	const compare = vi.spyOn(passwordHash, "compare");
	const usecase = newAuthenticationsUsecase({
		authenticationsRepository:
			repository as unknown as AuthenticationsRepository,
		passwordHash,
		sessionToken,
		now: () => NOW,
	});
	return { repository, usecase, compare, compareDummy };
}

const IP = "1.2.3.4";
const payload = (password = PASSWORD) => ({
	email: "admin@example.com",
	password,
});

describe("login", () => {
	it("stores the token hash, clears the IP's failures and returns the token", async () => {
		const { usecase, repository } = setup(await newUser());

		const result = await usecase.login(payload(), IP);

		expect(result.expiresAt).toEqual(new Date(NOW.getTime() + SESSION_TTL_MS));
		expect(result.user).not.toHaveProperty("password_hash");
		expect(repository.createSession).toHaveBeenCalledWith({
			user_id: "user-1",
			token_hash: sessionToken.hash(result.token),
			expires_at: result.expiresAt,
		});
		expect(repository.createSession).not.toHaveBeenCalledWith(
			expect.objectContaining({ token_hash: result.token }),
		);
		expect(repository.deleteLoginFailuresByIp).toHaveBeenCalledWith(IP);
	});

	it("unknown email: dummy compare, failure recorded, generic 401", async () => {
		const { usecase, compareDummy, repository } = setup(undefined);

		await expect(usecase.login(payload(), IP)).rejects.toThrow(
			new UnauthorizedError(ERR_INVALID_CREDENTIALS),
		);
		expect(compareDummy).toHaveBeenCalledOnce();
		expect(repository.recordLoginFailure).toHaveBeenCalledWith(IP);
	});

	it("drops failures older than the throttle window when it records a new one", async () => {
		const { usecase, repository } = setup(undefined);

		await expect(usecase.login(payload(), IP)).rejects.toThrow();

		expect(repository.deleteLoginFailuresOlderThan).toHaveBeenCalledWith(
			new Date(NOW.getTime() - LOGIN_WINDOW_MS),
		);
	});

	it("wrong password: failure recorded, same message", async () => {
		const { usecase, repository } = setup(await newUser());

		await expect(usecase.login(payload("wrong"), IP)).rejects.toThrow(
			new UnauthorizedError(ERR_INVALID_CREDENTIALS),
		);
		expect(repository.recordLoginFailure).toHaveBeenCalledWith(IP);
	});

	it("disabled user with the correct password: generic 401, failure recorded", async () => {
		const { usecase, repository } = setup(await newUser({ disabled_at: NOW }));

		await expect(usecase.login(payload(), IP)).rejects.toThrow(
			new UnauthorizedError(ERR_INVALID_CREDENTIALS),
		);
		expect(repository.recordLoginFailure).toHaveBeenCalledWith(IP);
		expect(repository.createSession).not.toHaveBeenCalled();
	});

	it("throttles after the maximum failures without touching the user or hash", async () => {
		const { usecase, repository, compare } = setup(await newUser());
		repository.countLoginFailuresSince.mockResolvedValue(LOGIN_MAX_FAILURES);
		compare.mockClear();

		await expect(usecase.login(payload(), IP)).rejects.toBeInstanceOf(
			TooManyRequestsError,
		);
		expect(repository.countLoginFailuresSince).toHaveBeenCalledWith(
			IP,
			new Date(NOW.getTime() - LOGIN_WINDOW_MS),
		);
		expect(repository.findUserByEmail).not.toHaveBeenCalled();
		expect(compare).not.toHaveBeenCalled();
	});

	it("deletes the session of the current token", async () => {
		const { usecase, repository } = setup(await newUser());

		await usecase.login(payload(), IP, "old-token");

		expect(repository.deleteSessionByTokenHash).toHaveBeenCalledWith(
			sessionToken.hash("old-token"),
		);
	});
});

const session = (expiresInMs: number) => ({
	session: {
		id: "session-1",
		expires_at: new Date(NOW.getTime() + expiresInMs),
	},
});

describe("verifySession", () => {
	it("returns null without a token", async () => {
		const { usecase } = setup(await newUser());
		expect(await usecase.verifySession(undefined)).toBeNull();
	});

	it("returns null when no active session is found", async () => {
		const { usecase, repository } = setup(await newUser());
		repository.findActiveSessionWithUser.mockResolvedValue(undefined);
		expect(await usecase.verifySession("token")).toBeNull();
	});

	it("does not extend a session far from expiry", async () => {
		const user = await newUser();
		const { usecase, repository } = setup(user);
		repository.findActiveSessionWithUser.mockResolvedValue({
			...session(SESSION_TTL_MS - DAY_MS),
			user,
		});

		const result = await usecase.verifySession("token");

		expect(result?.user.id).toBe("user-1");
		expect(result?.renewedExpiresAt).toBeUndefined();
		expect(repository.extendSession).not.toHaveBeenCalled();
	});

	it("extends a session within the renewal window", async () => {
		const user = await newUser();
		const { usecase, repository } = setup(user);
		repository.findActiveSessionWithUser.mockResolvedValue({
			...session(SESSION_RENEW_BEFORE_MS - DAY_MS),
			user,
		});

		const result = await usecase.verifySession("token");

		const expected = new Date(NOW.getTime() + SESSION_TTL_MS);
		expect(result?.renewedExpiresAt).toEqual(expected);
		expect(repository.extendSession).toHaveBeenCalledWith(
			"session-1",
			expected,
		);
	});
});

describe("revokeSession", () => {
	it("does nothing without a token", async () => {
		const { usecase, repository } = setup();
		await usecase.revokeSession(undefined);
		expect(repository.deleteSessionByTokenHash).not.toHaveBeenCalled();
	});

	it("deletes by token hash", async () => {
		const { usecase, repository } = setup();
		await usecase.revokeSession("token");
		expect(repository.deleteSessionByTokenHash).toHaveBeenCalledWith(
			sessionToken.hash("token"),
		);
	});
});

const auth = (id: string) => ({
	id,
	email: "admin@example.com",
	role: "admin" as const,
});

describe("getProfile", () => {
	it("never includes password_hash, is_system or disabled_at", async () => {
		const { usecase } = setup(await newUser());

		const profile = await usecase.getProfile(auth("user-1"));

		expect(profile).not.toHaveProperty("password_hash");
		expect(profile).not.toHaveProperty("is_system");
		expect(profile).not.toHaveProperty("disabled_at");
	});

	it("returns the profile fields, or nulls when the user has no profile yet", async () => {
		const user = await newUser();
		const { usecase, repository } = setup(user);

		expect(await usecase.getProfile(auth("user-1"))).toMatchObject({
			first_name: null,
			last_name: null,
			avatar: null,
		});

		repository.findUserWithProfileById.mockResolvedValue({
			user,
			profile: {
				id: "profile-1",
				user_id: "user-1",
				first_name: "Ada",
				last_name: "Lovelace",
				avatar: "https://example.com/a.png",
				created_at: NOW,
				updated_at: NOW,
			},
		});
		expect(await usecase.getProfile(auth("user-1"))).toMatchObject({
			first_name: "Ada",
			last_name: "Lovelace",
			avatar: "https://example.com/a.png",
		});
	});

	it("throws 401 when the user no longer exists", async () => {
		const { usecase } = setup(undefined);
		await expect(usecase.getProfile(auth("x"))).rejects.toBeInstanceOf(
			UnauthorizedError,
		);
	});
});

const ADMIN_PASSWORD = "a-long-enough-password";
const newAdmin = async (overrides = {}) =>
	newUser({
		id: "admin-1",
		password_hash: await passwordHash.hash(ADMIN_PASSWORD),
		...overrides,
	});

const input = (overrides = {}) => ({
	email: "admin@example.com",
	password: ADMIN_PASSWORD,
	...overrides,
});

describe("seedAdmin", () => {
	it("skips when email or password is missing, without touching the repository", async () => {
		const { usecase, repository } = setup();
		expect(await usecase.seedAdmin({})).toEqual({ status: "skipped" });
		expect(repository.findSystemUser).not.toHaveBeenCalled();
	});

	describe("no admin yet", () => {
		it("creates the system admin with a hashed password", async () => {
			const { usecase, repository } = setup(undefined);

			const result = await usecase.seedAdmin(input());

			expect(result).toEqual({ status: "created", userId: "new-1" });
			const created = repository.createUserWithProfile.mock.calls[0][0];
			expect(created).toMatchObject({
				email: "admin@example.com",
				role: "admin",
				is_system: true,
			});
			expect(created.password_hash).not.toBe(ADMIN_PASSWORD);
			expect(
				await passwordHash.compare(
					ADMIN_PASSWORD,
					created.password_hash as string,
				),
			).toBe(true);
		});

		it("rejects an email that belongs to another user", async () => {
			const { usecase, repository } = setup(undefined);
			repository.findUserByEmail.mockResolvedValue(
				await newAdmin({ id: "other" }),
			);
			await expect(usecase.seedAdmin(input())).rejects.toBeInstanceOf(
				ClientError,
			);
		});
	});

	describe("admin exists", () => {
		it("creates the profile of an admin that has none, even when nothing else changed", async () => {
			const { usecase, repository } = setup(await newAdmin());
			await usecase.seedAdmin(input());
			expect(repository.createUserProfileIfMissing).toHaveBeenCalledWith(
				"admin-1",
			);
		});

		it("is unchanged with the same email and password", async () => {
			const admin = await newAdmin();
			const { usecase, repository } = setup(admin);
			expect(await usecase.seedAdmin(input())).toEqual({
				status: "unchanged",
				userId: "admin-1",
			});
			expect(repository.updateUserAndRevokeSessions).not.toHaveBeenCalled();
		});

		it("updates a changed email", async () => {
			const { usecase, repository } = setup(await newAdmin());
			repository.findUserByEmail.mockResolvedValue(undefined);

			expect(
				await usecase.seedAdmin(input({ email: "new@example.com" })),
			).toEqual({ status: "updated", userId: "admin-1", changed: ["email"] });
			expect(repository.updateUserAndRevokeSessions).toHaveBeenCalledWith(
				"admin-1",
				{ email: "new@example.com" },
			);
		});

		it("updates a changed password", async () => {
			const { usecase, repository } = setup(await newAdmin());
			const result = await usecase.seedAdmin(
				input({ password: "another-password-1" }),
			);
			expect(result).toMatchObject({
				status: "updated",
				changed: ["password"],
			});
			const values = repository.updateUserAndRevokeSessions.mock.calls[0][1];
			expect(values.password_hash).toBeDefined();
		});

		it("re-enables a disabled admin", async () => {
			const { usecase, repository } = setup(
				await newAdmin({ disabled_at: NOW }),
			);
			expect(await usecase.seedAdmin(input())).toMatchObject({
				status: "updated",
				changed: ["enabled"],
			});
			expect(repository.updateUserAndRevokeSessions).toHaveBeenCalledWith(
				"admin-1",
				{ disabled_at: null },
			);
		});

		it("rejects an email that belongs to another user", async () => {
			const { usecase, repository } = setup(await newAdmin());
			repository.findUserByEmail.mockResolvedValue(
				await newAdmin({ id: "other", email: "new@example.com" }),
			);
			await expect(
				usecase.seedAdmin(input({ email: "new@example.com" })),
			).rejects.toBeInstanceOf(ClientError);
		});
	});
});
