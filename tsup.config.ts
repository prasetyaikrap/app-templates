import { readFileSync } from "node:fs";
import { defineConfig } from "tsup";

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  splitting: false,
  clean: true,
  define: { __CLI_VERSION__: JSON.stringify(pkg.version) },
});
