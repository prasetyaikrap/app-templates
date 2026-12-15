// Every permission the app checks; values must match what the backend grants. The first group is go-echo-auth's
// permission catalog (all `global`: held everywhere). The second group is a demo of scoped permissions, for the demo
// routes and the showcase: replace it with the project's own
export const APP_PERMISSION = {
	ADMIN_DASHBOARD_ACCESS: "admin_dashboard_access",
	USER_MANAGEMENT_ACCESS: "user_management_access",
	USER_MANAGEMENT_MODIFY: "user_management_modify",
	USER_MANAGEMENT_ASSIGN_ROLE: "user_management_assign_role",
	USER_MANAGEMENT_REVOKE_SESSIONS: "user_management_revoke_sessions",
	RBAC_ACCESS: "rbac_access",
	RBAC_CREATE: "rbac_create",
	RBAC_MODIFY: "rbac_modify",
	RBAC_DELETE: "rbac_delete",

	ORG_VIEW: "org_view",
	ORG_MANAGE: "org_manage",
	PROJECT_VIEW: "project_view",
	PROJECT_EDIT: "project_edit",
} as const;

export type AppPermission =
	(typeof APP_PERMISSION)[keyof typeof APP_PERMISSION];

// Scope names used in UserAccess.scopes and RBACScope. `org` and `project` are demo scope types: go-echo-auth
// registers none out of the box, so a project that uses scoped roles must register the same type names in its
// `SCOPE_TYPES` (commons/constants/role_permissions.go) and replace these
export const RBAC_SCOPE = {
	ORG: "org",
	PROJECT: "project",
} as const;

export type RBACScopeName = (typeof RBAC_SCOPE)[keyof typeof RBAC_SCOPE];
