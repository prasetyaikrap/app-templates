// Every permission the app checks. Replace with the project's own; values must match what the backend grants
export const APP_PERMISSION = {
	ORG_VIEW: "org_view",
	ORG_MANAGE: "org_manage",
	PROJECT_VIEW: "project_view",
	PROJECT_EDIT: "project_edit",
} as const;

export type AppPermission =
	(typeof APP_PERMISSION)[keyof typeof APP_PERMISSION];

// Scope names used in UserAccess.scopes and RBACScope. Replace with the project's own
export const RBAC_SCOPE = {
	ORG: "org",
	PROJECT: "project",
} as const;

export type RBACScopeName = (typeof RBAC_SCOPE)[keyof typeof RBAC_SCOPE];
