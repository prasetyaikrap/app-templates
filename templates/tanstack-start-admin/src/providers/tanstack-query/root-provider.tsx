import {
	isServer,
	MutationCache,
	QueryCache,
	QueryClient,
	QueryClientProvider,
} from "@tanstack/react-query";
import type { MyRouterContext } from "@/types";
import { isUnauthorizedError } from "@/utils";

type ContextOptions = {
	onUnauthorized?: () => void;
};

/**
 * Creates the QueryClient and router context. Every query and mutation error passes through one handler: a 401
 * (the session could not be renewed) calls `onUnauthorized` in the browser, so the app can leave the page.
 * @param options `onUnauthorized`, called at most once per burst of 401 answers.
 * @returns The router context with the QueryClient.
 */
export function getContext({
	onUnauthorized,
}: ContextOptions = {}): MyRouterContext {
	let handling = false;
	const handleError = (error: unknown) => {
		if (isServer || handling || !isUnauthorizedError(error)) return;
		handling = true;
		try {
			onUnauthorized?.();
		} finally {
			setTimeout(() => {
				handling = false;
			}, 1000);
		}
	};

	const queryClient = new QueryClient({
		queryCache: new QueryCache({ onError: handleError }),
		mutationCache: new MutationCache({ onError: handleError }),
	});

	return {
		queryClient,

		authState: {
			isAuthenticated: false,
		},
	};
}

export function Provider({
	children,
	queryClient,
}: {
	children: React.ReactNode;
	queryClient: QueryClient;
}) {
	return (
		<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
	);
}
