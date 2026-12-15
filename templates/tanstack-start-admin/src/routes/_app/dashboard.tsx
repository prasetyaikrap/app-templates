import { Button, Code, HStack, Text } from "@chakra-ui/react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { HasPermission } from "@/components/layouts/has-permission";
import { PageLayout } from "@/components/layouts/page-layout";
import { PageSection } from "@/components/layouts/page-section";
import { APP_PERMISSION, RBAC_SCOPE } from "@/configs/permissions";
import { usePermission } from "@/hooks/usePermission";
import { RBACProvider } from "@/providers/rbac";
import type { RBACScope } from "@/providers/rbac/type";

export const Route = createFileRoute("/_app/dashboard")({
	beforeLoad: ({ context, location }) => {
		const rbacScope: RBACScope = { [RBAC_SCOPE.ORG]: "org-1" };
		const rbacProvider = new RBACProvider({
			userInfo: context.authState.user ?? null,
			params: rbacScope,
		});
		rbacProvider.checkRouteAccess({
			permissions: [APP_PERMISSION.ADMIN_DASHBOARD_ACCESS],
			location,
		});

		return { rbacScope };
	},
	component: RouteComponent,
});

function RouteComponent() {
	const { rbacProvider } = usePermission();
	const permissions = rbacProvider.getPermissions();

	return (
		<PageLayout title="Dashboard" subtitle="Scoped permissions demo">
			<PageSection
				title="Your permissions"
				description="The global permissions plus those of the active scopes (org-1)"
			>
				<HStack wrap="wrap">
					{permissions.map((permission) => (
						<Code key={permission}>{permission}</Code>
					))}
				</HStack>
			</PageSection>
			<PageSection title="Gated content">
				<HasPermission
					permissions={[APP_PERMISSION.ORG_MANAGE]}
					fallback={<Text color="fg.muted">You can't manage this org</Text>}
				>
					<Text>You can manage this org</Text>
				</HasPermission>
			</PageSection>
			<PageSection title="Projects">
				<HStack>
					<Button asChild variant="outline">
						<Link to="/projects/$projectId" params={{ projectId: "project-1" }}>
							Project 1 (can edit)
						</Link>
					</Button>
					<Button asChild variant="outline">
						<Link to="/projects/$projectId" params={{ projectId: "project-2" }}>
							Project 2 (view only)
						</Link>
					</Button>
					<Button asChild variant="outline">
						<Link to="/settings">Settings (denied)</Link>
					</Button>
					<Button asChild variant="outline">
						<Link to="/focus">Focus (fullscreen)</Link>
					</Button>
				</HStack>
			</PageSection>
		</PageLayout>
	);
}
