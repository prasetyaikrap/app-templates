import { BRANCH, REPO } from "./config.js";
import type { TemplateEntry } from "./types.js";

// Read the registry from GitHub so new templates don't need an npm republish.
export async function fetchTemplates(): Promise<TemplateEntry[]> {
  const url = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/templates.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load template list (${res.status})`);
  return (await res.json()) as TemplateEntry[];
}
