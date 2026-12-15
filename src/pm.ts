import { existsSync } from "node:fs";
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { PACKAGE_MANAGERS } from "./args.js";
import type { PackageManager } from "./types.js";

type JsonObject = Record<string, unknown>;

const SORTED_KEYS = new Set(["dependencies", "devDependencies"]);

/**
 * Tells whether a value is a plain JSON object.
 * @param value Any parsed JSON value.
 * @returns True for objects that are neither null nor arrays.
 */
function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads the package manager from the `npm_config_user_agent` that npm, pnpm, yarn and bun set.
 * @param userAgent The user agent string, e.g. `pnpm/9.1.0 npm/? node/v22.0.0 linux x64`.
 * @returns The package manager that started the CLI, or `npm` when it cannot be told.
 */
export function detectPm(userAgent = process.env.npm_config_user_agent): PackageManager {
  const name = userAgent?.split(" ")[0]?.split("/")[0];
  return PACKAGE_MANAGERS.find((pm) => pm === name) ?? "npm";
}

/**
 * Finds the indentation a JSON file uses.
 * @param raw File content.
 * @returns The whitespace before the first indented key, or two spaces when there is none.
 */
function detectIndent(raw: string): string {
  return /^([ \t]+)"/m.exec(raw)?.[1] ?? "  ";
}

/**
 * Sets the top-level `name` of a project's package.json by editing that one line, so the rest of the file keeps
 * its exact formatting (inline arrays, spacing). Falls back to re-serialising when no such line is found.
 * @param dir Project directory.
 * @param name The new package name.
 */
export async function setPackageName(dir: string, name: string): Promise<void> {
  const file = path.join(dir, "package.json");
  if (!existsSync(file)) return;
  const raw = await readFile(file, "utf8");
  const line = new RegExp(`^(${detectIndent(raw)}"name"\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"`, "m");
  if (line.test(raw)) {
    await writeFile(file, raw.replace(line, (_, head: string) => `${head}${JSON.stringify(name)}`));
    return;
  }
  await editPackageJson(dir, (pkg) => {
    pkg.name = name;
  });
}

/**
 * Edits a project's package.json in place, keeping its indentation and trailing newline.
 * The file is re-serialised, so formatting such as inline arrays is not preserved.
 * @param dir Project directory.
 * @param mutate Function that changes the parsed package.json object.
 */
export async function editPackageJson(dir: string, mutate: (pkg: JsonObject) => void): Promise<void> {
  const file = path.join(dir, "package.json");
  if (!existsSync(file)) return;
  const raw = await readFile(file, "utf8");
  const indent = detectIndent(raw);
  const pkg = JSON.parse(raw) as JsonObject;
  mutate(pkg);
  await writeFile(file, `${JSON.stringify(pkg, null, indent)}${raw.endsWith("\n") ? "\n" : ""}`);
}

/**
 * Merges an override into a package.json object. Object values (scripts, dependencies, ...) are merged key by key
 * with the override winning, anything else is replaced. Dependency maps are kept sorted.
 * @param pkg The package.json object, changed in place.
 * @param override The `_pm/<pm>.json` contents.
 */
function mergeOverride(pkg: JsonObject, override: JsonObject): void {
  for (const [key, value] of Object.entries(override)) {
    const base = pkg[key];
    if (!isObject(value) || !isObject(base)) {
      pkg[key] = value;
      continue;
    }
    const merged = { ...base, ...value };
    pkg[key] = SORTED_KEYS.has(key)
      ? Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)))
      : merged;
  }
}

/**
 * Adapts a generated Node project to the chosen package manager.
 * The base package.json is the bun version, so for other managers `_pm/<pm>.json` is merged into it, the files in
 * `_pm/<pm>/` are copied into the project root (overwriting), and `bun.lock` is deleted.
 * The `_pm/` folder is always removed.
 * @param dir Project directory.
 * @param pm The chosen package manager.
 */
export async function applyPmOverride(dir: string, pm: PackageManager): Promise<void> {
  const overrideFile = path.join(dir, "_pm", `${pm}.json`);
  const extraFiles = path.join(dir, "_pm", pm);
  if (pm !== "bun") {
    if (existsSync(overrideFile)) {
      const override = JSON.parse(await readFile(overrideFile, "utf8")) as JsonObject;
      await editPackageJson(dir, (pkg) => mergeOverride(pkg, override));
    }
    if (existsSync(extraFiles)) await cp(extraFiles, dir, { recursive: true, force: true });
    await rm(path.join(dir, "bun.lock"), { force: true });
  }
  await rm(path.join(dir, "_pm"), { recursive: true, force: true });
}

/**
 * Builds the commands to print for a package manager.
 * @param pm The package manager.
 * @returns The install command and a function that builds the command to run a package.json script.
 */
export function pmCommands(pm: PackageManager): { install: string; run: (script: string) => string } {
  switch (pm) {
    case "pnpm":
      return { install: "pnpm install", run: (s) => `pnpm ${s}` };
    case "yarn":
      return { install: "yarn", run: (s) => `yarn ${s}` };
    case "bun":
      return { install: "bun install", run: (s) => `bun run ${s}` };
    default:
      return { install: "npm install", run: (s) => `npm run ${s}` };
  }
}
