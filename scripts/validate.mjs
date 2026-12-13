// Fails if templates.json and templates/ folders disagree, or names are invalid.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";

const LANGS = ["node", "go", "python"];
const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const errors = [];

const registry = JSON.parse(readFileSync("templates.json", "utf8"));
const names = registry.map((t) => t.name);

for (const t of registry) {
  if (!NAME_RE.test(t.name)) errors.push(`"${t.name}": must be lowercase kebab-case`);
  if (!LANGS.includes(t.lang)) errors.push(`"${t.name}": lang must be one of ${LANGS.join(", ")}`);
  if (!t.description) errors.push(`"${t.name}": missing description`);
  if (!existsSync(`templates/${t.name}`)) errors.push(`"${t.name}": no folder templates/${t.name}`);
}
for (const n of names.filter((n, i) => names.indexOf(n) !== i)) errors.push(`"${n}": duplicate entry`);

for (const dir of readdirSync("templates")) {
  if (statSync(`templates/${dir}`).isDirectory() && !names.includes(dir))
    errors.push(`templates/${dir}: folder has no entry in templates.json`);
}

if (errors.length) {
  console.error("Template validation failed:\n" + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}
console.log(`Templates OK (${names.length})`);
