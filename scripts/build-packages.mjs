// Generates the one publishable package into .packages/app/:
//   @pipkit/create-app  ->  npm create @pipkit/app   (interactive picker, also `--template <name>`)
// Templates are not packages: the CLI downloads them from GitHub. The README comes from docs/package-readme.md.
// Run after `bun run build`.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const LANG_LABELS = { node: "Node", go: "Go", python: "Python" };

const root = JSON.parse(readFileSync("package.json", "utf8"));
const templates = JSON.parse(readFileSync("templates.json", "utf8"));
const out = ".packages";
const dir = `${out}/app`;

/**
 * Builds the markdown table of every template.
 * @returns {string} The table.
 */
function templatesTable() {
  const rows = templates.map(
    (t) => `| \`${t.name}\` | ${LANG_LABELS[t.lang] ?? t.lang} | ${t.description} |`,
  );
  return ["| Template | Language | Description |", "|---|---|---|", ...rows].join("\n");
}

const readme = readFileSync("docs/package-readme.md", "utf8").replace(/\{\{(\w+)\}\}/g, (match, key) => {
  if (key !== "templates") throw new Error(`Unknown placeholder ${match} in docs/package-readme.md`);
  return templatesTable();
});

rmSync(out, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
copyFileSync("dist/index.js", `${dir}/index.js`);
copyFileSync("LICENSE", `${dir}/LICENSE`);
writeFileSync(`${dir}/README.md`, readme);
writeFileSync(
  `${dir}/package.json`,
  JSON.stringify(
    {
      name: "@pipkit/create-app",
      version: root.version,
      description: root.description,
      type: "module",
      bin: { "create-app": "index.js" },
      license: root.license,
      repository: root.repository,
      homepage: root.homepage,
      files: ["index.js", "README.md", "LICENSE"],
      engines: root.engines,
      dependencies: root.dependencies,
      publishConfig: { access: "public" },
    },
    null,
    2,
  ),
);
console.log("generated @pipkit/create-app");
