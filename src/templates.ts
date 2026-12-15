import { BRANCH, REPO } from "./config.js";
import type { TemplateEntry } from "./types.js";

/**
 * Read the registry from GitHub so new templates don't need an npm republish.
 * @param ref Branch or tag to read `templates.json` from.
 * @returns The registry entries.
 * @throws Error when the registry cannot be loaded.
 */
export async function fetchTemplates(ref = BRANCH): Promise<TemplateEntry[]> {
  const url = `https://raw.githubusercontent.com/${REPO}/${ref}/templates.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load template list (${res.status})`);
  return (await res.json()) as TemplateEntry[];
}
