import { describe, expect, it } from "vitest";
import { diffText, hasChanges, summarizeDiff } from "./text-diff";

describe("diffText", () => {
	it("finds no change in identical texts", () => {
		const rows = diffText("a\nb\nc", "a\nb\nc");
		expect(hasChanges(rows)).toBe(false);
		expect(rows).toHaveLength(3);
	});

	it("ignores line endings and trailing spaces", () => {
		expect(hasChanges(diffText("a  \r\nb\r\n", "a\nb\n"))).toBe(false);
	});

	it("reports an added line", () => {
		const rows = diffText("a\nc", "a\nb\nc");
		expect(rows).toEqual([
			{ type: "same", text: "a" },
			{ type: "added", text: "b" },
			{ type: "same", text: "c" },
		]);
	});

	it("reports a removed line", () => {
		const rows = diffText("a\nb\nc", "a\nc");
		expect(rows).toEqual([
			{ type: "same", text: "a" },
			{ type: "removed", text: "b" },
			{ type: "same", text: "c" },
		]);
	});

	it("reports a line changed in place as modified, with both versions", () => {
		const rows = diffText("a\nold\nc", "a\nnew\nc");
		expect(rows).toEqual([
			{ type: "same", text: "a" },
			{ type: "modified", before: "old", after: "new" },
			{ type: "same", text: "c" },
		]);
	});

	it("doesn't pair a blank line with a text line", () => {
		const rows = diffText("a", "a\n\nb");
		expect(summarizeDiff(rows)).toEqual({ added: 2, removed: 0, modified: 0 });
	});

	it("counts every kind of change", () => {
		const rows = diffText(
			"keep\nchange me\nmid\ndrop me\nend",
			"keep\nchanged\nmid\nend\nnew tail",
		);
		expect(summarizeDiff(rows)).toEqual({ added: 1, removed: 1, modified: 1 });
	});

	it("pairs the replaced lines of one stretch in order", () => {
		const rows = diffText("old one\nold two", "new one\nnew two\nnew three");
		expect(rows).toEqual([
			{ type: "modified", before: "old one", after: "new one" },
			{ type: "modified", before: "old two", after: "new two" },
			{ type: "added", text: "new three" },
		]);
	});

	it("treats everything as new when the old text is empty", () => {
		const rows = diffText("", "first\nsecond");
		expect(rows.filter((row) => row.type === "added")).toHaveLength(2);
		expect(hasChanges(rows)).toBe(true);
	});
});
