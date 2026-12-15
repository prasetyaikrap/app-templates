import { useRouterState } from "@tanstack/react-router";
import type { RouteLayout } from "@/types";

/**
 * Page shell of the current route, taken from the deepest matched route that
 * declares `staticData.layout`. Child routes without one inherit their parent's.
 */
export function useRouteLayout(): RouteLayout {
	return useRouterState({
		select: (state) => {
			for (let i = state.matches.length - 1; i >= 0; i--) {
				const layout = state.matches[i].staticData.layout;
				if (layout) return layout;
			}
			return "default";
		},
	});
}
