import { afterEach, describe, expect, it, vi } from "vitest";
import {
	copyText,
	formatFileSize,
	formatRelativeTime,
	isImageMimeType,
	isPreviewableMimeType,
} from "./general";

describe("formatFileSize", () => {
	it("formats bytes, KB and MB", () => {
		expect(formatFileSize(512)).toBe("512 B");
		expect(formatFileSize(1536)).toBe("1.5 KB");
		expect(formatFileSize(2.3 * 1024 * 1024)).toBe("2.3 MB");
	});
});

describe("formatRelativeTime", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it("reads recent times relatively", () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-01-10T12:00:00Z"));
		expect(formatRelativeTime(new Date("2026-01-10T11:59:40Z"))).toBe(
			"just now",
		);
		expect(formatRelativeTime("2026-01-10T11:55:00Z")).toBe("5 min ago");
		expect(formatRelativeTime("2026-01-10T09:00:00Z")).toBe("3 h ago");
		expect(formatRelativeTime("2026-01-08T12:00:00Z")).toBe("2 d ago");
	});

	it("falls back to a date for old times and empty for invalid ones", () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-01-30T12:00:00Z"));
		expect(formatRelativeTime("2026-01-01T10:00:00Z")).not.toMatch(/ago/);
		expect(formatRelativeTime("nope")).toBe("");
	});
});

describe("mime types", () => {
	it("tells images and previewable files", () => {
		expect(isImageMimeType("image/png")).toBe(true);
		expect(isImageMimeType(undefined)).toBe(false);
		expect(isPreviewableMimeType("application/pdf")).toBe(true);
		expect(isPreviewableMimeType("image/jpeg")).toBe(true);
		expect(isPreviewableMimeType("application/zip")).toBe(false);
	});
});

describe("copyText", () => {
	afterEach(() => {
		vi.restoreAllMocks();
		Object.defineProperty(navigator, "clipboard", {
			value: undefined,
			configurable: true,
		});
	});

	it("uses the clipboard API when there is one", async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, "clipboard", {
			value: { writeText },
			configurable: true,
		});
		expect(await copyText("hi")).toBe(true);
		expect(writeText).toHaveBeenCalledWith("hi");
	});

	it("falls back to execCommand without the clipboard API", async () => {
		const exec = vi.fn().mockReturnValue(true);
		document.execCommand = exec;
		expect(await copyText("hi")).toBe(true);
		expect(exec).toHaveBeenCalledWith("copy");
		expect(document.querySelector("textarea")).toBeNull();
	});

	it("returns false instead of throwing when the browser refuses", async () => {
		Object.defineProperty(navigator, "clipboard", {
			value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
			configurable: true,
		});
		document.execCommand = vi.fn().mockImplementation(() => {
			throw new Error("no");
		});
		expect(await copyText("hi")).toBe(false);
	});
});
