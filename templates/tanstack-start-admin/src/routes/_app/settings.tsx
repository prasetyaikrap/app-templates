import { createFileRoute } from "@tanstack/react-router";
import { PageLayout } from "@/components/layouts/page-layout";
import { APP_PERMISSION, RBAC_SCOPE } from "@/configs/permissions";
import { RBACProvider } from "@/providers/rbac";
import type { RBACScope } from "@/providers/rbac/type";

export const Route = createFileRoute("/_app/settings")({
	beforeLoad: ({ context, location }) => {
		const rbacScope: RBACScope = { [RBAC_SCOPE.ORG]: "org-1" };
		const rbacProvider = new RBACProvider({
			userInfo: context.authState.user ?? null,
			params: rbacScope,
		});
		rbacProvider.checkRouteAccess({
			permissions: [APP_PERMISSION.ORG_MANAGE],
			location,
		});

		return { rbacScope };
	},
	component: RouteComponent,
});

function RouteComponent() {
	return <PageLayout title="Settings" subtitle="Needs org_manage" />;
}
