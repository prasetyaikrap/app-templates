import {
	type AdminSeedInput,
	type AdminSeedResult,
	type AuthUser,
	LOGIN_MAX_FAILURES,
	LOGIN_WINDOW_MS,
	type LoginPayload,
	SESSION_RENEW_BEFORE_MS,
	SESSION_TTL_MS,
	type UserProfile,
} from "@/services/commons/models/authentications";
import {
	ERR_AUTHENTICATION_REQUIRED,
	ERR_TOO_MANY_LOGIN_ATTEMPTS,
} from "@/services/commons/models/errors";
import { toAuthUser } from "@/services/commons/utils/authentications";
import {
	TooManyRequestsError,
	UnauthorizedError,
} from "@/services/commons/utils/exceptions";
import type { AuthenticationsRepository } from "@/services/infrastructures/repositories/authentications/repository";
import type { PasswordHash } from "@/services/infrastructures/security/password-hash";
import type { SessionToken } from "@/services/infrastructures/security/session-token.server";
import { createAdmin, diffAdmin, failLogin, startSession } from "./helpers";

export type AuthenticationsUsecaseProps = {
	authenticationsRepository: AuthenticationsRepository;
	passwordHash: PasswordHash;
	sessionToken: SessionToken;
	now?: () => Date; // tests inject a fixed clock
};

// What the helpers receive: the props with their defaults applied
export type AuthenticationsUsecaseDeps = Required<AuthenticationsUsecaseProps>;

export type AuthenticationsUsecase = ReturnType<
	typeof newAuthenticationsUsecase
>;

export function newAuthenticationsUsecase({
	now = () => new Date(),
	...props
}: AuthenticationsUsecaseProps) {
	const deps: AuthenticationsUsecaseDeps = { ...props, now };
	const { authenticationsRepository, passwordHash, sessionToken } = deps;

	return {
		// Returns the raw token (for the cookie) and the user
		login: async (
			payload: LoginPayload,
			clientIp: string,
			currentToken?: string,
		): Promise<{ token: string; expiresAt: Date; user: AuthUser }> => {
			const current = now();

			const failures = await authenticationsRepository.countLoginFailuresSince(
				clientIp,
				new Date(current.getTime() - LOGIN_WINDOW_MS),
			);
			if (failures >= LOGIN_MAX_FAILURES) {
				throw new TooManyRequestsError(ERR_TOO_MANY_LOGIN_ATTEMPTS);
			}

			const user = await authenticationsRepository.findUserByEmail(
				payload.email,
			);
			if (!user) {
				await passwordHash.compareDummy(payload.password);
				return failLogin(deps, clientIp);
			}

			// Compare before the disabled check so timing doesn't reveal disabled accounts
			const ok = await passwordHash.compare(
				payload.password,
				user.password_hash,
			);
			if (!ok || user.disabled_at) return failLogin(deps, clientIp);

			await authenticationsRepository.deleteLoginFailuresByIp(clientIp);
			const session = await startSession(deps, user, current, currentToken);
			return { ...session, user: toAuthUser(user) };
		},

		// null: no, invalid or expired session, or a disabled user.
		// renewedExpiresAt is set when the expiry was slid forward.
		verifySession: async (
			token: string | undefined,
		): Promise<{ user: AuthUser; renewedExpiresAt?: Date } | null> => {
			if (!token) return null;

			const current = now();
			const found = await authenticationsRepository.findActiveSessionWithUser(
				sessionToken.hash(token),
				current,
			);
			if (!found) return null;

			const user = toAuthUser(found.user);
			const remaining = found.session.expires_at.getTime() - current.getTime();
			if (remaining < SESSION_RENEW_BEFORE_MS) {
				const renewedExpiresAt = new Date(current.getTime() + SESSION_TTL_MS);
				await authenticationsRepository.extendSession(
					found.session.id,
					renewedExpiresAt,
				);
				return { user, renewedExpiresAt };
			}
			return { user };
		},

		revokeSession: async (token: string | undefined): Promise<void> => {
			if (!token) return;
			await authenticationsRepository.deleteSessionByTokenHash(
				sessionToken.hash(token),
			);
		},

		getProfile: async (auth: AuthUser): Promise<UserProfile> => {
			const found = await authenticationsRepository.findUserWithProfileById(
				auth.id,
			);
			// The user was deleted mid-session
			if (!found) throw new UnauthorizedError(ERR_AUTHENTICATION_REQUIRED);
			const { user, profile } = found;
			return {
				...toAuthUser(user),
				first_name: profile?.first_name ?? null,
				last_name: profile?.last_name ?? null,
				avatar: profile?.avatar ?? null,
				created_at: user.created_at,
				updated_at: user.updated_at,
			};
		},

		// The env is the source of truth for the one system admin.
		// The input is already validated and normalized (see newAdminSeedSchema).
		seedAdmin: async ({
			email,
			password,
		}: AdminSeedInput): Promise<AdminSeedResult> => {
			if (!email || !password) return { status: "skipped" };

			const admin = await authenticationsRepository.findSystemUser();
			if (!admin) return createAdmin(deps, email, password);

			// An admin created before profiles existed gets its profile here
			await authenticationsRepository.createUserProfileIfMissing(admin.id);

			const { values, changed } = await diffAdmin(deps, admin, email, password);
			if (changed.length === 0)
				return { status: "unchanged", userId: admin.id };

			await authenticationsRepository.updateUserAndRevokeSessions(
				admin.id,
				values,
			);
			return { status: "updated", userId: admin.id, changed };
		},
	};
}
