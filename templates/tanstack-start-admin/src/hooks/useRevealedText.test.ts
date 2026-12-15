import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRevealedText } from "./useRevealedText";

function mockReducedMotion(reduced: boolean) {
	window.matchMedia = ((media: string) => ({
		media,
		matches: reduced,
		addEventListener: () => undefined,
		removeEventListener: () => undefined,
	})) as unknown as typeof window.matchMedia;
}

describe("useRevealedText", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		mockReducedMotion(false);
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("shows everything at once without animation", () => {
		const { result } = renderHook(() =>
			useRevealedText("hello world", { animate: false }),
		);
		expect(result.current).toEqual({ text: "hello world", revealing: false });
	});

	it("shows everything at once with reduced motion", () => {
		mockReducedMotion(true);
		const { result } = renderHook(() =>
			useRevealedText("hello world", { animate: true }),
		);
		expect(result.current.text).toBe("hello world");
		expect(result.current.revealing).toBe(false);
	});

	it("reveals gradually, then completes", () => {
		const { result } = renderHook(() =>
			useRevealedText("hello world", { animate: true, charsPerSecond: 100 }),
		);
		expect(result.current.revealing).toBe(true);
		expect(result.current.text).toBe("");
		act(() => {
			vi.advanceTimersByTime(50);
		});
		expect(result.current.text.length).toBeGreaterThan(0);
		expect(result.current.text.length).toBeLessThan("hello world".length);
		act(() => {
			vi.advanceTimersByTime(1000);
		});
		expect(result.current).toEqual({ text: "hello world", revealing: false });
	});

	it("flushes when the signal changes", () => {
		const { result, rerender } = renderHook(
			({ signal }) =>
				useRevealedText("hello world", { animate: true, flushSignal: signal }),
			{ initialProps: { signal: 0 } },
		);
		expect(result.current.revealing).toBe(true);
		rerender({ signal: 1 });
		expect(result.current).toEqual({ text: "hello world", revealing: false });
	});

	it("starts over when the text shrinks", () => {
		const { result, rerender } = renderHook(
			({ text }) => useRevealedText(text, { animate: true }),
			{ initialProps: { text: "a long first message" } },
		);
		act(() => {
			vi.advanceTimersByTime(2000);
		});
		expect(result.current.text).toBe("a long first message");
		rerender({ text: "next" });
		expect(result.current.text).toBe("");
		expect(result.current.revealing).toBe(true);
	});
});
