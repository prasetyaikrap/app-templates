import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getContext } from "./root-provider";

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("getContext", () => {
	it("calls onUnauthorized when a query fails with a 401", async () => {
		const onUnauthorized = vi.fn();
		const { queryClient } = getContext({ onUnauthorized });

		await queryClient
			.fetchQuery({
				queryKey: ["a"],
				queryFn: () => Promise.reject({ code: 401, message: "no" }),
				retry: false,
			})
			.catch(() => undefined);

		expect(onUnauthorized).toHaveBeenCalledTimes(1);
	});

	it("calls onUnauthorized when a mutation fails with a 401", async () => {
		const onUnauthorized = vi.fn();
		const { queryClient } = getContext({ onUnauthorized });

		await queryClient
			.getMutationCache()
			.build(queryClient, {
				mutationFn: () => Promise.reject({ code: 401, message: "no" }),
			})
			.execute(undefined)
			.catch(() => undefined);

		expect(onUnauthorized).toHaveBeenCalledTimes(1);
	});

	it("ignores errors that are not a 401", async () => {
		const onUnauthorized = vi.fn();
		const { queryClient } = getContext({ onUnauthorized });

		await queryClient
			.fetchQuery({
				queryKey: ["a"],
				queryFn: () => Promise.reject({ code: 500, message: "boom" }),
				retry: false,
			})
			.catch(() => undefined);
		await queryClient
			.fetchQuery({
				queryKey: ["b"],
				queryFn: () => Promise.reject(new Error("offline")),
				retry: false,
			})
			.catch(() => undefined);

		expect(onUnauthorized).not.toHaveBeenCalled();
	});

	it("calls onUnauthorized once for a burst of 401 answers, then again later", async () => {
		const onUnauthorized = vi.fn();
		const { queryClient } = getContext({ onUnauthorized });
		const fail = (key: string) =>
			queryClient
				.fetchQuery({
					queryKey: [key],
					queryFn: () => Promise.reject({ code: 401, message: "no" }),
					retry: false,
				})
				.catch(() => undefined);

		await Promise.all([fail("a"), fail("b"), fail("c")]);
		expect(onUnauthorized).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(1000);
		await fail("d");
		expect(onUnauthorized).toHaveBeenCalledTimes(2);
	});

	it("works without a handler", async () => {
		const { queryClient } = getContext();

		await expect(
			queryClient.fetchQuery({
				queryKey: ["a"],
				queryFn: () => Promise.reject({ code: 401, message: "no" }),
				retry: false,
			}),
		).rejects.toMatchObject({ code: 401 });
	});
});
