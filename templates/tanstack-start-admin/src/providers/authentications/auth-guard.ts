import { redirect } from "@tanstack/react-router";
import { getRedirectTarget } from "@/utils";
import { AuthProvider } from ".";

/**
 * Route guard for the account pages (login, register, ...): a signed-in user is sent to the `redirect` target,
 * or to the dashboard. Call it in `beforeLoad`.
 * @param redirectTo The `redirect` search param of the route.
 */
export async function redirectIfAuthenticated(redirectTo?: string) {
	const { authenticated } = await new AuthProvider().check();
	if (authenticated) {
		throw redirect({ href: getRedirectTarget(redirectTo) });
	}
}
