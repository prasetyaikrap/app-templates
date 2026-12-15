import { useRouterState } from "@tanstack/react-router";
import type { AppGroup } from "@/types";

/**
 * Current menu group, taken from the deepest matched route that declares
 * `staticData.appGroup`. Child routes without one inherit their parent's.
 */
export function useAppGroup(): AppGroup {
	return useRouterState({
		select: (state) => {
			for (let i = state.matches.length - 1; i >= 0; i--) {
				const group = state.matches[i].staticData.appGroup;
				if (group) return group;
			}
			return "default";
		},
	});
}
