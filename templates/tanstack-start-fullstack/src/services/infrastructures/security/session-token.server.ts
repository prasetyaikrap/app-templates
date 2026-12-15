import { createHash, randomBytes } from "node:crypto";
import { SESSION_TOKEN_BYTES } from "@/services/commons/models/authentications";

export type SessionToken = ReturnType<typeof newSessionToken>;

export function newSessionToken() {
	return {
		generate: () => randomBytes(SESSION_TOKEN_BYTES).toString("base64url"),
		hash: (token: string) => createHash("sha256").update(token).digest("hex"),
	};
}
