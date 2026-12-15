import { LayoutDashboard, Settings } from "lucide-react";
import { APP_PERMISSION } from "@/configs/permissions";
import type { MenuProvider } from "./type";

// Menu permissions are checked against the scope of the current route, so a project-level permission would hide
// "Project 1" on pages without that project active. Gate scope items with an org-level permission instead
export const menus: MenuProvider[] = [
	{
		name: "dashboard",
		meta: {
			label: "Dashboard",
			group: "default",
			icon: <LayoutDashboard />,
		},
		path: "/dashboard",
		permissions: [APP_PERMISSION.ADMIN_DASHBOARD_ACCESS],
	},
	{
		name: "project-1",
		meta: {
			label: "Project 1",
			group: "default",
			icon: <LayoutDashboard />,
		},
		path: "/projects/project-1",
		permissions: [APP_PERMISSION.ORG_VIEW],
	},
	{
		name: "settings",
		meta: {
			label: "Settings",
			group: "default",
			icon: <Settings />,
		},
		path: "/settings",
		permissions: [APP_PERMISSION.ORG_MANAGE],
	},
];
