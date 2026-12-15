import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Lang } from "./types.js";

export interface ProjectTarget {
  name: string;
  dir: string;
  isCwd: boolean;
}

const NAME_RE = /^[a-z0-9][a-z0-9._-]*$/;

const GO_RESERVED = new Set([
  "archive", "bufio", "builtin", "bytes", "cmd", "compress", "container", "context", "crypto", "database",
  "debug", "embed", "encoding", "errors", "expvar", "flag", "fmt", "go", "hash", "html", "image", "index",
  "io", "iter", "log", "maps", "math", "mime", "net", "os", "path", "plugin", "reflect", "regexp", "runtime",
  "slices", "sort", "strconv", "strings", "structs", "sync", "syscall", "testing", "text", "time", "unicode",
  "unique", "unsafe", "weak",
]);

/**
 * Checks a project name typed by the user.
 * @param input The raw value. `.` is allowed and means the current directory.
 * @param lang The template language. Go projects also reject names that are Go standard library packages, because
 * the name becomes the module path and a path without a dot in its first element is reserved for the standard library.
 * @returns An error message, or undefined when the value is acceptable.
 */
export function validateName(input: string, lang?: Lang): string | undefined {
  const value = input.trim();
  if (!value) return "Project name is required";
  if (value === ".") return undefined;
  if (/[\\/]/.test(value) || value.includes("..")) {
    return "Use a plain name (no slashes), or . for the current directory";
  }
  if (!NAME_RE.test(value)) {
    return "Use lowercase letters, digits, '.', '_' or '-', starting with a letter or digit";
  }
  if (lang === "go" && GO_RESERVED.has(value)) {
    return `"${value}" is a Go standard library package name and cannot be a module path, pick another name`;
  }
  return undefined;
}

/**
 * Turns an arbitrary folder name into a valid project name.
 * @param raw Any string, e.g. `My Project`.
 * @returns Lowercase, invalid runs replaced by `-`, edge `-._` trimmed (`my-project`). May be empty.
 */
export function toValidName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[-._]+|[-._]+$/g, "");
}

/**
 * Resolves the user's name input to a target directory and project name.
 * @param input A validated name, or `.` for the current directory.
 * @param cwd The directory the command runs in.
 * @param fallback Name used when the current directory's name has no valid characters.
 * @returns The project name, absolute target directory, and whether it is the current directory.
 */
export function resolveTarget(input: string, cwd: string, fallback = "app"): ProjectTarget {
  const value = input.trim();
  if (value === ".") {
    return { name: toValidName(path.basename(cwd)) || fallback, dir: cwd, isCwd: true };
  }
  return { name: value, dir: path.resolve(cwd, value), isCwd: false };
}

/**
 * Counts what overwriting a directory would remove.
 * @param dir Absolute path.
 * @returns 0 when the path does not exist, 1 when it is a file, otherwise the number of entries except `.git`.
 */
export function countEntries(dir: string): number {
  if (!existsSync(dir)) return 0;
  if (!statSync(dir).isDirectory()) return 1;
  return readdirSync(dir).filter((entry) => entry !== ".git").length;
}

/**
 * Tells whether a directory can be scaffolded into without asking.
 * @param dir Absolute path.
 * @returns True when the path does not exist, or is a directory holding nothing but `.git`.
 */
export function isEmptyDir(dir: string): boolean {
  return countEntries(dir) === 0;
}

/**
 * Removes everything inside a directory except `.git`. A file at the path is removed instead.
 * @param dir Absolute path of the target directory.
 * @throws Error when the path is the filesystem root or the home directory.
 */
export function emptyDir(dir: string): void {
  const resolved = path.resolve(dir);
  if (resolved === path.parse(resolved).root || resolved === path.resolve(os.homedir())) {
    throw new Error(`Refusing to empty ${resolved}`);
  }
  if (!existsSync(resolved)) return;
  if (!statSync(resolved).isDirectory()) {
    rmSync(resolved, { force: true });
    return;
  }
  for (const entry of readdirSync(resolved)) {
    if (entry === ".git") continue;
    rmSync(path.join(resolved, entry), { recursive: true, force: true });
  }
}
