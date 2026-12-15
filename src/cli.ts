import { cp, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as p from "@clack/prompts";
import { downloadTemplate } from "giget";
import { type CliArgs, helpText, PACKAGE_MANAGERS, parseCliArgs } from "./args.js";
import { BRANCH, CLI_NAME, REPO } from "./config.js";
import {
  countEntries,
  emptyDir,
  type ProjectTarget,
  resolveTarget,
  validateName,
} from "./project.js";
import { detectPm } from "./pm.js";
import { LANGS, runSetup } from "./setup/index.js";
import { fetchTemplates } from "./templates.js";
import type { PackageManager, TemplateEntry } from "./types.js";

/**
 * Prints a cancel message and ends the process with exit code 0.
 * @param message Text shown to the user.
 */
function cancelAndExit(message = "Operation cancelled"): never {
  p.cancel(message);
  process.exit(0);
}

/**
 * Unwraps a prompt result, exiting cleanly when the user cancelled (Ctrl+C).
 * @param value The value returned by a clack prompt.
 * @returns The value, never the cancel symbol.
 */
function unwrap<T>(value: T | symbol): Exclude<T, symbol> {
  if (p.isCancel(value)) cancelAndExit();
  return value as Exclude<T, symbol>;
}

/**
 * Reads the CLI version injected at build time.
 * @returns The version, or `dev` when running from source.
 */
function cliVersion(): string {
  return typeof __CLI_VERSION__ === "undefined" ? "dev" : __CLI_VERSION__;
}

/**
 * Chooses the template from `--template` or the picker, using the registry on GitHub.
 * @param args Parsed CLI arguments.
 * @returns The chosen template entry.
 * @throws Error on an unknown template name, or when `--yes` is used without `--template`.
 */
async function pickTemplate(args: CliArgs): Promise<TemplateEntry> {
  const templates = await fetchTemplates(args.ref);
  if (args.template) {
    const found = templates.find((t) => t.name === args.template);
    if (!found) {
      throw new Error(
        `Unknown template: ${args.template}. Available: ${templates.map((t) => t.name).join(", ")}`,
      );
    }
    return found;
  }
  if (args.yes) throw new Error("Pass --template <name> when using --yes.");
  return unwrap(
    await p.select({
      message: "Pick a template",
      options: templates
        .filter((t) => LANGS.includes(t.lang))
        .map((t) => ({ value: t, label: t.name, hint: t.description })),
    }),
  );
}

/**
 * Works out the project name and target directory from the argument or a prompt.
 * @param args Parsed CLI arguments.
 * @param template The chosen template, whose name is the default project name.
 * @returns The resolved target.
 * @throws Error when the name, or the name taken from the current directory, is invalid for the template.
 */
async function resolveProject(args: CliArgs, template: TemplateEntry): Promise<ProjectTarget> {
  let input = args.name;
  if (input === undefined) {
    input = args.yes
      ? template.name
      : unwrap(
          await p.text({
            message: "Project name?",
            placeholder: template.name,
            defaultValue: template.name,
            validate: (value) => validateName(value || template.name, template.lang),
          }),
        );
  }
  const target = resolveTarget(input || template.name, process.cwd(), template.name);
  const error = validateName(target.name, template.lang);
  if (error) {
    const hint = target.isCwd ? " (taken from the current directory, pass a project name instead)" : "";
    throw new Error(`Invalid project name "${target.name}"${hint}: ${error}`);
  }
  return target;
}

/**
 * Chooses the package manager for a template. Only Node templates ask; others use the detected one silently.
 * @param args Parsed CLI arguments.
 * @param template The chosen template.
 * @returns The package manager to use.
 */
async function resolvePm(args: CliArgs, template: TemplateEntry): Promise<PackageManager> {
  const detected = detectPm();
  if (template.lang !== "node") return detected;
  if (args.pm) return args.pm;
  if (args.yes) return detected;
  return unwrap(
    await p.select({
      message: "Which package manager?",
      options: PACKAGE_MANAGERS.map((pm) => ({ value: pm, label: pm })),
      initialValue: detected,
    }),
  );
}

/**
 * Checks whether the target directory can be written, asking before anything would be removed. Deletes nothing.
 * @param target The resolved target.
 * @param args Parsed CLI arguments.
 * @returns How many existing entries must be removed before the template is placed (0 when the directory is empty).
 * @throws Error when the directory is not empty and `--yes` is used without `--overwrite`.
 */
async function confirmOverwrite(target: ProjectTarget, args: CliArgs): Promise<number> {
  const count = countEntries(target.dir);
  if (count === 0) return 0;
  const where = target.isCwd ? "Current directory" : `Target directory "${target.name}"`;
  const detail = `${target.dir} has ${count} existing ${count === 1 ? "entry" : "entries"}`;
  if (!args.overwrite) {
    if (args.yes) {
      throw new Error(`${where} is not empty (${detail}). Pass --overwrite to replace its contents.`);
    }
    const choice = unwrap(
      await p.select({
        message: `${where} is not empty: ${detail}. How would you like to proceed?`,
        options: [
          { value: "cancel", label: "Cancel" },
          { value: "overwrite", label: "Overwrite (remove existing files, keep .git)" },
        ],
      }),
    );
    if (choice === "cancel") cancelAndExit();
  }
  return count;
}

/**
 * Downloads a template into a directory. When existing files must be replaced, the template is downloaded to a
 * temporary folder first and the target is emptied only after that succeeded, so a failed download loses nothing.
 * @param template The template to download.
 * @param dir Absolute path of the target directory.
 * @param replaceExisting Whether the target's current contents (except `.git`) are removed.
 * @param ref Branch or tag of the repository to download from.
 */
async function downloadInto(
  template: TemplateEntry,
  dir: string,
  replaceExisting: boolean,
  ref: string,
): Promise<void> {
  const source = `gh:${REPO}/templates/${template.name}#${ref}`;
  if (!replaceExisting) {
    await downloadTemplate(source, { dir, force: true });
    return;
  }
  const tmp = await mkdtemp(path.join(os.tmpdir(), "create-"));
  try {
    await downloadTemplate(source, { dir: tmp, force: true });
    emptyDir(dir);
    await cp(tmp, dir, { recursive: true });
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

/**
 * Runs the scaffolding flow: parse arguments, pick template and name, download, set up, print next steps.
 */
export async function run() {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help) {
    console.log(helpText("npm create @pipkit/app"));
    return;
  }
  if (args.version) {
    console.log(cliVersion());
    return;
  }

  p.intro(CLI_NAME);
  if (args.ref) p.log.info(`Using templates from "${args.ref}"`);

  const template = await pickTemplate(args);
  if (!LANGS.includes(template.lang)) {
    throw new Error(
      `Template "${template.name}" needs a newer ${CLI_NAME}. Update with: npm create @pipkit/app@latest`,
    );
  }
  const target = await resolveProject(args, template);
  const removing = await confirmOverwrite(target, args);
  const pm = await resolvePm(args, template);

  if (removing > 0) {
    p.log.warn(
      `Replacing ${removing} existing ${removing === 1 ? "entry" : "entries"} in ${target.dir} (keeping .git)`,
    );
  }
  const spinner = p.spinner();
  spinner.start("Downloading template");
  try {
    await downloadInto(template, target.dir, removing > 0, args.ref ?? BRANCH);
  } catch (err) {
    spinner.error("Download failed");
    throw err;
  }
  spinner.stop("Template downloaded");

  const steps = await runSetup(template.lang, { dir: target.dir, name: target.name, pm });
  const commands = target.isCwd ? steps : [`cd ${target.name}`, ...steps];
  if (commands.length) p.note(commands.join("\n"), "Next steps");

  p.outro("Done!");
}
