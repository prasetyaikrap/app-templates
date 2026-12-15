// Publishes every generated package in .packages/ (just @pipkit/create-app). Pass --dry to preview.
import { execSync } from "node:child_process";
import { readdirSync } from "node:fs";

const dry = process.argv.includes("--dry") ? " --dry-run" : "";
for (const name of readdirSync(".packages")) {
  console.log(`publishing ${name}`);
  execSync(`npm publish --access public${dry}`, { cwd: `.packages/${name}`, stdio: "inherit" });
}
