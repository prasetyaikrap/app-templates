// Publishes @pipkit/create-app from .packages/app. Pass --dry to preview.
// Refuses to run when .packages/ holds anything else (for example folders left over from an older build).
import { execSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";

const dry = process.argv.includes("--dry") ? " --dry-run" : "";
const found = existsSync(".packages") ? readdirSync(".packages") : [];
if (found.length !== 1 || found[0] !== "app") {
  console.error(`Expected only .packages/app, found: ${found.join(", ") || "nothing"}. Run bun run build:packages first.`);
  process.exit(1);
}
console.log("publishing @pipkit/create-app");
execSync(`npm publish --access public${dry}`, { cwd: ".packages/app", stdio: "inherit" });
