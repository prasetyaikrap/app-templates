// A line-by-line comparison of two texts, for reviewing a change before applying it. The rows come out in reading
// order: unchanged lines, lines only the new text has (added), lines only the old text has (removed), and lines that
// changed in place (modified: the old and the new line side by side)

export type DiffRow =
	| { type: "same"; text: string }
	| { type: "added"; text: string }
	| { type: "removed"; text: string }
	| { type: "modified"; before: string; after: string };

export type DiffSummary = {
	added: number;
	removed: number;
	modified: number;
};

type Op = { type: "same" | "added" | "removed"; text: string };

// Two texts this big (in lines, multiplied) skip the exact comparison and show the middle as replaced: the table
// of the exact one is rows x columns
const MAX_EXACT_CELLS = 4_000_000;

// Line endings and trailing spaces are not changes: text that went through another editor or system gets them
// rewritten, and they would show up as edits nobody made
function toLines(text: string) {
	return text
		.replace(/\r\n?/g, "\n")
		.split("\n")
		.map((line) => line.trimEnd());
}

// The lines the old and the new text have in common, in order (longest common subsequence), as a list of edits
function compareLines(before: string[], after: string[]): Op[] {
	let start = 0;
	while (
		start < before.length &&
		start < after.length &&
		before[start] === after[start]
	) {
		start++;
	}
	let endBefore = before.length;
	let endAfter = after.length;
	while (
		endBefore > start &&
		endAfter > start &&
		before[endBefore - 1] === after[endAfter - 1]
	) {
		endBefore--;
		endAfter--;
	}

	const head: Op[] = before
		.slice(0, start)
		.map((text) => ({ type: "same", text }));
	const tail: Op[] = before
		.slice(endBefore)
		.map((text) => ({ type: "same", text }));
	const oldMiddle = before.slice(start, endBefore);
	const newMiddle = after.slice(start, endAfter);

	return [...head, ...compareMiddle(oldMiddle, newMiddle), ...tail];
}

function compareMiddle(before: string[], after: string[]): Op[] {
	if (
		before.length === 0 ||
		after.length === 0 ||
		before.length * after.length > MAX_EXACT_CELLS
	) {
		return [
			...before.map((text): Op => ({ type: "removed", text })),
			...after.map((text): Op => ({ type: "added", text })),
		];
	}

	// lengths[i][j]: how many lines the old text from line i and the new text from line j have in common
	const lengths = Array.from({ length: before.length + 1 }, () =>
		new Array<number>(after.length + 1).fill(0),
	);
	for (let i = before.length - 1; i >= 0; i--) {
		for (let j = after.length - 1; j >= 0; j--) {
			lengths[i][j] =
				before[i] === after[j]
					? lengths[i + 1][j + 1] + 1
					: Math.max(lengths[i + 1][j], lengths[i][j + 1]);
		}
	}

	const ops: Op[] = [];
	let i = 0;
	let j = 0;
	while (i < before.length && j < after.length) {
		if (before[i] === after[j]) {
			ops.push({ type: "same", text: before[i] });
			i++;
			j++;
		} else if (lengths[i + 1][j] >= lengths[i][j + 1]) {
			ops.push({ type: "removed", text: before[i++] });
		} else {
			ops.push({ type: "added", text: after[j++] });
		}
	}
	while (i < before.length) ops.push({ type: "removed", text: before[i++] });
	while (j < after.length) ops.push({ type: "added", text: after[j++] });

	return ops;
}

// Turns each stretch of changes into rows: a removed line and an added line that replace each other become one
// modified row. Blank lines never pair up: a new blank line is an added line, not an edit of the line before it
function toRows(ops: Op[]): DiffRow[] {
	const rows: DiffRow[] = [];
	let index = 0;

	while (index < ops.length) {
		if (ops[index].type === "same") {
			rows.push({ type: "same", text: ops[index].text });
			index++;
			continue;
		}

		const removed: string[] = [];
		const added: string[] = [];
		while (index < ops.length && ops[index].type !== "same") {
			(ops[index].type === "removed" ? removed : added).push(ops[index].text);
			index++;
		}

		const removedText = removed.filter((line) => line.trim() !== "");
		const addedText = added.filter((line) => line.trim() !== "");
		const pairs = Math.min(removedText.length, addedText.length);

		// Lines are matched in order: the n-th replaced line with the n-th new one
		let removedSeen = 0;
		let addedSeen = 0;
		for (const line of removed) {
			if (line.trim() !== "" && removedSeen < pairs) {
				removedSeen++;
				continue;
			}
			rows.push({ type: "removed", text: line });
		}
		for (let pair = 0; pair < pairs; pair++) {
			rows.push({
				type: "modified",
				before: removedText[pair],
				after: addedText[pair],
			});
		}
		for (const line of added) {
			if (line.trim() !== "" && addedSeen < pairs) {
				addedSeen++;
				continue;
			}
			rows.push({ type: "added", text: line });
		}
	}

	return rows;
}

// The rows of the change from the old text to the new one
export function diffText(before: string, after: string): DiffRow[] {
	return toRows(compareLines(toLines(before), toLines(after)));
}

export function summarizeDiff(rows: DiffRow[]): DiffSummary {
	const summary: DiffSummary = { added: 0, removed: 0, modified: 0 };
	for (const row of rows) {
		if (row.type !== "same") summary[row.type]++;
	}
	return summary;
}

export function hasChanges(rows: DiffRow[]) {
	return rows.some((row) => row.type !== "same");
}
