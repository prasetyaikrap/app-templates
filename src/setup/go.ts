import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { SetupContext } from "../types.js";

const SKIP_DIRS = new Set([".git", "vendor", "node_modules"]);
const MODULE_RE = /^module\s+(\S+)/m;
const ROOT_DOCS = ["README.md", "instruction.md"];

/**
 * Escapes a string for literal use inside a RegExp.
 * @param value Raw text.
 * @returns Text with regex metacharacters escaped.
 */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Lists every `.go` file under a directory, skipping `.git`, `vendor` and `node_modules`.
 * @param dir Directory to walk.
 * @returns Absolute paths of the Go files.
 */
async function listGoFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) files.push(...(await listGoFiles(full)));
    } else if (entry.name.endsWith(".go")) {
      files.push(full);
    }
  }
  return files;
}

/**
 * Rewrites a file in place, writing only when the content changed.
 * @param file Absolute path of the file.
 * @param transform Function that returns the new content.
 */
async function rewriteFile(file: string, transform: (content: string) => string): Promise<void> {
  const before = await readFile(file, "utf8");
  const after = transform(before);
  if (after !== before) await writeFile(file, after);
}

/**
 * Renames the Go module of a generated project to the project name.
 * Rewrites the `module` line, import paths in every `.go` file, and the module path mentioned in the root
 * `README.md` and `instruction.md`. The old path is read from `go.mod`.
 * @param ctx Setup context with the project directory and name.
 * @returns Next-step commands to print.
 */
export async function setupGo(ctx: SetupContext): Promise<string[]> {
  const goMod = path.join(ctx.dir, "go.mod");
  if (existsSync(goMod)) {
    const match = MODULE_RE.exec(await readFile(goMod, "utf8"));
    const oldPath = match?.[1];
    if (oldPath && oldPath !== ctx.name) {
      await rewriteFile(goMod, (c) => c.replace(MODULE_RE, `module ${ctx.name}`));

      for (const file of await listGoFiles(ctx.dir)) {
        await rewriteFile(file, (c) =>
          c.split(`"${oldPath}/`).join(`"${ctx.name}/`).split(`"${oldPath}"`).join(`"${ctx.name}"`),
        );
      }

      const wordRe = new RegExp(
        `(?<![A-Za-z0-9_.-])${escapeRegExp(oldPath)}(?![A-Za-z0-9_-])`,
        "g",
      );
      for (const doc of ROOT_DOCS) {
        const file = path.join(ctx.dir, doc);
        if (existsSync(file)) await rewriteFile(file, (c) => c.replace(wordRe, ctx.name));
      }
    }
  }

  const steps: string[] = [];
  if (existsSync(path.join(ctx.dir, ".env_example"))) steps.push("cp .env_example .env");
  steps.push("go mod tidy", "go run .");
  return steps;
}
