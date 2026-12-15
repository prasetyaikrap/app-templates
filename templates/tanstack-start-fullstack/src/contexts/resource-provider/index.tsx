"use client";

import { useMemo } from "react";
import { useRouteContext } from "@/hooks/useRouteContext";
import { AuthProvider } from "@/providers/authentications";
import { dataProviders } from "@/providers/data";
import type { MenuProvider } from "@/providers/menus/type";
import { RBACProvider } from "@/providers/rbac";
import { ResourceContext, type ResourceContextType } from "./context";

type ResourceProviderProps = {
	children: React.ReactNode;
	menuProvider?: MenuProvider[];
};

export default function ResourceProvider({
	children,
	menuProvider = [],
}: ResourceProviderProps) {
	const { authState, rbacScope } = useRouteContext();

	const value: ResourceContextType = useMemo(() => {
		const authProvider = new AuthProvider();
		const rbacProvider = new RBACProvider({
			userInfo: authState?.user || null,
			params: rbacScope,
		});

		return {
			authProvider,
			dataProvider: dataProviders,
			menuProvider,
			rbacProvider,
		};
	}, [authState, rbacScope, menuProvider]);

	return (
		<ResourceContext.Provider value={value}>
			{children}
		</ResourceContext.Provider>
	);
}
