import { Code, HStack, NativeSelect, Stack, Text } from "@chakra-ui/react";
import { useMemo, useState } from "react";
import { CanAccess } from "@/components/layouts/can-access";
import { HasPermission } from "@/components/layouts/has-permission";
import { MOCK_USER } from "@/configs/mock-user";
import { APP_PERMISSION, RBAC_SCOPE } from "@/configs/permissions";
import {
	ResourceContext,
	useResourceContext,
} from "@/contexts/resource-provider/context";
import { usePermission } from "@/hooks/usePermission";
import { RBACProvider } from "@/providers/rbac";
import type { RBACScope } from "@/providers/rbac/type";
import { Demo, ShowcaseSection } from "./showcase-section";

const PROJECT_OPTIONS = ["", "project-1", "project-2", "project-9"];

// Scoped RBAC: the active scopes decide the permissions. The demo swaps in its own RBACProvider for the mock user
export function PermissionsSection() {
	const parent = useResourceContext();
	const [org, setOrg] = useState("org-1");
	const [project, setProject] = useState("project-1");

	const value = useMemo(() => {
		const params: RBACScope = {};
		if (org) params[RBAC_SCOPE.ORG] = org;
		if (project) params[RBAC_SCOPE.PROJECT] = project;
		return {
			authProvider: parent.authProvider,
			dataProvider: parent.dataProvider,
			menuProvider: parent.menuProvider,
			rbacProvider: new RBACProvider({ userInfo: MOCK_USER, params }),
		};
	}, [parent, org, project]);

	return (
		<ShowcaseSection
			anchor="permissions"
			title="Permissions"
			description="A user holds global permissions plus permissions per scope (org, project, …). A route activates scopes by ID in beforeLoad and returns them as rbacScope."
		>
			<ResourceContext.Provider value={value}>
				<Demo
					title="Active scopes"
					description="Change the scopes and watch the effective permissions of the mock user (src/configs/mock-user.ts)."
					code={`// in a route
beforeLoad: ({ context, location }) => {
  const rbacScope = { org: "org-1", project: params.projectId };
  new RBACProvider({ userInfo: context.authState.user ?? null, params: rbacScope })
    .checkRouteAccess({ permissions: [APP_PERMISSION.PROJECT_VIEW], location });
  return { rbacScope };
}`}
				>
					<Stack gap="4">
						<HStack wrap="wrap">
							<Text>org</Text>
							<NativeSelect.Root width="10rem">
								<NativeSelect.Field
									value={org}
									onChange={(event) => setOrg(event.target.value)}
								>
									<option value="">(none)</option>
									<option value="org-1">org-1</option>
									<option value="org-9">org-9 (not held)</option>
								</NativeSelect.Field>
								<NativeSelect.Indicator />
							</NativeSelect.Root>
							<Text>project</Text>
							<NativeSelect.Root width="12rem">
								<NativeSelect.Field
									value={project}
									onChange={(event) => setProject(event.target.value)}
								>
									{PROJECT_OPTIONS.map((option) => (
										<option key={option} value={option}>
											{option || "(none)"}
										</option>
									))}
								</NativeSelect.Field>
								<NativeSelect.Indicator />
							</NativeSelect.Root>
						</HStack>
						<EffectivePermissions />
					</Stack>
				</Demo>

				<Demo
					title="HasPermission, CanAccess and rbacProvider"
					code={`<HasPermission permissions={[PROJECT_EDIT]} fallback={<Text>Read only</Text>}>…</HasPermission>
<HasPermission permissions={[ORG_VIEW, PROJECT_EDIT]} mode="all">…</HasPermission>
const { rbacProvider } = usePermission();
rbacProvider.can(APP_PERMISSION.PROJECT_EDIT); // canAny([...]) / canAll([...])`}
				>
					<PermissionExamples />
				</Demo>
			</ResourceContext.Provider>

			<Demo
				title="Menus"
				description="Menu items take permissions: AppPermission[] (shown when the user holds at least one; none = always shown). See src/providers/menus/index.tsx and the admin layout on /dashboard."
			>
				<Text fontSize="sm" color="fg.muted">
					Menu permissions are checked against the scope of the current route.
				</Text>
			</Demo>
		</ShowcaseSection>
	);
}

function EffectivePermissions() {
	const { rbacProvider } = usePermission();
	const permissions = rbacProvider.getPermissions();

	return (
		<HStack wrap="wrap" minH="8">
			{permissions.length === 0 ? (
				<Text color="fg.muted">No permissions in effect</Text>
			) : (
				permissions.map((permission) => (
					<Code key={permission}>{permission}</Code>
				))
			)}
		</HStack>
	);
}

function PermissionExamples() {
	const { rbacProvider } = usePermission();

	return (
		<Stack gap="2">
			<HasPermission
				permissions={[APP_PERMISSION.PROJECT_EDIT]}
				fallback={
					<Text color="fg.muted">Read only: project_edit is missing</Text>
				}
			>
				<Text color="green.fg">You can edit this project (project_edit)</Text>
			</HasPermission>
			<HasPermission
				permissions={[APP_PERMISSION.ORG_VIEW, APP_PERMISSION.PROJECT_EDIT]}
				mode="all"
				fallback={
					<Text color="fg.muted">
						mode="all": org_view and project_edit are both needed
					</Text>
				}
			>
				<Text color="green.fg">You hold org_view and project_edit</Text>
			</HasPermission>
			<CanAccess can={rbacProvider.can(APP_PERMISSION.ORG_MANAGE)}>
				<Text color="green.fg">
					You can manage the org (nobody can in the mock user)
				</Text>
			</CanAccess>
			<Text fontSize="sm">
				canAny([org_view, org_manage]):{" "}
				{String(
					rbacProvider.canAny([
						APP_PERMISSION.ORG_VIEW,
						APP_PERMISSION.ORG_MANAGE,
					]),
				)}{" "}
				· canAll([]): {String(rbacProvider.canAll([]))}
			</Text>
		</Stack>
	);
}
