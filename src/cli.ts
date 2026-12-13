import path from "node:path";
import * as p from "@clack/prompts";
import { downloadTemplate } from "giget";
import { BRANCH, CLI_NAME, REPO } from "./config.js";
import { runSetup } from "./setup/index.js";
import { fetchTemplates } from "./templates.js";

export interface RunOptions {
  /** Preset template (used by the per-template packages). Skips the picker. */
  template?: string;
}

export async function run(opts: RunOptions = {}) {
  p.intro(opts.template ? `${CLI_NAME}-${opts.template}` : CLI_NAME);

  const templates = await fetchTemplates();
  const args = process.argv.slice(2);
  const flagIdx = args.indexOf("--template");
  const flagTemplate = flagIdx >= 0 ? args[flagIdx + 1] : undefined;
  const nameArg = args.find((a, i) => !a.startsWith("--") && i !== flagIdx + 1);

  const name =
    nameArg ?? ((await p.text({ message: "Project name?", placeholder: "my-app" })) as string);
  const templateName =
    opts.template ??
    flagTemplate ??
    ((await p.select({
      message: "Pick a template",
      options: templates.map((t) => ({ value: t.name, label: t.name, hint: t.description })),
    })) as string);

  const template = templates.find((t) => t.name === templateName);
  if (!template) throw new Error(`Unknown template: ${templateName}`);

  const dir = path.resolve(process.cwd(), name);
  await downloadTemplate(`gh:${REPO}/templates/${template.name}#${BRANCH}`, { dir });
  await runSetup(template.lang, { dir, name });

  p.outro(`Done! cd ${name}`);
}
