import {
	deleteCookie,
	getCookie,
	getRequestHeader,
	getRequestIP,
	setCookie,
} from "@tanstack/react-start/server";
import { COOKIES } from "@/configs/cookies";
import { SESSION_COOKIE_OPTIONS } from "@/services/commons/models/authentications";
import type { ServerEnv } from "../configurations/env";

type RequestContextProps = {
	env: Pick<ServerEnv, "CLIENT_IP_HEADER" | "NODE_ENV">;
};

export type RequestContext = ReturnType<typeof newRequestContext>;

// Thin adapter over @tanstack/react-start/server so usecases and handlers stay testable.
// Only valid inside a request: each call reads the current one.
export function newRequestContext({ env }: RequestContextProps) {
	return {
		getSessionToken: (): string | undefined => getCookie(COOKIES.sessionId),

		setSessionToken: (token: string, expiresAt: Date): void => {
			setCookie(COOKIES.sessionId, token, {
				...SESSION_COOKIE_OPTIONS,
				secure: env.NODE_ENV === "production",
				maxAge: Math.max(
					0,
					Math.floor((expiresAt.getTime() - Date.now()) / 1000),
				),
			});
		},

		clearSessionToken: (): void => {
			deleteCookie(COOKIES.sessionId, { path: SESSION_COOKIE_OPTIONS.path });
		},

		// CLIENT_IP_HEADER (first value) -> socket IP -> "unknown"
		getClientIp: (): string => {
			if (env.CLIENT_IP_HEADER) {
				const first = getRequestHeader(env.CLIENT_IP_HEADER)
					?.split(",")[0]
					?.trim();
				if (first) return first;
			}
			return getRequestIP() ?? "unknown";
		},
	};
}
