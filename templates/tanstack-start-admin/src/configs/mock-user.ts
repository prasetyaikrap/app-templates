import { APP_PERMISSION, RBAC_SCOPE } from "@/configs/permissions";
import type { UserInfo } from "@/types";

// The signed-in user the AuthProvider blueprint returns until a project wires its own API
export const MOCK_USER: UserInfo = {
	id: "user-1",
	email: "jane@example.com",
	name: "Jane Doe",
	avatar: "",
	access: {
		global: [APP_PERMISSION.ADMIN_DASHBOARD_ACCESS],
		scopes: {
			[RBAC_SCOPE.ORG]: {
				"org-1": [APP_PERMISSION.ORG_VIEW],
			},
			[RBAC_SCOPE.PROJECT]: {
				"project-1": [APP_PERMISSION.PROJECT_VIEW, APP_PERMISSION.PROJECT_EDIT],
				"project-2": [APP_PERMISSION.PROJECT_VIEW],
			},
		},
	},
};
