import { existsSync } from "node:fs";
import path from "node:path";
import { applyPmOverride, pmCommands, setPackageName } from "../pm.js";
import type { SetupContext } from "../types.js";

/**
 * Adapts a generated Node project: applies the package manager override, then sets the `name` field of
 * package.json to the project name.
 * @param ctx Setup context with the project directory, name and package manager.
 * @returns Next-step commands to print, using the chosen package manager.
 */
export async function setupNode(ctx: SetupContext): Promise<string[]> {
  await applyPmOverride(ctx.dir, ctx.pm);
  await setPackageName(ctx.dir, ctx.name);

  const commands = pmCommands(ctx.pm);
  const steps: string[] = [];
  if (existsSync(path.join(ctx.dir, ".env_example"))) steps.push("cp .env_example .env");
  steps.push(commands.install, commands.run("dev"));
  return steps;
}
