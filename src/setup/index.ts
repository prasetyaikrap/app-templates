import type { Lang, SetupContext, SetupHandler } from "../types.js";
import { setupGo } from "./go.js";
import { setupNode } from "./node.js";
import { setupPython } from "./python.js";

const handlers: Record<Lang, SetupHandler> = {
  node: setupNode,
  go: setupGo,
  python: setupPython,
};

/** Languages this version of the CLI can set up. Registry entries with another `lang` need a newer CLI. */
export const LANGS = Object.keys(handlers) as Lang[];

export const runSetup = (lang: Lang, ctx: SetupContext) => handlers[lang](ctx);
