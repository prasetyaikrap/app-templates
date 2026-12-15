import type { ReactNode } from "react";
import type { AppPermission } from "@/configs/permissions";
import { usePermission } from "@/hooks/usePermission";
import type { AccessMode } from "@/providers/rbac/type";

type HasPermissionProps = {
	children: ReactNode;
	permissions: AppPermission[];
	mode?: AccessMode;
	fallback?: ReactNode;
};

// HasPermission renders its children only when the user holds the permissions
// in the active scopes (see RBACProvider). `mode` "any" (default) needs one of
// them, "all" needs every one; `fallback` renders otherwise
export function HasPermission({
	children,
	permissions,
	mode = "any",
	fallback = null,
}: HasPermissionProps) {
	const { rbacProvider } = usePermission();

	const allowed =
		mode === "all"
			? rbacProvider.canAll(permissions)
			: rbacProvider.canAny(permissions);

	return <>{allowed ? children : fallback}</>;
}
