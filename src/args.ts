import { parseArgs } from "node:util";
import { BRANCH } from "./config.js";
import type { PackageManager } from "./types.js";

export const PACKAGE_MANAGERS: PackageManager[] = ["npm", "pnpm", "yarn", "bun"];

export interface CliArgs {
  name?: string;
  template?: string;
  ref?: string;
  pm?: PackageManager;
  yes: boolean;
  overwrite: boolean;
  help: boolean;
  version: boolean;
}

/**
 * Runs `node:util` parseArgs with the CLI's option set.
 * @param argv Raw arguments, without the node and script paths.
 * @returns The parsed values and positionals.
 */
function readArgs(argv: string[]) {
  return parseArgs({
    args: argv,
    allowPositionals: true,
    strict: true,
    options: {
      template: { type: "string", short: "t" },
      ref: { type: "string" },
      pm: { type: "string" },
      yes: { type: "boolean", short: "y" },
      overwrite: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
}

/**
 * Parses and validates the command line.
 * @param argv Raw arguments, without the node and script paths (usually `process.argv.slice(2)`).
 * @returns The normalized arguments.
 * @throws Error on an unknown flag, more than one positional, or an invalid `--pm` value.
 */
export function parseCliArgs(argv: string[]): CliArgs {
  let parsed: ReturnType<typeof readArgs>;
  try {
    parsed = readArgs(argv);
  } catch (err) {
    throw new Error(`${(err as Error).message}. Run with --help for usage.`);
  }
  const { values, positionals } = parsed;

  if (positionals.length > 1) {
    throw new Error(
      `Expected at most one project name, got ${positionals.length}. Run with --help for usage.`,
    );
  }
  if (values.ref !== undefined && (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(values.ref) || values.ref.includes(".."))) {
    throw new Error(`Invalid --ref "${values.ref}". Use a branch or tag name such as master or v1.2.0.`);
  }
  if (values.pm !== undefined && !PACKAGE_MANAGERS.includes(values.pm as PackageManager)) {
    throw new Error(
      `Invalid --pm "${values.pm}". Use one of: ${PACKAGE_MANAGERS.join(", ")}.`,
    );
  }

  return {
    name: positionals[0],
    template: values.template,
    ref: values.ref,
    pm: values.pm as PackageManager | undefined,
    yes: values.yes ?? false,
    overwrite: values.overwrite ?? false,
    help: values.help ?? false,
    version: values.version ?? false,
  };
}

/**
 * Builds the `--help` text.
 * @param bin The command users type, e.g. `npm create @pipkit/app`.
 * @returns The help text.
 */
export function helpText(bin: string): string {
  const lines = [
    `Usage: ${bin} [project-name] [options]`,
    "",
    "Project name:",
    "  my-app      create ./my-app",
    "  .           use the current directory (the project name is the folder name)",
    "  (omitted)   ask for the project name",
    "",
    "Options:",
    "  -t, --template <name>   template to use, skips the picker",
    `      --ref <name>        branch or tag of the templates to download (default: ${BRANCH})`,
    "      --pm <name>         package manager: npm, pnpm, yarn or bun",
    "  -y, --yes               accept defaults, never prompt",
    "      --overwrite         empty a non-empty target directory (keeps .git)",
    "  -h, --help              show this help",
    "  -v, --version           show the version",
    "",
    'npm 7+ needs "--" before flags, e.g. `npm create @pipkit/app my-app -- --yes`.',
  ];
  return lines.join("\n");
}
