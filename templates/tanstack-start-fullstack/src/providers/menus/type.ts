import type { ReactNode } from "react";
import type { AppPermission } from "@/configs/permissions";

type MenuRoutePath = string;

export interface MenuProvider {
	name: string;
	/**
	 * This property can be used to identify a resource. In some cases, `name` of the resource might be repeated in different resources.
	 * To avoid conflicts, you pass the `identifier` property to be used as the key of the resource.
	 * @default `name` of the resource
	 */
	identifier?: string;
	/**
	 * To configure the resource, you can set `meta` properties. You can use `meta` to store any data related to the resource.
	 * There are some known `meta` properties that are used by the core and extension packages.
	 */
	meta?: MenuMeta;
	/**
	 * The route path of the resource. This property is used by the `<Route />` component in `@tanstack/react-router` to generate the route for the resource.
	 * If not set, the route path will be generated from the `name` property of the resource.
	 * For example, if the `name` of the resource is `posts`, the route path will be `/posts`.
	 * If the `name` of the resource is `users`, the route path will be `/users`.
	 * You can also set a custom route path by setting the `path` property.
	 * For example, if you want to set the route path to `/blog-posts`, you can set the `path` property to `/blog-posts`.
	 */
	path?: MenuRoutePath;
	/**
	 * To set permissions for the resource, you can set the `permissions` property. This property is an array of `AppPermission` values; the resource is shown when the user holds at least one of them in the active scopes (none = always shown).
	 * For example, if you want to restrict access to a resource to only users who can view the org, you can set the `permissions` property to `[APP_PERMISSION.ORG_VIEW]`.
	 */
	permissions?: AppPermission[];
}

export interface KnownMenuMeta {
	/**
	 * This is used when setting the document title, in breadcrumbs and `<Sider />` components.
	 * Therefore it will only work if the related components have implemented the `label` property.
	 */
	label?: string;
	/**
	 * Whether to hide the resource from the sidebar or not.
	 * This property is checked by the `<Sider />` components.
	 * Therefore it will only work if the `<Sider />` component has implemented the `hide` property.
	 */
	hide?: boolean;
	/**
	 * Dedicated data provider name for the resource.
	 * If not set, the default data provider will be used.
	 * You can use this property to pick a data provider for a resource when you have multiple data providers.
	 */
	dataProviderName?: string;
	/**
	 * To nest a resource under another resource, set the parent property to the name of the parent resource.
	 * This will work even if the parent resource is not explicitly defined.
	 */
	parent?: string;
	/**
	 * To pass `icon` to the resource.
	 */
	icon?: ReactNode;

	/**
	 * To group the resource in the sidebar, set the `group` property to the name of the group.
	 */
	groups?: string[];
}

export interface MenuMeta extends KnownMenuMeta {
	[key: string]: unknown;
}
