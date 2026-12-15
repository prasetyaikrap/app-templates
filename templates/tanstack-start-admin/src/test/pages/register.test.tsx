import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { routerState } from "../router-mock";
import { renderPage } from "./page-helpers";

const authProvider = vi.hoisted(() => ({ register: vi.fn() }));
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

import { Route } from "@/routes/register";

function fill(values: Record<string, string>) {
	for (const [id, value] of Object.entries(values)) {
		fireEvent.change(screen.getByTestId(`input_${id}`), { target: { value } });
	}
}

const submit = () =>
	fireEvent.click(screen.getByRole("button", { name: "auth.register.submit" }));

beforeEach(() => {
	vi.clearAllMocks();
	routerState.search = {};
});

describe("register page", () => {
	it("validates name, email, password length and the confirmation", async () => {
		renderPage(Route);

		submit();

		expect(await screen.findByText("auth.register.nameRequired")).toBeTruthy();
		expect(screen.getByText("auth.shared.validEmail")).toBeTruthy();
		expect(screen.getByText("auth.shared.passwordMin")).toBeTruthy();
		expect(authProvider.register).not.toHaveBeenCalled();
	});

	it("rejects a confirmation that does not match", async () => {
		renderPage(Route);

		fill({
			name: "Ann",
			email: "a@b.co",
			password: "password1",
			confirmPassword: "password2",
		});
		submit();

		expect(
			await screen.findByText("auth.shared.passwordMismatch"),
		).toBeTruthy();
		expect(authProvider.register).not.toHaveBeenCalled();
	});

	it("creates the account, tells the user to verify the email and opens the login page", async () => {
		routerState.search = { redirect: "/orders" };
		authProvider.register.mockResolvedValue({ success: true });
		renderPage(Route);

		fill({
			name: "Ann",
			email: "a@b.co",
			password: "password1",
			confirmPassword: "password1",
		});
		submit();

		await waitFor(() =>
			expect(routerState.router.navigate).toHaveBeenCalledWith({
				to: "/login",
				search: { redirect: "/orders" },
			}),
		);
		expect(authProvider.register).toHaveBeenCalledWith({
			name: "Ann",
			email: "a@b.co",
			password: "password1",
			confirmPassword: "password1",
		});
		expect(toaster.create).toHaveBeenCalledWith({
			type: "success",
			title: "auth.register.successTitle",
			description: "auth.register.successDescription",
		});
	});

	it("shows the error and stays when the registration fails", async () => {
		authProvider.register.mockResolvedValue({
			success: false,
			error: { type: "provider_auth_register", message: "email taken" },
		});
		renderPage(Route);

		fill({
			name: "Ann",
			email: "a@b.co",
			password: "password1",
			confirmPassword: "password1",
		});
		submit();

		await waitFor(() =>
			expect(toaster.create).toHaveBeenCalledWith({
				type: "error",
				title: "email taken",
			}),
		);
		expect(routerState.router.navigate).not.toHaveBeenCalled();
	});
});
