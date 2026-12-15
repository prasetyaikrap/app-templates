import type { ParsedLocation } from "@tanstack/react-router";
import type { AppPermission, RBACScopeName } from "@/configs/permissions";
import type { UserInfo } from "@/types";

// Active scope IDs, by scope name, e.g. { org: "org-1", project: "project-1" }
export type RBACScope = Partial<Record<RBACScopeName, string>>;

export type RBACProviderProps = {
	userInfo: UserInfo | null;
	params?: RBACScope;
};

// "any": at least one of the permissions; "all": every one of them
export type AccessMode = "any" | "all";

export type CheckRouteAccessPayload = {
	permissions: AppPermission[];
	mode?: AccessMode;
	unauthenticatedRedirectTo?: string;
	unauthorizedRedirectTo?: string;
	location?: ParsedLocation<{}>;
};

export type RBACProviderReturnType = {
	setUserInfo: (userInfo: UserInfo | null) => void;
	setParams: (params: RBACScope) => void;
	getPermissions: () => AppPermission[];
	can: (permission: AppPermission) => boolean;
	canAny: (permissions: AppPermission[]) => boolean;
	canAll: (permissions: AppPermission[]) => boolean;
	checkRouteAccess: (payload: CheckRouteAccessPayload) => void;
};
