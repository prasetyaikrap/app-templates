import {
	type AdminSeedResult,
	LOGIN_WINDOW_MS,
	SESSION_TTL_MS,
	type User,
	type UserInsert,
} from "@/services/commons/models/authentications";
import {
	ERR_ADMIN_EMAIL_TAKEN,
	ERR_INVALID_CREDENTIALS,
} from "@/services/commons/models/errors";
import {
	ClientError,
	UnauthorizedError,
} from "@/services/commons/utils/exceptions";
import type { AuthenticationsUsecaseDeps } from "./usecase";

// Records a failed login (dropping failures that left the throttle window), then rejects it with the one generic message
export async function failLogin(
	{ authenticationsRepository, now }: AuthenticationsUsecaseDeps,
	clientIp: string,
): Promise<never> {
	await authenticationsRepository.deleteLoginFailuresOlderThan(
		new Date(now().getTime() - LOGIN_WINDOW_MS),
	);
	await authenticationsRepository.recordLoginFailure(clientIp);
	throw new UnauthorizedError(ERR_INVALID_CREDENTIALS);
}

// Opens a session for a user who just logged in: drops the session of the token they came with,
// cleans up what has expired, and stores the hash of a new token. Returns the raw token.
export async function startSession(
	{ authenticationsRepository, sessionToken }: AuthenticationsUsecaseDeps,
	user: Pick<User, "id">,
	current: Date,
	currentToken?: string,
): Promise<{ token: string; expiresAt: Date }> {
	if (currentToken) {
		await authenticationsRepository.deleteSessionByTokenHash(
			sessionToken.hash(currentToken),
		);
	}
	await authenticationsRepository.deleteExpiredSessionsByUserId(
		user.id,
		current,
	);
	await authenticationsRepository.deleteLoginFailuresOlderThan(
		new Date(current.getTime() - LOGIN_WINDOW_MS),
	);

	const token = sessionToken.generate();
	const expiresAt = new Date(current.getTime() + SESSION_TTL_MS);
	await authenticationsRepository.createSession({
		user_id: user.id,
		token_hash: sessionToken.hash(token),
		expires_at: expiresAt,
	});
	return { token, expiresAt };
}

// An admin email may only be taken by the admin itself
export async function assertEmailAvailable(
	{ authenticationsRepository }: AuthenticationsUsecaseDeps,
	email: string,
	adminId?: string,
): Promise<void> {
	const other = await authenticationsRepository.findUserByEmail(email);
	if (other && other.id !== adminId)
		throw new ClientError(ERR_ADMIN_EMAIL_TAKEN);
}

export async function createAdmin(
	deps: AuthenticationsUsecaseDeps,
	email: string,
	password: string,
): Promise<AdminSeedResult> {
	await assertEmailAvailable(deps, email);
	const created = await deps.authenticationsRepository.createUserWithProfile({
		email,
		password_hash: await deps.passwordHash.hash(password),
		role: "admin",
		is_system: true,
	});
	return { status: "created", userId: created.id };
}

// What differs between the env and the stored admin. `changed` is what revokes sessions;
// a wrong role is fixed silently, as part of `values`.
export async function diffAdmin(
	deps: AuthenticationsUsecaseDeps,
	admin: User,
	email: string,
	password: string,
): Promise<{
	values: Partial<UserInsert>;
	changed: ("email" | "password" | "enabled")[];
}> {
	const values: Partial<UserInsert> = {};
	const changed: ("email" | "password" | "enabled")[] = [];

	if (email !== admin.email) {
		await assertEmailAvailable(deps, email, admin.id);
		values.email = email;
		changed.push("email");
	}
	if (!(await deps.passwordHash.compare(password, admin.password_hash))) {
		values.password_hash = await deps.passwordHash.hash(password);
		changed.push("password");
	}
	if (admin.disabled_at) {
		values.disabled_at = null;
		changed.push("enabled");
	}
	if (admin.role !== "admin") values.role = "admin";

	return { values, changed };
}
