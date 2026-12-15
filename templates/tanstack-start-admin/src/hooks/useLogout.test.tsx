import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const authProvider = vi.hoisted(() => ({ logout: vi.fn() }));
const router = vi.hoisted(() => ({ navigate: vi.fn() }));
const toaster = vi.hoisted(() => ({ create: vi.fn() }));
const translate = vi.hoisted(() => (key: string) => key);

vi.mock("./useAuthProvider", () => ({ useAuthProvider: () => authProvider }));
vi.mock("./useTranslation", () => ({ useTranslation: () => ({ translate }) }));
vi.mock("@tanstack/react-router", () => ({ useRouter: () => router }));
vi.mock("@/components/ui/toaster", () => ({ toaster }));

import { useLogout } from "./useLogout";

function setup() {
	const queryClient = new QueryClient();
	queryClient.setQueryData(["private"], { secret: true });
	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
	);
	return { queryClient, ...renderHook(() => useLogout(), { wrapper }) };
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe("useLogout", () => {
	it("logs out, empties the query cache and goes to the login page", async () => {
		authProvider.logout.mockResolvedValue({
			success: true,
			redirectTo: "/login",
		});
		const { result, queryClient } = setup();

		await act(() => result.current.logout());

		expect(authProvider.logout).toHaveBeenCalledTimes(1);
		expect(queryClient.getQueryData(["private"])).toBeUndefined();
		expect(router.navigate).toHaveBeenCalledWith({ to: "/login" });
		expect(result.current.isLoggingOut).toBe(false);
	});

	it("keeps the data and the page and shows an error when the logout fails", async () => {
		authProvider.logout.mockResolvedValue({
			success: false,
			error: { type: "provider_auth_logout", message: "network down" },
		});
		const { result, queryClient } = setup();

		await act(() => result.current.logout());

		expect(toaster.create).toHaveBeenCalledWith({
			type: "error",
			title: "network down",
		});
		expect(queryClient.getQueryData(["private"])).toEqual({ secret: true });
		expect(router.navigate).not.toHaveBeenCalled();
		expect(result.current.isLoggingOut).toBe(false);
	});

	it("reports the logging out state while the call is running", async () => {
		let finish: (value: unknown) => void = () => {};
		authProvider.logout.mockReturnValue(
			new Promise((resolve) => {
				finish = resolve;
			}),
		);
		const { result } = setup();

		let pending: Promise<void> = Promise.resolve();
		act(() => {
			pending = result.current.logout();
		});
		expect(result.current.isLoggingOut).toBe(true);

		await act(async () => {
			finish({ success: true, redirectTo: "/login" });
			await pending;
		});
		expect(result.current.isLoggingOut).toBe(false);
	});
});
