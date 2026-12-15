import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_IDENTITY_QUERY_KEY } from "@/configs/constants";

const authProvider = vi.hoisted(() => ({ getIdentity: vi.fn() }));

vi.mock("@tanstack/react-router", () =>
	import("../router-mock").then((m) => m.createRouterMock()),
);
vi.mock("@/providers/authentications", () => ({
	AuthProvider: class {
		getIdentity = authProvider.getIdentity;
	},
}));

import { Route } from "@/routes/_app/route";

const user = {
	id: "u-1",
	email: "a@b.co",
	name: "Ann",
	avatar: "",
	access: { global: [], scopes: {} },
};

type BeforeLoad = (args: {
	location: { href: string };
	context: { queryClient: QueryClient };
}) => Promise<{ authState: { isAuthenticated: boolean; user: typeof user } }>;

const beforeLoad = Route.options.beforeLoad as unknown as BeforeLoad;

function run(queryClient: QueryClient, href = "/orders") {
	return beforeLoad({ location: { href }, context: { queryClient } });
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe("_app route guard", () => {
	it("puts the signed-in user in the route context", async () => {
		authProvider.getIdentity.mockResolvedValue(user);

		const context = await run(new QueryClient());

		expect(context).toEqual({ authState: { isAuthenticated: true, user } });
	});

	it("asks the auth service once for page changes inside the cache time", async () => {
		authProvider.getIdentity.mockResolvedValue(user);
		const queryClient = new QueryClient();

		await run(queryClient);
		await run(queryClient);
		await run(queryClient);

		expect(authProvider.getIdentity).toHaveBeenCalledTimes(1);
	});

	it("asks again once the cached identity is cleared (logout, 401)", async () => {
		authProvider.getIdentity.mockResolvedValue(user);
		const queryClient = new QueryClient();

		await run(queryClient);
		queryClient.clear();
		await run(queryClient);

		expect(authProvider.getIdentity).toHaveBeenCalledTimes(2);
	});

	it("redirects to the login page with the current location when there is no session", async () => {
		authProvider.getIdentity.mockResolvedValue(null);

		await expect(
			run(new QueryClient(), "/orders?page=2"),
		).rejects.toMatchObject({
			options: { to: "/login", search: { redirect: "/orders?page=2" } },
		});
	});

	it("does not cache a missing session", async () => {
		const queryClient = new QueryClient();
		authProvider.getIdentity.mockResolvedValueOnce(null);
		await run(queryClient).catch(() => undefined);

		expect(queryClient.getQueryData(AUTH_IDENTITY_QUERY_KEY)).toBeUndefined();

		authProvider.getIdentity.mockResolvedValueOnce(user);
		await expect(run(queryClient)).resolves.toMatchObject({
			authState: { isAuthenticated: true },
		});
	});
});
