import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { routerState } from "../router-mock";
import { renderPage } from "./page-helpers";

const authProvider = vi.hoisted(() => ({ login: vi.fn() }));
const toaster = vi.hoisted(() => ({ create: vi.fn() }));
const translate = vi.hoisted(() => (key: string) => key);

vi.mock("@tanstack/react-router", () =>
	import("../router-mock").then((m) => m.createRouterMock()),
);
vi.mock("@/hooks/useAuthProvider", () => ({
	useAuthProvider: () => authProvider,
}));
vi.mock("@/hooks/useTranslation", () => ({
	useTranslation: () => ({ translate }),
}));
vi.mock("@/components/ui/toaster", () => ({ toaster }));
vi.mock("@/providers/authentications/auth-guard", () => ({
	redirectIfAuthenticated: vi.fn(),
}));

import { Route } from "@/routes/login";

function fill(email: string, password: string) {
	fireEvent.change(screen.getByTestId("input_email"), {
		target: { value: email },
	});
	fireEvent.change(screen.getByTestId("input_password"), {
		target: { value: password },
	});
}

beforeEach(() => {
	vi.clearAllMocks();
	routerState.search = {};
});

describe("login page", () => {
	it("keeps only same-site redirect targets from the URL", () => {
		const validate = Route.options.validateSearch as (
			search: Record<string, unknown>,
		) => { redirect?: string };

		expect(validate({ redirect: "/orders?x=1" })).toEqual({
			redirect: "/orders?x=1",
		});
		expect(validate({ redirect: "//evil.example" })).toEqual({
			redirect: undefined,
		});
	});

	it("shows the validation messages and does not log in", async () => {
		renderPage(Route);

		fireEvent.click(screen.getByRole("button", { name: "auth.login.submit" }));

		expect(await screen.findByText("auth.shared.validEmail")).toBeTruthy();
		expect(screen.getByText("auth.login.passwordRequired")).toBeTruthy();
		expect(authProvider.login).not.toHaveBeenCalled();
	});

	it("logs in, clears the query cache and goes to the dashboard by default", async () => {
		authProvider.login.mockResolvedValue({
			success: true,
			redirectTo: "/dashboard",
		});
		const queryClient = new QueryClient();
		queryClient.setQueryData(["old"], 1);
		renderPage(Route, queryClient);

		fill("a@b.co", "pw");
		fireEvent.click(screen.getByRole("button", { name: "auth.login.submit" }));

		await waitFor(() =>
			expect(routerState.router.navigate).toHaveBeenCalledWith({
				href: "/dashboard",
			}),
		);
		expect(authProvider.login).toHaveBeenCalledWith({
			email: "a@b.co",
			password: "pw",
			redirectTo: "/dashboard",
		});
		expect(routerState.router.invalidate).toHaveBeenCalled();
		expect(queryClient.getQueryData(["old"])).toBeUndefined();
	});

	it("goes back to the page the user came from", async () => {
		routerState.search = { redirect: "/orders" };
		authProvider.login.mockResolvedValue({
			success: true,
			redirectTo: "/orders",
		});
		renderPage(Route);

		fill("a@b.co", "pw");
		fireEvent.click(screen.getByRole("button", { name: "auth.login.submit" }));

		await waitFor(() =>
			expect(routerState.router.navigate).toHaveBeenCalledWith({
				href: "/orders",
			}),
		);
		expect(authProvider.login).toHaveBeenCalledWith(
			expect.objectContaining({ redirectTo: "/orders" }),
		);
	});

	it("shows the error and stays when the login fails", async () => {
		authProvider.login.mockResolvedValue({
			success: false,
			error: { type: "access_denied", message: "invalid email or password" },
		});
		renderPage(Route);

		fill("a@b.co", "pw");
		fireEvent.click(screen.getByRole("button", { name: "auth.login.submit" }));

		await waitFor(() =>
			expect(toaster.create).toHaveBeenCalledWith({
				type: "error",
				title: "invalid email or password",
			}),
		);
		expect(routerState.router.navigate).not.toHaveBeenCalled();
	});
});
