import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import AdminLayout from "@/components/layouts/admin-layout";
import {
	AUTH_IDENTITY_QUERY_KEY,
	AUTH_IDENTITY_STALE_TIME_MS,
} from "@/configs/constants";
import { useAppGroup } from "@/hooks/useAppGroup";
import { useRouteLayout } from "@/hooks/useRouteLayout";
import { AuthProvider } from "@/providers/authentications";

export const Route = createFileRoute("/_app")({
	beforeLoad: async ({ location, context }) => {
		const authProvider = new AuthProvider();
		const user = await context.queryClient
			.fetchQuery({
				queryKey: AUTH_IDENTITY_QUERY_KEY,
				queryFn: async () => {
					const identity = await authProvider.getIdentity();
					if (!identity) throw new Error("Not authenticated");
					return identity;
				},
				staleTime: AUTH_IDENTITY_STALE_TIME_MS,
			})
			.catch(() => null);

		if (!user) {
			throw redirect({
				to: "/login",
				search: {
					// Use the current location to power a redirect after login
					// (Do not use `router.state.resolvedLocation` as it can
					// potentially lag behind the actual current location)
					redirect: location.href,
				},
			});
		}

		return {
			authState: {
				isAuthenticated: true,
				user,
			},
		};
	},
	component: RouteComponent,
});

function RouteComponent() {
	const appGroup = useAppGroup();
	const layout = useRouteLayout();

	if (layout === "fullscreen") return <Outlet />;

	return (
		<AdminLayout group={appGroup}>
			<Outlet />
		</AdminLayout>
	);
}
