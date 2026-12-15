import type { ReactNode } from "react";
import { vi } from "vitest";

export const routerState = {
	search: {} as Record<string, unknown>,
	router: { navigate: vi.fn(), invalidate: vi.fn() },
};

/**
 * Builds a replacement for `@tanstack/react-router` for page tests: `createFileRoute` returns the route options
 * with `useSearch` reading `routerState.search`, `Link` is an anchor and `useRouter` returns `routerState.router`.
 * Everything else (such as `redirect`) stays real.
 * @returns The module to return from a `vi.mock("@tanstack/react-router", ...)` factory.
 */
export async function createRouterMock() {
	const actual = await vi.importActual<typeof import("@tanstack/react-router")>(
		"@tanstack/react-router",
	);

	return {
		...actual,
		createFileRoute: () => (options: Record<string, unknown>) => ({
			options,
			useSearch: () => routerState.search,
		}),
		Link: ({ children, to }: { children: ReactNode; to: string }) => (
			<a href={to}>{children}</a>
		),
		useRouter: () => routerState.router,
	};
}
