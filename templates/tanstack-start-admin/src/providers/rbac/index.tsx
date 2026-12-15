import { redirect } from "@tanstack/react-router";
import type { AppPermission } from "@/configs/permissions";
import type { UserInfo } from "@/types";
import type {
	AccessMode,
	CheckRouteAccessPayload,
	RBACProviderProps,
	RBACProviderReturnType,
	RBACScope,
} from "./type";

// RBACProvider answers what the user can do in the active scopes (e.g. an org
// and a project). A user holds `access.global` everywhere plus
// `access.scopes[scopeName][scopeId]` inside a scope; the permissions in
// effect are the global ones plus those of every active scope. Guards ask for
// a permission (APP_PERMISSION) with can, canAny, canAll and checkRouteAccess
export class RBACProvider implements RBACProviderReturnType {
	private payload: RBACProviderProps;

	constructor(payload: RBACProviderProps) {
		this.payload = payload;

		this.setUserInfo = this.setUserInfo.bind(this);
		this.setParams = this.setParams.bind(this);
		this.getPermissions = this.getPermissions.bind(this);
		this.can = this.can.bind(this);
		this.canAny = this.canAny.bind(this);
		this.canAll = this.canAll.bind(this);
		this.checkRouteAccess = this.checkRouteAccess.bind(this);
	}

	setUserInfo(userInfo: UserInfo | null) {
		this.payload.userInfo = userInfo;
	}

	setParams(params: RBACScope) {
		this.payload.params = params;
	}

	// The permissions held everywhere plus those of every active scope
	getPermissions(): AppPermission[] {
		const access = this.payload.userInfo?.access;
		if (!access) return [];

		const held = new Set<string>(access.global ?? []);
		for (const [scope, id] of Object.entries(this.payload.params ?? {})) {
			if (!id) continue;
			for (const permission of access.scopes?.[scope]?.[id] ?? []) {
				held.add(permission);
			}
		}
		return [...held] as AppPermission[];
	}

	can(permission: AppPermission): boolean {
		return this.getPermissions().includes(permission);
	}

	// False when no permission is given, so an empty requirement never grants
	canAny(permissions: AppPermission[]): boolean {
		const held = this.getPermissions();
		return permissions.some((permission) => held.includes(permission));
	}

	// False when no permission is given, so an empty requirement never grants
	canAll(permissions: AppPermission[]): boolean {
		if (permissions.length === 0) return false;
		const held = this.getPermissions();
		return permissions.every((permission) => held.includes(permission));
	}

	// For a route's beforeLoad: sends a signed-out user to `/login` (the
	// boilerplate has no such route; add it or change the redirect) and a user
	// without the permissions to the unauthorized page
	checkRouteAccess({
		permissions,
		mode = "any",
		unauthenticatedRedirectTo = "/login",
		unauthorizedRedirectTo = "/unauthorized",
		location,
	}: CheckRouteAccessPayload) {
		if (!this.payload.userInfo) {
			throw redirect({
				to: unauthenticatedRedirectTo,
				search: {
					// Use the current location to power a redirect after login
					redirect: location?.href,
				},
			});
		}

		if (!this.checkAccess(permissions, mode)) {
			throw redirect({
				to: unauthorizedRedirectTo,
			});
		}
	}

	private checkAccess(permissions: AppPermission[], mode: AccessMode): boolean {
		return mode === "all" ? this.canAll(permissions) : this.canAny(permissions);
	}
}
