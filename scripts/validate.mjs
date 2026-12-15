// Fails if templates.json and templates/ folders disagree, names are invalid, _pm/ overrides are malformed,
// or docs/package-readme.md is broken.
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

const PM_NAMES = ["npm", "pnpm", "yarn"];
const PM_FILES = PM_NAMES.map((n) => `${n}.json`);
const PM_KEYS = ["scripts", "dependencies", "devDependencies", "pnpm"];

for (const t of registry) {
  const pmDir = `templates/${t.name}/_pm`;
  const hasPm = existsSync(pmDir);
  if (t.lang !== "node") {
    if (hasPm) errors.push(`"${t.name}": _pm/ is only for node templates`);
    continue;
  }

  let baseScripts = {};
  try {
    baseScripts = JSON.parse(readFileSync(`templates/${t.name}/package.json`, "utf8")).scripts ?? {};
  } catch {
    errors.push(`"${t.name}": node templates need a valid templates/${t.name}/package.json`);
    continue;
  }
  const bunScripts = Object.keys(baseScripts).filter((name) => /\bbunx?\b/.test(baseScripts[name]));
  if (!hasPm) {
    if (bunScripts.length) {
      errors.push(`"${t.name}": scripts call bun (${bunScripts.join(", ")}) so _pm/{${PM_NAMES.join(",")}}.json are required`);
    }
    continue;
  }

  const overrides = {};
  for (const file of readdirSync(pmDir)) {
    const where = `templates/${t.name}/_pm/${file}`;
    if (statSync(`${pmDir}/${file}`).isDirectory()) {
      if (!PM_NAMES.includes(file)) errors.push(`${where}: folder must be one of ${PM_NAMES.join(", ")}`);
      else if (readdirSync(`${pmDir}/${file}`).length === 0) errors.push(`${where}: folder is empty`);
      continue;
    }
    if (!PM_FILES.includes(file)) {
      errors.push(`${where}: file must be one of ${PM_FILES.join(", ")}`);
      continue;
    }
    let override;
    try {
      override = JSON.parse(readFileSync(`${pmDir}/${file}`, "utf8"));
    } catch {
      errors.push(`${where}: invalid JSON`);
      continue;
    }
    if (typeof override !== "object" || override === null || Array.isArray(override)) {
      errors.push(`${where}: must be a JSON object`);
      continue;
    }
    overrides[file] = override;
    for (const key of Object.keys(override)) {
      if (!PM_KEYS.includes(key)) errors.push(`${where}: key "${key}" not allowed (use ${PM_KEYS.join(", ")})`);
    }
    for (const script of Object.keys(override.scripts ?? {})) {
      if (!(script in baseScripts)) errors.push(`${where}: script "${script}" is not in package.json scripts`);
    }
  }

  if (!bunScripts.length) continue;
  for (const file of PM_FILES) {
    const where = `templates/${t.name}/_pm/${file}`;
    if (!existsSync(`${pmDir}/${file}`)) {
      errors.push(`${where}: missing, required because scripts call bun`);
      continue;
    }
    const overridden = overrides[file]?.scripts ?? {};
    for (const script of bunScripts) {
      if (!(script in overridden)) errors.push(`${where}: must override script "${script}" (it calls bun)`);
    }
  }
}

const README_SOURCE = "docs/package-readme.md";
if (!existsSync(README_SOURCE)) {
  errors.push(`${README_SOURCE}: missing (it is the README of the published package)`);
} else {
  const readme = readFileSync(README_SOURCE, "utf8");
  if (!readme.includes("{{templates}}")) errors.push(`${README_SOURCE}: must contain the {{templates}} placeholder`);
  for (const [, key] of readme.matchAll(/\{\{(\w+)\}\}/g)) {
    if (key !== "templates") errors.push(`${README_SOURCE}: unknown placeholder {{${key}}}`);
  }
}

if (errors.length) {
  console.error("Template validation failed:\n" + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}
console.log(`Templates OK (${names.length})`);
