// Usage: node scripts/import-template.mjs <source-dir> <name> --lang <node|go|python> --desc "<text>"
// Copies a boilerplate into templates/<name>, skipping junk, and registers it in templates.json.
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const flag = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
const [source, name] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const lang = flag("--lang");
const desc = flag("--desc");

if (!source || !name || !lang || !desc) {
  console.error('Usage: import-template.mjs <source-dir> <name> --lang <node|go|python> --desc "<text>"');
  process.exit(1);
}
if (!existsSync(source)) throw new Error(`Source not found: ${source}`);
const target = `templates/${name}`;
if (existsSync(target) && readdirSync(target).some((f) => f !== ".gitkeep"))
  throw new Error(`${target} is not empty; refusing to overwrite`);

const SKIP = new Set([
  "node_modules", ".git", ".tanstack", ".next", ".turbo", ".output", "dist", "coverage",
  ".DS_Store", ".env", ".idea",
]);
const skipped = [];
cpSync(source, target, {
  recursive: true,
  filter: (src) => {
    const base = path.basename(src);
    if (SKIP.has(base)) { skipped.push(path.relative(source, src)); return false; }
    return true;
  },
});

// Warnings for things worth a human look
const warn = [];
if (existsSync(path.join(source, ".env"))) warn.push(".env existed in source and was NOT copied; make sure .env_example covers it");
if (!existsSync(path.join(source, ".env_example")) && !existsSync(path.join(source, ".env.example")))
  warn.push("no .env_example / .env.example found");
if (existsSync(path.join(source, "infrastrucutres"))) warn.push('"infrastrucutres" (typo) folder copied; check for a duplicate of "infrastructures"');

const registry = JSON.parse(readFileSync("templates.json", "utf8"));
if (!registry.some((t) => t.name === name)) {
  registry.push({ name, lang, description: desc });
  writeFileSync("templates.json", "[\n" + registry.map((t) => "  " + JSON.stringify(t).replace(/^\{/, "{ ").replace(/\}$/, " }").replace(/,"/g, ", \"").replace(/":/g, "\": ")).join(",\n") + "\n]\n");
  console.log(`registered "${name}" in templates.json`);
}
console.log(`copied -> ${target}\nskipped: ${skipped.join(", ") || "(none)"}`);
for (const w of warn) console.warn(`WARN: ${w}`);
