import type { Lang, SetupContext } from "../types.js";
import { setupGo } from "./go.js";
import { setupNode } from "./node.js";
import { setupPython } from "./python.js";

const handlers: Record<Lang, (ctx: SetupContext) => Promise<void>> = {
  node: setupNode,
  go: setupGo,
  python: setupPython,
};

export const runSetup = (lang: Lang, ctx: SetupContext) => handlers[lang](ctx);
