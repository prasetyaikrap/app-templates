import type { AuthMeResponse } from "@/providers/data/api/type";
import type { UserInfo } from "@/types";

/**
 * Maps go-echo-auth's `/auth/me` data to the app's UserInfo. `name` comes from `full_name`, and `access` keeps the
 * `{ global, scopes }` shape with empty defaults.
 * @param me The `data` member of the `/auth/me` response.
 * @returns The UserInfo used by the router context and the RBAC provider.
 */
export function mapMeToUserInfo(me: AuthMeResponse["data"]): UserInfo {
	return {
		id: me.id,
		email: me.email,
		name: me.full_name || me.email,
		avatar: "",
		access: {
			global: me.access?.global ?? [],
			scopes: me.access?.scopes ?? {},
		},
	};
}
