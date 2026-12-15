import { LayoutDashboard } from "lucide-react";
import type { MenuProvider } from "./type";

// Menu items without `permissions` are always shown. Add `permissions: [APP_PERMISSION.X]` to gate one: it is checked
// against the scope of the current route, so gate scope items with a permission held at the scope the route has
export const menus: MenuProvider[] = [
	{
		name: "dashboard",
		meta: {
			label: "Dashboard",
			group: "default",
			icon: <LayoutDashboard />,
		},
		path: "/dashboard",
	},
];
