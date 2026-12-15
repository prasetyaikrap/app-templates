import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType, ReactElement } from "react";
import { renderWithChakra } from "../render";

type RouteLike = { options: { component?: unknown } };

/**
 * Renders the component of a mocked file route inside a QueryClientProvider and the Chakra system.
 * @param route The `Route` export of a route file (created with the router mock).
 * @param queryClient The client to provide; a fresh one by default.
 * @returns The Testing Library result and the QueryClient.
 */
export function renderPage(
	route: RouteLike,
	queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	}),
) {
	const Page = route.options.component as ComponentType;
	const element: ReactElement = (
		<QueryClientProvider client={queryClient}>
			<Page />
		</QueryClientProvider>
	);
	return { ...renderWithChakra(element), queryClient };
}
