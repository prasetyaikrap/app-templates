import type { AuthenticationsUsecase } from "@/services/applications/usecases/authentications/usecase";
import type { AuthUser } from "@/services/commons/models/authentications";
import type { RequestContext } from "@/services/infrastructures/http/request.server";

type AuthMiddlewareHandlerProps = {
	authenticationsUsecase: AuthenticationsUsecase;
	requestContext: RequestContext;
};

export type AuthMiddlewareHandler = ReturnType<typeof newAuthMiddlewareHandler>;

// Request-level authentication, run by dispatchRoute before the handler of a non-public route
export function newAuthMiddlewareHandler({
	authenticationsUsecase,
	requestContext,
}: AuthMiddlewareHandlerProps) {
	return {
		// The signed-in user of the request's session cookie, or null.
		// A stale cookie is cleared; a session close to expiry is extended and its cookie renewed.
		verifyAuthentication: async (): Promise<AuthUser | null> => {
			const token = requestContext.getSessionToken();
			const result = await authenticationsUsecase.verifySession(token);
			if (!result) {
				if (token) requestContext.clearSessionToken();
				return null;
			}
			if (token && result.renewedExpiresAt) {
				requestContext.setSessionToken(token, result.renewedExpiresAt);
			}
			return result.user;
		},
	};
}
