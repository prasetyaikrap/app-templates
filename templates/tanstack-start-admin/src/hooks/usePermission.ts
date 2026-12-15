import { useResourceContext } from "@/contexts/resource-provider/context";
import type { RBACProvider } from "@/providers/rbac";

type UsePermissionReturnType = {
	rbacProvider: RBACProvider;
};

// usePermission gives the RBAC provider of the active scopes:
// e.g. rbacProvider.can(APP_PERMISSION.PROJECT_EDIT)
export function usePermission(): UsePermissionReturnType {
	const { rbacProvider } = useResourceContext();

	return { rbacProvider };
}
