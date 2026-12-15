import { describe, expect, it } from "vitest";
import { isTyping } from "./keyboard";

describe("isTyping", () => {
	it("is true inside fields and keyboard controls", () => {
		const input = document.createElement("input");
		const dialog = document.createElement("div");
		dialog.setAttribute("role", "dialog");
		const inner = document.createElement("button");
		dialog.appendChild(inner);
		expect(isTyping(input)).toBe(true);
		expect(isTyping(inner)).toBe(true);
	});

	it("is false elsewhere and without a target", () => {
		expect(isTyping(document.createElement("div"))).toBe(false);
		expect(isTyping(null)).toBe(false);
		expect(isTyping(window)).toBe(false);
	});
});
