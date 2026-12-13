// Generates one publishable package per entry in templates.json:
//   @prasetyaikrap/create-<template>  ->  npm create @prasetyaikrap/<template>
// Run after `bun run build`. Output: .packages/<template>/
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const REPO = "prasetyaikrap/app-templates"; // keep in sync with src/config.ts

const root = JSON.parse(readFileSync("package.json", "utf8"));
const templates = JSON.parse(readFileSync("templates.json", "utf8"));
const out = ".packages";

rmSync(out, { recursive: true, force: true });

for (const t of templates) {
  const dir = `${out}/${t.name}`;
  mkdirSync(dir, { recursive: true });
  cpSync("dist/cli.js", `${dir}/cli.js`);
  writeFileSync(
    `${dir}/bin.js`,
    `#!/usr/bin/env node
import * as p from "@clack/prompts";
import { run } from "./cli.js";

run({ template: ${JSON.stringify(t.name)} }).catch((err) => {
  p.cancel(String(err?.message ?? err));
  process.exit(1);
});
`,
  );
  writeFileSync(
    `${dir}/package.json`,
    JSON.stringify(
      {
        name: `@prasetyaikrap/create-${t.name}`,
        version: root.version,
        description: `Scaffold: ${t.description}`,
        type: "module",
        bin: { [`create-${t.name}`]: "bin.js" },
        files: ["bin.js", "cli.js", "README.md"],
        engines: root.engines,
        dependencies: root.dependencies,
        publishConfig: { access: "public" },
      },
      null,
      2,
    ),
  );
  writeFileSync(
    `${dir}/README.md`,
    `# @prasetyaikrap/create-${t.name}

${t.description}

\`\`\`bash
npm create @prasetyaikrap/${t.name} my-app
\`\`\`

Scaffolds a new project from the \`${t.name}\` template in
[prasetyaikrap/app-templates](https://github.com/${REPO}). Other templates:
\`npm create @prasetyaikrap\` shows an interactive picker.
`,
  );
  console.log(`generated @prasetyaikrap/create-${t.name}`);
}
