import type { QueryClient } from "@tanstack/react-query";
import type {
	ColumnDef,
	ColumnFilter,
	ColumnSort,
	RowData,
} from "@tanstack/table-core";
import type { CookieSerializeOptions } from "cookie-es";
import type { ReactNode } from "react";
import type { AppTableFeatures } from "@/hooks/useTable";
import type { ErrorDetail } from "@/providers/data/type";
import type { RBACScope } from "@/providers/rbac/type";

export type BaseKey = string | number;
export type BaseRecord<T extends BaseKey = BaseKey> = {
	id: T;
};

export type Params = {
	slug?: string[] | string;
};

export type SearchParams = {
	preview?: string[] | string;
};

export type PageProps = {
	params: Promise<Params>;
	searchParams: Promise<SearchParams>;
};

export type GenerateMetadataProps = {
	params: Promise<Params>;
	searchParams: Promise<SearchParams>;
};

export type BaseSelectOptions<T = object> = {
	label: string;
	value: string;
	description?: string;
	item?: T;
	Icon?: ReactNode;
	disabled?: boolean;
	meta?: BaseSelectOptionsMeta;
};

export type BaseSelectOptionsMeta = {
	group?: string;
	sub_type?: string[];
};

export type ExtendedColumnDef<T extends RowData = RowData> = {
	type?: "default" | "date" | "currency" | "number";
	textAlign?: string;
	format?: string;
} & ColumnDef<AppTableFeatures, T>;

export type AppError<TError = unknown> = {
	type: string;
	message: string;
	error?: TError;
};

export type ExtendedColumnFilter = {
	is_permanent?: boolean;
} & ColumnFilter;

export type ExtendedSorting = {
	is_permanent?: boolean;
} & ColumnSort;

export type CookieType = {
	name: string;
	value: string;
	domain?: string | undefined;
	expires?: number | Date | undefined;
	path?: string | undefined;
	sameSite?: "strict" | "Strict" | "lax" | "Lax" | "none" | "None" | undefined;
	secure?: boolean | undefined;
};

export type CookieTypeServer = {
	name: string;
	value: string;
} & CookieSerializeOptions;

// What the user may do: permissions held everywhere, plus permissions per scope (scope name → scope ID → permissions)
export type UserAccess = {
	global: string[];
	scopes: Record<string, Record<string, string[]>>;
};

export type UserInfo = {
	id: BaseKey;
	email: string;
	name: string;
	avatar: string;
	access: UserAccess;
};

export type AuthState = {
	isAuthenticated: boolean;
	user?: UserInfo;
};

export type MyRouterContext = {
	queryClient: QueryClient;

	authState: AuthState;
	rbacScope?: RBACScope;
};

// Shape of every rejected API call (see providers/data/handler.ts)
export type ApiError = {
	code: number;
	message: string;
	data?: unknown;
	error?: ErrorDetail | unknown;
	requestId?: string;
};

export type MutationError = ApiError;

// Sidebar/header menu group, declared per route via `staticData.appGroup`; projects extend the union
export type AppGroup = "default";

// Page shell: "default" = admin layout (sidebar + header), "fullscreen" = the page alone
export type RouteLayout = "default" | "fullscreen";

declare module "@tanstack/react-router" {
	interface StaticDataRouteOption {
		appGroup?: AppGroup;
		layout?: RouteLayout;
	}
}
