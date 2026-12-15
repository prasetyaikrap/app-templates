import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { routerState } from "../router-mock";
import { renderPage } from "./page-helpers";

const authProvider = vi.hoisted(() => ({ forgotPassword: vi.fn() }));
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

import { Route } from "@/routes/forgot-password";

const submit = () =>
	fireEvent.click(
		screen.getByRole("button", { name: "auth.forgotPassword.submit" }),
	);

beforeEach(() => {
	vi.clearAllMocks();
	routerState.search = {};
});

describe("forgot password page", () => {
	it("validates the email", async () => {
		renderPage(Route);

		submit();

		expect(await screen.findByText("auth.shared.validEmail")).toBeTruthy();
		expect(authProvider.forgotPassword).not.toHaveBeenCalled();
	});

	it("asks for the reset link and shows the same answer whatever the account", async () => {
		authProvider.forgotPassword.mockResolvedValue({ success: true });
		renderPage(Route);

		fireEvent.change(screen.getByTestId("input_email"), {
			target: { value: "a@b.co" },
		});
		submit();

		expect(await screen.findByText("auth.forgotPassword.sent")).toBeTruthy();
		expect(authProvider.forgotPassword).toHaveBeenCalledWith({
			email: "a@b.co",
		});
		expect(screen.queryByTestId("input_email")).toBeNull();
	});

	it("shows the error and keeps the form when the request fails", async () => {
		authProvider.forgotPassword.mockResolvedValue({
			success: false,
			error: { type: "x", message: "try later" },
		});
		renderPage(Route);

		fireEvent.change(screen.getByTestId("input_email"), {
			target: { value: "a@b.co" },
		});
		submit();

		await waitFor(() =>
			expect(toaster.create).toHaveBeenCalledWith({
				type: "error",
				title: "try later",
			}),
		);
		expect(screen.getByTestId("input_email")).toBeTruthy();
	});
});
