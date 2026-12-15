import { describe, expect, it } from "vitest";
import { mapMeToUserInfo } from "./mapper";

describe("mapMeToUserInfo", () => {
	it("maps /auth/me to UserInfo with name from full_name and the access shape", () => {
		const user = mapMeToUserInfo({
			id: "u-1",
			email: "jane@example.com",
			full_name: "Jane Doe",
			email_verified: true,
			access: {
				global: ["user_management_access"],
				scopes: { org: { "org-1": ["org_view"] } },
			},
		});

		expect(user).toEqual({
			id: "u-1",
			email: "jane@example.com",
			name: "Jane Doe",
			avatar: "",
			access: {
				global: ["user_management_access"],
				scopes: { org: { "org-1": ["org_view"] } },
			},
		});
	});

	it("defaults missing access members and an empty name", () => {
		const user = mapMeToUserInfo({
			id: "u-2",
			email: "no-name@example.com",
			full_name: "",
			email_verified: false,
			access: { global: null, scopes: null },
		});

		expect(user.name).toBe("no-name@example.com");
		expect(user.access).toEqual({ global: [], scopes: {} });
	});
});
