import type { ResponseBody } from "@/providers/data/type";
import type { AuthenticationsUsecase } from "@/services/applications/usecases/authentications/usecase";
import type {
	AuthUser,
	LoginPayload,
	UserProfile,
} from "@/services/commons/models/authentications";
import type { RequestContext } from "@/services/infrastructures/http/request.server";

type AuthenticationsHandlerProps = {
	authenticationsUsecase: AuthenticationsUsecase;
	requestContext: RequestContext;
};

export type AuthenticationsHandler = ReturnType<
	typeof newAuthenticationsHandler
>;

// Maps requests to the usecase and sets or clears the session cookie
export function newAuthenticationsHandler({
	authenticationsUsecase,
	requestContext,
}: AuthenticationsHandlerProps) {
	return {
		login: async ({
			payload,
		}: {
			payload: LoginPayload;
		}): Promise<ResponseBody<UserProfile>> => {
			const result = await authenticationsUsecase.login(
				payload,
				requestContext.getClientIp(),
				requestContext.getSessionToken(),
			);
			requestContext.setSessionToken(result.token, result.expiresAt);
			// The raw token only goes in the cookie, never in the body
			const profile = await authenticationsUsecase.getProfile(result.user);
			return { code: 200, message: "Logged in", data: profile };
		},

		logout: async (): Promise<ResponseBody<null>> => {
			await authenticationsUsecase.revokeSession(
				requestContext.getSessionToken(),
			);
			requestContext.clearSessionToken();
			return { code: 200, message: "Logged out", data: null };
		},

		getProfile: async ({
			auth,
		}: {
			auth: AuthUser;
		}): Promise<ResponseBody<UserProfile>> => ({
			code: 200,
			message: "Success",
			data: await authenticationsUsecase.getProfile(auth),
		}),
	};
}
