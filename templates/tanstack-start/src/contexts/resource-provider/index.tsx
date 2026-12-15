"use client";

import { useMemo } from "react";
import { dataProviders } from "@/providers/data";
import { ResourceContext, type ResourceContextType } from "./context";

type ResourceProviderProps = {
	children: React.ReactNode;
};

export default function ResourceProvider({ children }: ResourceProviderProps) {
	const value: ResourceContextType = useMemo(
		() => ({ dataProvider: dataProviders }),
		[],
	);

	return (
		<ResourceContext.Provider value={value}>
			{children}
		</ResourceContext.Provider>
	);
}
