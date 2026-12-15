# AI Agent Instructions

Rules for AI coding agents working in this repository. Read this before changing anything. `README.md` is the
onboarding guide for contributors (layout, commands, publishing steps); `docs/package-readme.md` is the user-facing
README published on npm.

## What this repo is

One repo that holds both a scaffolding CLI and the templates it generates:

- **CLI** (TypeScript, built with tsup) published to npm as **one package**, `@pipkit/create-app`
  (`npm create @pipkit/app`, an interactive picker; `--template <name>` skips the menu). There are no per-template
  packages: adding a template never adds an npm package.
- **Templates** live in `templates/<name>/` and are **not** published to npm. The CLI downloads the chosen folder from
  GitHub (`gh:prasetyaikrap/app-templates/templates/<name>`, branch `master`) at run time using `giget`.
- Runtime and package manager: **Bun**. The published CLI targets **Node >= 20**.

## Commands

| Command | When |
|---|---|
| `bun install` | After changing dependencies (use `bun add`, never npm/yarn/pnpm) |
| `bun run typecheck` | Type-check the CLI |
| `bun run validate` | Check `templates.json`, `templates/` folders, `_pm/` files and `docs/package-readme.md` |
| `bun run build` | Build `dist/index.js` |
| `bun run build:packages` | validate + build + generate `.packages/app/`, the one published package |
| `bun run import <src> <name> --lang <node\|go\|python> --desc "..."` | Copy a boilerplate into `templates/<name>` |
| `bun run publish:packages` | Publish `@pipkit/create-app` (maintainers only) |

Before finishing a task: `bun run typecheck` and `bun run validate`.

## Project structure

```
src/
  index.ts         entry of the generic picker (@pipkit/create-app)
  cli.ts           run(): flow of args, prompts, download, setup, next steps
  args.ts          flag parsing (node:util parseArgs) and help text
  project.ts       project name rules, target directory, empty-directory checks
  pm.ts            package manager detection, _pm override merge, install/run command strings
  config.ts        REPO, BRANCH, CLI_NAME. The only place to change the source repo/branch
  templates.ts     fetches templates.json from GitHub at runtime
  types.ts         Lang, PackageManager, TemplateEntry, SetupContext, SetupHandler
  env.d.ts         declares __CLI_VERSION__ (injected by tsup at build time)
  setup/           per-language post-processing after download; each handler returns the next-step commands
    index.ts       maps lang -> handler
    node.ts go.ts python.ts
tsup.config.ts     build config (entry src/index.ts, injects the version)
scripts/
  validate.mjs            registry/folder consistency checks
  import-template.mjs     copy a boilerplate in, skipping junk, and register it
  build-packages.mjs      generate the published package (.packages/app); its README comes from docs/package-readme.md
  publish-packages.mjs    publish the generated packages (--dry to preview)
templates/<name>/  template source files
templates/<name>/_pm/  Node templates only: package manager overrides (npm.json, pnpm.json, yarn.json, <pm>/ files)
templates.json     registry: [{ name, lang, description }]
docs/package-readme.md  the README published on npm (template with placeholders, filled in by build-packages.mjs)
.packages/         generated output (gitignored, never edit by hand)
dist/              build output (gitignored)
```

## Golden rules

1. **The template folder name and the `templates.json` `name` must be identical.** That name is what users pass to
   `--template`. Run `bun run validate` after touching either.
2. **Names stay stable once released.** Lowercase kebab-case, `<language-or-framework>-<style>`. Never use
   dist-tag-like names (`latest`, `next`). Users and scripts pass the name to `--template`, so renaming breaks them: ask
   before renaming.
3. **Never hand-edit `.packages/` or `dist/`.** They are generated. Change `scripts/build-packages.mjs` or `src/` instead.
4. **Never commit secrets.** No `.env` in any template, only `.env_example`/`.env.example`. If a source boilerplate
   contains a real-looking secret, stop and tell the user.
5. **Templates contain no dependencies or build output**: no `node_modules`, `dist`, `.next`, `.tanstack`, editor folders.
   Use `bun run import` to copy templates in, not manual copying.
6. **Per-project values are replaced by setup handlers** (`src/setup/`), such as the package name or Go module path.
   Don't leave files in a template that users must edit by hand after generating.
7. **Templates are independent.** Don't make one template import from another, and keep conventions (`.env_example`
   pattern, Dockerfile style) consistent across languages.
8. **A template's own `instruction.md`/`README.md` belong to that template** and are copied into generated projects.
   This file and the root `README.md` (contributor onboarding) are for this repo only. `docs/package-readme.md` is the
   README of every published package: keep it for users (commands, options), and edit it there, never in `.packages/`.
   Don't mix the three.
9. **`_pm/` overrides follow the base `package.json`.** A Node template's `package.json` is the bun version; `_pm/`
   holds only what differs for npm, pnpm and yarn. When you add, rename or change a script in a template's
   `package.json`, update its `_pm/*.json` files too (`bun run validate` fails if a script that calls bun is not
   overridden in all three files, if a file is missing, or if an override script is missing from the base). Test a change with a real install under each package manager, since npm fails on peer dependency
   conflicts that bun ignores.
10. **Ask instead of guessing** when a requirement is unclear, especially names, since they are hard to change later.

## Two kinds of change

| You change | Effect | Needed |
|---|---|---|
| Files in `templates/` | Live for users as soon as it is pushed to `master` | Nothing to publish |
| `src/`, `scripts/` or `docs/package-readme.md` | Users need a new npm version | Bump `version` in `package.json`, then publish |
| A new template | Live as soon as it is pushed (picker and `--template`) | Nothing to publish, unless the CLI changed too |

npm rejects an already-published version, so always bump `version` before a publish. Publishing is a maintainer action:
never run `npm publish`, `bun run publish:packages`, or `git push` unless the user asks. The root `package.json` is
`private` and has a `prepublishOnly` guard: the package is only published from `.packages/app` through
`bun run publish:packages`, never with `npm publish` at the repo root. An npm README only changes with a new version.

## Recipes

**Add a template**
1. Pick the name (see rule 2).
2. `bun run import <source-dir> <name> --lang <node|go|python> --desc "..."`. Read its warnings (missing `.env_example`,
   the `infrastrucutres` typo folder, skipped `.env`).
3. `bun run validate`.
4. Make sure a setup handler exists for the language; if it is new, add `src/setup/<lang>.ts` and register it in
   `src/setup/index.ts` and in the `Lang` type in `src/types.ts` and `LANGS` in `scripts/validate.mjs`.
5. If it is a Node template whose scripts call bun, add `_pm/{npm,pnpm,yarn}.json` (see rule 9). pnpm also needs
   `_pm/pnpm/pnpm-workspace.yaml` when a dependency has a build script (esbuild).
6. Push to `master`. Nothing is published for a template; bump `version` only if the CLI changed.

**Add a language setup step**: implement it in `src/setup/<lang>.ts` as a `SetupHandler`: it takes `SetupContext`
(`dir`, `name`, `pm`) and returns the next-step commands to print (never run them). Toolchain
steps (`go mod tidy`, `uv sync`, `bun install`) must be optional: if the tool is missing, warn and continue rather than fail.

**Change the source repo or branch**: edit `src/config.ts` only.

## Current state

- Setup handlers: `node` (applies the `_pm` override, sets the `package.json` name) and `go` (renames the module path
  in `go.mod`, every `.go` import, and the root `README.md`/`instruction.md`) are implemented. `python` is a stub
  because there is no Python template yet.
- The CLI reads templates from GitHub only; there is no local-source mode yet, so a template can only be tried
  end to end after it is pushed. To test the setup code on local files, run a handler directly with `tsx`.
- The CLI never installs dependencies and never runs `git init`; it prints the commands instead.
