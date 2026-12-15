import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type Tree = { [key: string]: string | Tree };

function readLocale(lang: string): Tree {
	return JSON.parse(
		readFileSync(
			join(process.cwd(), `public/locales/${lang}/common.json`),
			"utf8",
		),
	);
}

function flatten(tree: Tree, prefix = ""): string[] {
	return Object.entries(tree).flatMap(([key, value]) =>
		typeof value === "string"
			? [`${prefix}${key}`]
			: flatten(value, `${prefix}${key}.`),
	);
}

function sourceFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return sourceFiles(path);
		return /\.(ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name)
			? [path]
			: [];
	});
}

describe("locales", () => {
	const en = new Set(flatten(readLocale("en")));
	const id = new Set(flatten(readLocale("id")));

	it("has the same keys in every language", () => {
		expect([...en].filter((key) => !id.has(key))).toEqual([]);
		expect([...id].filter((key) => !en.has(key))).toEqual([]);
	});

	it("has every auth key the code asks for", () => {
		const used = new Set<string>();
		for (const file of sourceFiles(join(process.cwd(), "src"))) {
			const code = readFileSync(file, "utf8");
			for (const match of code.matchAll(/translate\("(auth\.[A-Za-z.]+)"\)/g)) {
				used.add(match[1]);
			}
		}

		expect(used.size).toBeGreaterThan(20);
		expect([...used].filter((key) => !en.has(key))).toEqual([]);
	});
});
