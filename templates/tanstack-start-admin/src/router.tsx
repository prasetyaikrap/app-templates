import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { PageSkeleton } from "@/components/layouts/page-skeleton";
import * as TanstackQuery from "@/providers/tanstack-query/root-provider";

// Import the generated route tree
import { routeTree } from "@/routeTree.gen";

// Create a new router instance
export const getRouter = () => {
	const rqContext = TanstackQuery.getContext({
		onUnauthorized: () => {
			const { pathname, href } = router.state.location;
			if (pathname === "/login") return;
			rqContext.queryClient.clear();
			router.navigate({ to: "/login", search: { redirect: href } });
		},
	});

	const router = createRouter({
		routeTree,
		context: { ...rqContext },
		defaultPreload: "intent",
		defaultPendingComponent: PageSkeleton,
		defaultPendingMs: 200,
		defaultPendingMinMs: 300,
		Wrap: (props: { children: React.ReactNode }) => {
			return (
				<TanstackQuery.Provider {...rqContext}>
					{props.children}
				</TanstackQuery.Provider>
			);
		},
	});

	setupRouterSsrQueryIntegration({
		router,
		queryClient: rqContext.queryClient,
	});

	return router;
};
