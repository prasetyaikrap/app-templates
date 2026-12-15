import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { routerState } from "../router-mock";
import { renderPage } from "./page-helpers";

const authProvider = vi.hoisted(() => ({ updatePassword: vi.fn() }));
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

import { Route } from "@/routes/reset-password";

function fill(password: string, confirmPassword: string) {
	fireEvent.change(screen.getByTestId("input_password"), {
		target: { value: password },
	});
	fireEvent.change(screen.getByTestId("input_confirmPassword"), {
		target: { value: confirmPassword },
	});
}

const submit = () =>
	fireEvent.click(
		screen.getByRole("button", { name: "auth.resetPassword.submit" }),
	);

beforeEach(() => {
	vi.clearAllMocks();
	routerState.search = {};
});

describe("reset password page", () => {
	it("reads the token from the URL and ignores anything that is not a string", () => {
		const validate = Route.options.validateSearch as (
			search: Record<string, unknown>,
		) => { token?: string };

		expect(validate({ token: "abc" }).token).toBe("abc");
		expect(validate({ token: 12 }).token).toBeUndefined();
	});

	it("shows an error and no form when the link has no token", () => {
		renderPage(Route);

		expect(screen.getByText("auth.resetPassword.missingToken")).toBeTruthy();
		expect(screen.queryByTestId("input_password")).toBeNull();
	});

	it("validates the new password", async () => {
		routerState.search = { token: "t-1" };
		renderPage(Route);

		fill("short", "different");
		submit();

		expect(await screen.findByText("auth.shared.passwordMin")).toBeTruthy();
		expect(authProvider.updatePassword).not.toHaveBeenCalled();
	});

	it("sends the token with the new password and opens the login page", async () => {
		routerState.search = { token: "t-1", redirect: "/orders" };
		authProvider.updatePassword.mockResolvedValue({ success: true });
		renderPage(Route);

		fill("password1", "password1");
		submit();

		await waitFor(() =>
			expect(routerState.router.navigate).toHaveBeenCalledWith({
				to: "/login",
				search: { redirect: "/orders" },
			}),
		);
		expect(authProvider.updatePassword).toHaveBeenCalledWith({
			password: "password1",
			confirmPassword: "password1",
			token: "t-1",
		});
	});

	it("shows the error and stays when the update fails", async () => {
		routerState.search = { token: "t-1" };
		authProvider.updatePassword.mockResolvedValue({
			success: false,
			error: { type: "x", message: "link expired" },
		});
		renderPage(Route);

		fill("password1", "password1");
		submit();

		await waitFor(() =>
			expect(toaster.create).toHaveBeenCalledWith({
				type: "error",
				title: "link expired",
			}),
		);
		expect(routerState.router.navigate).not.toHaveBeenCalled();
	});
});
