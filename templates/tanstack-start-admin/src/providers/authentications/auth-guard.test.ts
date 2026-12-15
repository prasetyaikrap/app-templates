import { beforeEach, describe, expect, it, vi } from "vitest";

const check = vi.hoisted(() => vi.fn());

vi.mock(".", () => ({
	AuthProvider: class {
		check = check;
	},
}));

import { redirectIfAuthenticated } from "./auth-guard";

beforeEach(() => {
	vi.clearAllMocks();
});

describe("redirectIfAuthenticated", () => {
	it("lets a signed-out user see the page", async () => {
		check.mockResolvedValue({ authenticated: false });

		await expect(redirectIfAuthenticated("/orders")).resolves.toBeUndefined();
	});

	it("sends a signed-in user to the redirect target", async () => {
		check.mockResolvedValue({ authenticated: true });

		await expect(redirectIfAuthenticated("/orders")).rejects.toMatchObject({
			options: { href: "/orders" },
		});
	});

	it("sends a signed-in user to the dashboard without a target", async () => {
		check.mockResolvedValue({ authenticated: true });

		await expect(redirectIfAuthenticated()).rejects.toMatchObject({
			options: { href: "/dashboard" },
		});
	});

	it("never redirects outside the site", async () => {
		check.mockResolvedValue({ authenticated: true });

		await expect(
			redirectIfAuthenticated("//evil.example"),
		).rejects.toMatchObject({ options: { href: "/dashboard" } });
	});
});
