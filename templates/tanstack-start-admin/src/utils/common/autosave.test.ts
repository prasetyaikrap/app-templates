import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AutosaveError, type AutosaveState, createAutosave } from "./autosave";

// A save the test resolves or rejects by hand
function deferredSaves() {
	const calls: {
		document: string;
		version: number;
		resolve: (version: number) => void;
		reject: (error: unknown) => void;
	}[] = [];
	const save = (document: string, version: number) =>
		new Promise<number>((resolve, reject) => {
			calls.push({ document, version, resolve, reject });
		});
	return { calls, save };
}

function setup(version = 1) {
	const { calls, save } = deferredSaves();
	const states: AutosaveState[] = [];
	const saver = createAutosave<string>({
		version,
		save,
		onState: (state) => states.push(state),
		delayMs: 1000,
		retryMs: 5000,
	});
	const last = () => states.at(-1)?.status;
	return { calls, saver, states, last };
}

// lets the promise callbacks run
const settle = () => vi.advanceTimersByTimeAsync(0);

describe("autosave", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("saves the latest document once, a moment after the last change", async () => {
		const { calls, saver, last } = setup();
		saver.change("a");
		await vi.advanceTimersByTimeAsync(500);
		saver.change("b");
		expect(last()).toBe("pending");
		await vi.advanceTimersByTimeAsync(999);
		expect(calls).toHaveLength(0);
		await vi.advanceTimersByTimeAsync(1);
		expect(calls).toEqual([
			expect.objectContaining({ document: "b", version: 1 }),
		]);
		expect(last()).toBe("saving");

		calls[0].resolve(2);
		await settle();
		expect(last()).toBe("saved");
		expect(saver.hasUnsavedChanges()).toBe(false);
	});

	it("sends changes made during a save right after it, from the new version", async () => {
		const { calls, saver, last } = setup();
		saver.change("a");
		await vi.advanceTimersByTimeAsync(1000);
		saver.change("b");
		saver.change("c");
		await vi.advanceTimersByTimeAsync(1000); // the timer fires while "a" is on its way: nothing is sent
		expect(calls).toHaveLength(1);
		expect(saver.hasUnsavedChanges()).toBe(true);

		calls[0].resolve(2);
		await settle();
		expect(calls).toHaveLength(2);
		expect(calls[1]).toMatchObject({ document: "c", version: 2 });

		calls[1].resolve(3);
		await settle();
		expect(last()).toBe("saved");
	});

	it("stops after a conflict", async () => {
		const { calls, saver, last } = setup();
		saver.change("a");
		await vi.advanceTimersByTimeAsync(1000);
		calls[0].reject(new AutosaveError("conflict", "changed elsewhere"));
		await settle();
		expect(last()).toBe("conflict");

		saver.change("b");
		await vi.advanceTimersByTimeAsync(10_000);
		expect(calls).toHaveLength(1);
		expect(saver.hasUnsavedChanges()).toBe(false);
	});

	it("drops a rejected document, and tries the next change", async () => {
		const { calls, saver, states } = setup();
		saver.change("rejected document");
		await vi.advanceTimersByTimeAsync(1000);
		const detail = [{ id: "p1" }];
		calls[0].reject(new AutosaveError("rejected", "refused", detail));
		await settle();
		expect(states.at(-1)).toEqual({ status: "rejected", detail });

		// the edits aren't saved: leaving warns
		expect(saver.hasUnsavedChanges()).toBe(true);

		saver.change("fixed document");
		await vi.advanceTimersByTimeAsync(1000);
		expect(calls[1]).toMatchObject({ document: "fixed document", version: 1 });
		calls[1].resolve(2);
		await settle();
		expect(saver.hasUnsavedChanges()).toBe(false);
	});

	it("retries a failed save, with the newest document", async () => {
		const { calls, saver, last } = setup();
		saver.change("a");
		await vi.advanceTimersByTimeAsync(1000);
		calls[0].reject(new Error("offline"));
		await settle();
		expect(last()).toBe("error");
		expect(saver.hasUnsavedChanges()).toBe(true);

		await vi.advanceTimersByTimeAsync(5000);
		expect(calls[1]).toMatchObject({ document: "a", version: 1 });

		// a change during the retry wait replaces what is sent
		calls[1].reject(new Error("offline"));
		await settle();
		saver.change("b");
		await vi.advanceTimersByTimeAsync(1000);
		expect(calls[2]).toMatchObject({ document: "b" });
	});

	it("sends what is waiting when disposed", async () => {
		const { calls, saver, states } = setup();
		saver.change("a");
		saver.dispose();
		expect(calls).toEqual([expect.objectContaining({ document: "a" })]);
		const count = states.length;
		calls[0].resolve(2);
		await settle();
		expect(states).toHaveLength(count); // no state after dispose
	});
});
