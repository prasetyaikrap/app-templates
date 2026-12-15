import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { AuthUser } from "@/services/commons/models/authentications";
import { defineRoute, dispatchRoute } from "./route";

const admin: AuthUser = {
	id: "1",
	email: "admin@example.com",
	role: "admin",
};
const contributor: AuthUser = { ...admin, id: "2", role: "contributor" };

const contextFor = (user: AuthUser | null) => ({
	resolveAuth: vi.fn(async () => user),
});

function setup() {
	const getOne = vi.fn(async (input: { params: { key: string } }) => ({
		got: input.params.key,
	}));
	const update = vi.fn(
		async (input: { params: { key: string }; payload: { count: number } }) =>
			input,
	);
	const routes = {
		getOne: defineRoute(
			{ params: z.object({ key: z.string().trim().min(1) }) },
			getOne,
		),
		update: defineRoute(
			{
				params: z.object({ key: z.string() }),
				payload: z.object({ count: z.number() }),
			},
			update,
		),
	};
	return { routes, getOne, update };
}

describe("dispatchRoute", () => {
	it("calls the handler of the key with the validated (and transformed) input", async () => {
		const { routes, getOne } = setup();
		await expect(
			dispatchRoute(
				routes,
				{ key: "getOne", params: { key: "  theme " } },
				contextFor(admin),
			),
		).resolves.toEqual({ got: "theme" });
		expect(getOne).toHaveBeenCalledWith({
			params: { key: "theme" },
			auth: admin,
		});
	});

	it("drops parts the route doesn't declare", async () => {
		const { routes, getOne } = setup();
		await dispatchRoute(
			routes,
			{ key: "getOne", params: { key: "a" }, payload: { sneaky: true } },
			contextFor(admin),
		);
		expect(getOne).toHaveBeenCalledWith({
			params: { key: "a" },
			auth: admin,
		});
	});

	it("rejects invalid input with a 400 naming the part, without calling the handler", async () => {
		const { routes, update } = setup();
		await expect(
			dispatchRoute(
				routes,
				{ key: "update", params: { key: "a" }, payload: { count: "x" } },
				contextFor(admin),
			),
		).rejects.toMatchObject({
			statusCode: 400,
			message: expect.stringContaining("Invalid payload"),
		});
		expect(update).not.toHaveBeenCalled();
	});

	it("rejects a missing required part with a 400", async () => {
		const { routes } = setup();
		await expect(
			dispatchRoute(
				routes,
				{ key: "update", params: { key: "a" } },
				contextFor(admin),
			),
		).rejects.toMatchObject({ statusCode: 400 });
	});

	it("returns a 404 for unknown keys, including inherited object properties", async () => {
		const { routes } = setup();
		for (const key of ["nope", "__proto__", "constructor", "toString"]) {
			await expect(
				dispatchRoute(routes, { key }, contextFor(admin)),
			).rejects.toMatchObject({
				statusCode: 404,
			});
		}
	});
});

describe("route access", () => {
	function setupAccess() {
		const handle = vi.fn(async (input: unknown) => input);
		const schema = z.object({ count: z.number() });
		const routes = {
			byDefault: defineRoute({ payload: schema }, handle),
			open: defineRoute({ access: "public", payload: schema }, handle),
			signedIn: defineRoute({ access: "auth" }, handle),
			adminOnly: defineRoute({ access: "admin" }, handle),
		};
		return { routes, handle };
	}

	it("defaults to auth: 401 without a session, even before validating input", async () => {
		const { routes, handle } = setupAccess();
		await expect(
			dispatchRoute(
				routes,
				{ key: "byDefault", payload: { count: "invalid" } },
				contextFor(null),
			),
		).rejects.toMatchObject({ statusCode: 401 });
		expect(handle).not.toHaveBeenCalled();
	});

	it("public: does not resolve auth and passes no auth to the handler", async () => {
		const { routes, handle } = setupAccess();
		const context = contextFor(null);
		await dispatchRoute(
			routes,
			{ key: "open", payload: { count: 1 } },
			context,
		);
		expect(context.resolveAuth).not.toHaveBeenCalled();
		expect(handle).toHaveBeenCalledWith({ payload: { count: 1 } });
	});

	it("auth: the handler receives the signed-in user", async () => {
		const { routes, handle } = setupAccess();
		await dispatchRoute(routes, { key: "signedIn" }, contextFor(contributor));
		expect(handle).toHaveBeenCalledWith({ auth: contributor });
	});

	it("admin: 403 for a contributor, OK for an admin", async () => {
		const { routes, handle } = setupAccess();
		await expect(
			dispatchRoute(routes, { key: "adminOnly" }, contextFor(contributor)),
		).rejects.toMatchObject({ statusCode: 403 });
		expect(handle).not.toHaveBeenCalled();

		await dispatchRoute(routes, { key: "adminOnly" }, contextFor(admin));
		expect(handle).toHaveBeenCalledWith({ auth: admin });
	});
});
