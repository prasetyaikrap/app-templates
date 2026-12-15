import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";

const RESOURCE_QUERY_HOOKS = ["useList", "useOne", "useInfiniteList"];

// Invalidates every useList/useOne/useInfiniteList query of these resources (any id, meta, filters)
export function invalidateResources(
	queryClient: QueryClient,
	resources: string[],
): Promise<void> {
	return queryClient.invalidateQueries({
		predicate: (query) => matchesResources(query.queryKey, resources),
	});
}

// Invalidates and refetches (refetchType "all"), then router.invalidate() so loaders using ensureQueryData re-run.
// A loader reads with ensureQueryData, which returns cached data even when stale, so the cache is refetched first;
// nothing observes such a query, hence refetchType "all"
export async function refreshResources(
	queryClient: QueryClient,
	router: AnyRouter,
	resources: string[],
): Promise<void> {
	await queryClient.invalidateQueries({
		predicate: (query) => matchesResources(query.queryKey, resources),
		refetchType: "all",
	});
	await router.invalidate();
}

function matchesResources(
	queryKey: readonly unknown[],
	resources: string[],
): boolean {
	if (!RESOURCE_QUERY_HOOKS.includes(queryKey[0] as string)) return false;
	const resource = (queryKey[1] as { resource?: string } | undefined)?.resource;
	return resource !== undefined && resources.includes(resource);
}
