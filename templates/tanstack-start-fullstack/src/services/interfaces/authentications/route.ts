import { loginSchema } from "@/services/commons/models/authentications";
import { defineRoute } from "../route";
import type { AuthenticationsHandler } from "./handler";

// Service keys of the authentications module
export function newAuthenticationsRoutes(handler: AuthenticationsHandler) {
	return {
		login: defineRoute(
			{ access: "public", payload: loginSchema },
			handler.login,
		),
		// Public so it still clears a stale cookie when the session is already invalid
		logout: defineRoute({ access: "public" }, handler.logout),
		getProfile: defineRoute({ access: "auth" }, handler.getProfile),
	};
}
