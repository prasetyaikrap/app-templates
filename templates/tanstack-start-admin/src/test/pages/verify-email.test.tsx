import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { routerState } from "../router-mock";
import { renderPage } from "./page-helpers";

const authProvider = vi.hoisted(() => ({ verifyEmail: vi.fn() }));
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

import { Route } from "@/routes/verify-email";

beforeEach(() => {
	vi.clearAllMocks();
	routerState.search = {};
});

describe("verify email page", () => {
	it("shows an error and calls nothing when the link has no token", () => {
		renderPage(Route);

		expect(screen.getByText("auth.verifyEmail.missingToken")).toBeTruthy();
		expect(authProvider.verifyEmail).not.toHaveBeenCalled();
	});

	it("verifies the token once and offers to continue to the redirect target", async () => {
		routerState.search = { token: "t-1", redirect: "/orders" };
		authProvider.verifyEmail.mockResolvedValue({ success: true });
		renderPage(Route);

		expect(await screen.findByText("auth.verifyEmail.verified")).toBeTruthy();
		expect(authProvider.verifyEmail).toHaveBeenCalledTimes(1);
		expect(authProvider.verifyEmail).toHaveBeenCalledWith({ token: "t-1" });
		expect(
			screen
				.getByRole("link", { name: "auth.verifyEmail.continue" })
				.getAttribute("href"),
		).toBe("/orders");
	});

	it("continues to the dashboard when there is no redirect target", async () => {
		routerState.search = { token: "t-1" };
		authProvider.verifyEmail.mockResolvedValue({ success: true });
		renderPage(Route);

		const link = await screen.findByRole("link", {
			name: "auth.verifyEmail.continue",
		});

		expect(link.getAttribute("href")).toBe("/dashboard");
	});

	it("shows the message of a failed verification", async () => {
		routerState.search = { token: "t-1" };
		authProvider.verifyEmail.mockResolvedValue({
			success: false,
			error: { type: "x", message: "token expired" },
		});
		renderPage(Route);

		expect(await screen.findByText("token expired")).toBeTruthy();
	});

	it("falls back to the generic message when the error has none", async () => {
		routerState.search = { token: "t-1" };
		authProvider.verifyEmail.mockResolvedValue({ success: false });
		renderPage(Route);

		expect(
			await screen.findByText("auth.verifyEmail.invalidLink"),
		).toBeTruthy();
	});
});
