import { describe, expect, it } from "vitest";
import { APP_PERMISSION } from "@/configs/permissions";
import type { UserInfo } from "@/types";
import { RBACProvider } from ".";

const { ORG_VIEW, ORG_MANAGE, PROJECT_VIEW, PROJECT_EDIT } = APP_PERMISSION;

function createUser(access: UserInfo["access"]): UserInfo {
	return { id: "u1", email: "a@b.c", name: "A", avatar: "", access };
}

const scoped = createUser({
	global: [],
	scopes: {
		org: { "org-1": [ORG_VIEW] },
		project: { "p-1": [PROJECT_VIEW, PROJECT_EDIT], "p-2": [PROJECT_VIEW] },
	},
});

function thrownRedirect(callback: () => void): string | undefined {
	try {
		callback();
	} catch (error) {
		return (error as { options?: { to?: string } }).options?.to;
	}
	return undefined;
}

describe("RBACProvider.getPermissions", () => {
	it("is empty without a user", () => {
		expect(new RBACProvider({ userInfo: null }).getPermissions()).toEqual([]);
	});

	it("returns global permissions without any scope", () => {
		const rbac = new RBACProvider({
			userInfo: createUser({ global: [ORG_MANAGE], scopes: {} }),
		});
		expect(rbac.getPermissions()).toEqual([ORG_MANAGE]);
	});

	it("returns the permissions of one scope", () => {
		const rbac = new RBACProvider({
			userInfo: scoped,
			params: { org: "org-1" },
		});
		expect(rbac.getPermissions()).toEqual([ORG_VIEW]);
	});

	it("merges two scopes and global without duplicates", () => {
		const user = createUser({
			global: [PROJECT_VIEW],
			scopes: scoped.access.scopes,
		});
		const rbac = new RBACProvider({
			userInfo: user,
			params: { org: "org-1", project: "p-1" },
		});
		expect([...rbac.getPermissions()].sort()).toEqual(
			[ORG_VIEW, PROJECT_EDIT, PROJECT_VIEW].sort(),
		);
	});

	it("ignores a scope ID the user does not hold", () => {
		const rbac = new RBACProvider({
			userInfo: scoped,
			params: { org: "org-9", project: "p-9" },
		});
		expect(rbac.getPermissions()).toEqual([]);
	});

	it("ignores an unset scope ID", () => {
		const rbac = new RBACProvider({
			userInfo: scoped,
			params: { org: undefined },
		});
		expect(rbac.getPermissions()).toEqual([]);
	});
});

describe("RBACProvider checks", () => {
	const rbac = new RBACProvider({
		userInfo: scoped,
		params: { org: "org-1", project: "p-2" },
	});

	it("can", () => {
		expect(rbac.can(PROJECT_VIEW)).toBe(true);
		expect(rbac.can(PROJECT_EDIT)).toBe(false);
	});

	it("canAny and canAll", () => {
		expect(rbac.canAny([PROJECT_EDIT, ORG_VIEW])).toBe(true);
		expect(rbac.canAny([PROJECT_EDIT, ORG_MANAGE])).toBe(false);
		expect(rbac.canAll([PROJECT_VIEW, ORG_VIEW])).toBe(true);
		expect(rbac.canAll([PROJECT_VIEW, PROJECT_EDIT])).toBe(false);
	});

	it("denies an empty list for both", () => {
		expect(rbac.canAny([])).toBe(false);
		expect(rbac.canAll([])).toBe(false);
	});

	it("reflects setParams and setUserInfo", () => {
		const provider = new RBACProvider({ userInfo: null });
		expect(provider.can(ORG_VIEW)).toBe(false);
		provider.setUserInfo(scoped);
		provider.setParams({ org: "org-1" });
		expect(provider.can(ORG_VIEW)).toBe(true);
		provider.setUserInfo(null);
		expect(provider.can(ORG_VIEW)).toBe(false);
	});

	it("works when methods are destructured", () => {
		const { can, canAny, canAll, getPermissions, checkRouteAccess } = rbac;
		expect(can(ORG_VIEW)).toBe(true);
		expect(canAny([ORG_VIEW])).toBe(true);
		expect(canAll([ORG_VIEW])).toBe(true);
		expect(getPermissions()).toContain(ORG_VIEW);
		expect(() => checkRouteAccess({ permissions: [ORG_VIEW] })).not.toThrow();
	});
});

describe("RBACProvider.checkRouteAccess", () => {
	it("redirects to /login without a user", () => {
		const rbac = new RBACProvider({ userInfo: null });
		const result = thrownRedirect(() =>
			rbac.checkRouteAccess({ permissions: [ORG_VIEW] }),
		);
		expect(result).toBe("/login");
	});

	it("redirects to /unauthorized when denied", () => {
		const rbac = new RBACProvider({
			userInfo: scoped,
			params: { org: "org-1" },
		});
		const any = thrownRedirect(() =>
			rbac.checkRouteAccess({ permissions: [ORG_MANAGE] }),
		);
		const all = thrownRedirect(() =>
			rbac.checkRouteAccess({
				permissions: [ORG_VIEW, ORG_MANAGE],
				mode: "all",
			}),
		);
		expect(any).toBe("/unauthorized");
		expect(all).toBe("/unauthorized");
	});

	it("does not throw when allowed", () => {
		const rbac = new RBACProvider({
			userInfo: scoped,
			params: { org: "org-1" },
		});
		expect(() =>
			rbac.checkRouteAccess({ permissions: [ORG_VIEW, ORG_MANAGE] }),
		).not.toThrow();
		expect(() =>
			rbac.checkRouteAccess({ permissions: [ORG_VIEW], mode: "all" }),
		).not.toThrow();
	});
});
