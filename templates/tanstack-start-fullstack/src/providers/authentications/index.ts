import { initServices } from "@/services";
import type { UserInfo } from "@/types";
import type {
	AuthActionResponse,
	AuthProviderReturnType,
	CheckResponse,
} from "./type";

type BaseParams = {
	resource?: string;
};

type LoginParams = {
	email: string;
	password: string;
	redirectTo?: string;
} & BaseParams;

type CheckParams = {} & BaseParams;

const services = initServices();

// AuthProvider backed by the services entrypoint. The session lives in an httpOnly
// cookie that only the server reads and writes, so there is nothing to store here.
export class AuthProvider implements AuthProviderReturnType {
	constructor() {
		this.login = this.login.bind(this);
		this.check = this.check.bind(this);
		this.logout = this.logout.bind(this);
		this.getIdentity = this.getIdentity.bind(this);
	}

	async login({
		email,
		password,
		redirectTo,
	}: LoginParams): Promise<AuthActionResponse> {
		try {
			await services.login({ payload: { email, password } });
			return { success: true, redirectTo: redirectTo ?? "/dashboard" };
		} catch (error) {
			return {
				success: false,
				error: {
					type: "provider_auth_login",
					// The server message is already generic
					message: (error as Error)?.message || "Something Went Wrong",
				},
			};
		}
	}

	async check(_params?: CheckParams): Promise<CheckResponse> {
		try {
			await services.getProfile({});
			return { authenticated: true };
		} catch (error) {
			return {
				authenticated: false,
				redirectTo: "/login",
				logout: true,
				error: {
					type: "provider_auth_check",
					message: (error as Error)?.message || "Authentication Failed",
				},
			};
		}
	}

	async logout(): Promise<AuthActionResponse> {
		try {
			await services.logout({});
			return { success: true, redirectTo: "/login" };
		} catch (error) {
			return {
				success: false,
				error: {
					type: "provider_auth_logout",
					message: (error as Error)?.message || "Logout Failed",
				},
			};
		}
	}

	// Permissions are not implemented yet, so `access` is empty
	async getIdentity<T = UserInfo | null>(): Promise<T> {
		try {
			const { data } = await services.getProfile({});
			return {
				id: data.id,
				email: data.email,
				name:
					[data.first_name, data.last_name].filter(Boolean).join(" ") ||
					data.email,
				avatar: data.avatar ?? "",
				access: { global: [], scopes: {} },
			} satisfies UserInfo as T;
		} catch {
			return null as T;
		}
	}
}
