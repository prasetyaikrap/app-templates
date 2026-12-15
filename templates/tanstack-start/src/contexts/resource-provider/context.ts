import { createContext, useContext } from "react";
import type { DataProviders } from "@/providers/data/type";

export type ResourceContextType = {
	dataProvider: DataProviders;
};

export const ResourceContext = createContext<ResourceContextType | null>(null);

export function useResourceContext() {
	const context = useContext(ResourceContext);
	if (!context) {
		throw new Error("useResourceContext must be used within ResourceProvider");
	}
	return context;
}
