import type { AuthUser, User } from "../models/authentications";

// bcrypt reads at most 72 bytes, and a string's length counts characters, not bytes
export const passwordByteLength = (password: string) =>
	new TextEncoder().encode(password).length;

// The part of a user that is safe to hand to handlers: never the password hash
export const toAuthUser = (user: User): AuthUser => ({
	id: user.id,
	email: user.email,
	role: user.role,
});
