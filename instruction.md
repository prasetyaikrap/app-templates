# AI Agent Instructions

Rules for AI coding agents working in this repository. Read this before changing anything; `README.md` has the user-facing
usage and publishing steps.

## What this repo is

One repo that holds both a scaffolding CLI and the templates it generates:

- **CLI** (TypeScript, built with tsup) published to npm as `@prasetyaikrap/create` (interactive picker) plus one
  generated package per template, `@prasetyaikrap/create-<name>`, so users can run `npm create @prasetyaikrap/<name>`.
- **Templates** live in `templates/<name>/` and are **not** published to npm. The CLI downloads the chosen folder from
  GitHub (`gh:prasetyaikrap/app-templates/templates/<name>`, branch `main`) at run time using `giget`.
- Runtime and package manager: **Bun**. The published CLI targets **Node >= 18**.

## Commands

| Command | When |
|---|---|
| `bun install` | After changing dependencies (use `bun add`, never npm/yarn/pnpm) |
| `bun run typecheck` | Type-check the CLI |
| `bun run validate` | Check `templates.json` against `templates/` folders |
| `bun run build` | Build `dist/index.js` and `dist/cli.js` |
| `bun run build:packages` | validate + build + generate `.packages/<name>/` |
| `bun run import <src> <name> --lang <node\|go\|python> --desc "..."` | Copy a boilerplate into `templates/<name>` |
| `bun run publish:packages` | Publish every generated package (maintainers only) |

Before finishing a task: `bun run typecheck` and `bun run validate`.

## Project structure

```
src/
  index.ts         entry of the generic picker (@prasetyaikrap/create)
  cli.ts           run({ template? }): prompts, download, setup. Shared by all packages
  config.ts        REPO, BRANCH, CLI_NAME. The only place to change the source repo/branch
  templates.ts     fetches templates.json from GitHub at runtime
  types.ts         Lang, TemplateEntry, SetupContext
  setup/           per-language post-processing after download
    index.ts       maps lang -> handler
    node.ts go.ts python.ts
scripts/
  validate.mjs            registry/folder consistency checks
  import-template.mjs     copy a boilerplate in, skipping junk, and register it
  build-packages.mjs      generate one publishable package per templates.json entry
  publish-packages.mjs    publish the generated packages (--dry to preview)
templates/<name>/  template source files
templates.json     registry: [{ name, lang, description }]
.packages/         generated output (gitignored, never edit by hand)
dist/              build output (gitignored)
```

## Golden rules

1. **The template folder name and the `templates.json` `name` must be identical.** That name is also the package name
   (`@prasetyaikrap/create-<name>`) and the command (`npm create @prasetyaikrap/<name>`). Run `bun run validate` after
   touching either.
2. **Names are permanent once published.** Lowercase kebab-case, `<language-or-framework>-<style>`. Never use
   dist-tag-like names (`latest`, `next`). Renaming after publish means a new package, so ask before renaming.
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
   This file and the root `README.md` are for this repo only. Don't mix them.
9. **Ask instead of guessing** when a requirement is unclear, especially names, since they are hard to change later.

## Two kinds of change

| You change | Effect | Needed |
|---|---|---|
| Files in `templates/` | Live for users as soon as it is pushed to `main` | Nothing to publish |
| `src/`, `scripts/`, or a new template/package | Users need a new npm version | Bump `version` in `package.json`, then publish |

npm rejects an already-published version, so always bump `version` before a publish. Publishing is a maintainer action:
never run `npm publish`, `bun run publish:packages`, or `git push` unless the user asks.

## Recipes

**Add a template**
1. Pick the name (see rule 2).
2. `bun run import <source-dir> <name> --lang <node|go|python> --desc "..."`. Read its warnings (missing `.env_example`,
   the `infrastrucutres` typo folder, skipped `.env`).
3. `bun run validate`.
4. Make sure a setup handler exists for the language; if it is new, add `src/setup/<lang>.ts` and register it in
   `src/setup/index.ts` and in the `Lang` type in `src/types.ts` and `LANGS` in `scripts/validate.mjs`.
5. Bump `version` if the CLI changed.

**Add a language setup step**: implement it in `src/setup/<lang>.ts` taking `SetupContext` (`dir`, `name`). Toolchain
steps (`go mod tidy`, `uv sync`, `bun install`) must be optional: if the tool is missing, warn and continue rather than fail.

**Change the source repo or branch**: edit `src/config.ts` only.

## Current state

- Setup handlers in `src/setup/` are stubs (node, go, python are not implemented yet).
- The CLI reads templates from GitHub only; there is no local-source mode yet, so a template can only be tried
  end to end after it is pushed.
