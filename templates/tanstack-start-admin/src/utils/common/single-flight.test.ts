import { describe, expect, it, vi } from "vitest";
import { newSingleFlight } from "./single-flight";

describe("newSingleFlight", () => {
	it("shares one run between concurrent calls with the same key", async () => {
		const flight = newSingleFlight<string>();
		const fn = vi.fn(async () => "done");

		const results = await Promise.all([
			flight.run("a", fn),
			flight.run("a", fn),
			flight.run("a", fn),
		]);

		expect(fn).toHaveBeenCalledTimes(1);
		expect(results).toEqual(["done", "done", "done"]);
	});

	it("runs different keys separately", async () => {
		const flight = newSingleFlight<string>();
		const fn = vi.fn(async () => "done");

		await Promise.all([flight.run("a", fn), flight.run("b", fn)]);

		expect(fn).toHaveBeenCalledTimes(2);
	});

	it("starts a new run once the previous one settled, also after a failure", async () => {
		const flight = newSingleFlight<string>();
		const fn = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(new Error("boom"))
			.mockResolvedValueOnce("ok");

		await expect(flight.run("a", fn)).rejects.toThrow("boom");
		await expect(flight.run("a", fn)).resolves.toBe("ok");
		expect(fn).toHaveBeenCalledTimes(2);
	});
});
