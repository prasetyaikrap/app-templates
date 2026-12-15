# app-templates

Project templates plus the CLI that scaffolds them. This README is for **contributors and maintainers**. It explains
how the repo works and how to change it.

Looking for how to *use* the templates? That is the npm README, kept in
[`docs/package-readme.md`](./docs/package-readme.md) and published with every package:
`npm create @pipkit/app`.

## How it fits together

Two things live in this repo, and only one of them goes to npm:

| | Where | Published to npm? |
|---|---|---|
| **The CLI** (TypeScript) | `src/` | Yes, as one package: `@pipkit/create-app` |
| **The templates** | `templates/<name>/` | No. They are downloaded from GitHub at run time |

What happens when a user runs `npm create @pipkit/app my-api -- --template go-echo`:

```
npm runs the package @pipkit/create-app              (generated into .packages/app)
  -> reads templates.json from GitHub                (src/templates.ts: the picker list, and --template lookup)
  -> parses flags, asks for anything missing         (src/args.ts, src/cli.ts, src/project.ts)
  -> downloads templates/go-echo from GitHub master  (giget, branch set in src/config.ts)
  -> runs the language setup                         (src/setup/: rename the Go module / package.json name,
                                                      apply the package manager override)
  -> prints the next commands                        (it never installs or runs git init)
```

Because templates are fetched from GitHub, **a template change is live as soon as it is pushed to `master`**, and so is a
new template: the picker lists it and `--template <name>` accepts it. Only CLI changes need an npm release.

## Repository layout

```
src/                     CLI source
  index.ts               entry point of the CLI
  cli.ts                 the whole flow
  args.ts                flags and help text
  project.ts             project name rules, target folder, empty-folder checks
  pm.ts                  package manager detection and the _pm override merge
  config.ts              repo, branch, package names. The only place to repoint the CLI
  setup/                 per-language steps after download (node.ts, go.ts, python.ts)
scripts/
  validate.mjs           consistency checks (run before every build)
  import-template.mjs    copy a boilerplate into templates/ and register it
  build-packages.mjs     generate .packages/app, the one published package
  publish-packages.mjs   publish everything in .packages/ (--dry to preview)
templates/<name>/        template source files
  _pm/                   Node templates only: npm, pnpm and yarn overrides
templates.json           registry: [{ name, lang, description }]
docs/package-readme.md   the README published on npm (see "The two READMEs")
docs/plans/              design notes and step plans
instruction.md           rules for AI coding agents working in this repo
.packages/, dist/        generated output (gitignored, never edit by hand)
```

## Getting started

You need [Bun](https://bun.sh) (package manager and script runner), Node.js 20 or newer, and git. Go is only needed
if you work on a Go template.

```bash
git clone git@github.com:prasetyaikrap/app-templates.git
cd app-templates
bun install
bun run typecheck
bun run validate
```

Both checks must pass before you open a pull request.

### Commands

| Command | What it does |
|---|---|
| `bun run typecheck` | Type-check the CLI |
| `bun run validate` | Check `templates.json`, the template folders, `_pm/` files and `docs/package-readme.md` |
| `bun run build` | Build `dist/` |
| `bun run build:packages` | Validate, build, and generate `.packages/app` |
| `bun run dev -- <args>` | Run the CLI from source (from a scratch folder, see "Trying your changes") |
| `bun run import <src> <name> --lang <node\|go\|python> --desc "..."` | Copy a boilerplate into `templates/<name>` and register it |
| `node scripts/publish-packages.mjs --dry` | Preview publishing (after `build:packages`) |
| `bun run publish:packages` | Build and publish `@pipkit/create-app` (maintainers only) |

### Trying your changes

- **CLI code:** run it from source in an empty scratch folder, so the project it creates doesn't land inside this repo:
  ```bash
  mkdir -p /tmp/scratch && cd /tmp/scratch
  bunx tsx /path/to/app-templates/src/index.ts my-app -t go-echo
  ```
  The CLI downloads templates from GitHub, so it only sees what is pushed. To try unpushed template changes, push a test
  branch and add `--ref <branch>` (also accepts a tag). No source edit is needed.
- **Setup code** (rename module, package manager overrides) can be tried on a local copy without any download:
  ```bash
  cp -r templates/go-echo /tmp/try
  bunx tsx -e 'import("./src/setup/go.ts").then(async (m) => console.log(await m.setupGo({ dir: "/tmp/try", name: "my-api", pm: "npm" })))'
  ```
  Use `src/setup/node.ts` and `setupNode` for Node templates (set `pm` to `pnpm` or `yarn` to see the override).
- **What gets published:** `bun run build:packages`, then look inside `.packages/app` and run
  `node scripts/publish-packages.mjs --dry`.

## Adding a template

1. Pick the name: `<language-or-framework>-<style>`, lowercase kebab-case (for example `go-clean`). The name becomes the
   folder, the registry entry and the value users pass to `--template`, so it is hard to change once people use it.
2. Import the boilerplate:
   ```bash
   bun run import <path-to-boilerplate> <name> --lang <node|go|python> --desc "Short description"
   ```
   It copies the files, skips junk (`node_modules`, `.git`, `.env`, build output) and adds the registry entry. Read its
   warnings.
3. `bun run validate`, and fix whatever it reports.
4. A new language needs a setup handler in `src/setup/<lang>.ts`, registered in `src/setup/index.ts`, plus the `Lang`
   type in `src/types.ts` and `LANGS` in `scripts/validate.mjs`. A handler receives `{ dir, name, pm }` and returns the
   next-step commands to print. Toolchain steps must never run automatically.
5. A Node template whose scripts call bun needs package manager overrides (next section).
6. Push to `master`. The template is live: the picker lists it and `--template <name>` accepts it. Nothing is
   published to npm for a new template.

### Package manager overrides (Node templates)

A Node template's `package.json` is the **bun** version. For the other package managers, add small files in
`templates/<name>/_pm/`:

```
_pm/
  npm.json      only what differs from package.json: scripts, dependencies, devDependencies, pnpm
  pnpm.json
  yarn.json
  pnpm/         optional: files copied into the project root for pnpm (e.g. pnpm-workspace.yaml)
```

The CLI merges the chosen `<pm>.json` into `package.json`, copies the `<pm>/` folder, and always deletes `_pm/`.
`bun.lock` is kept for bun only.

`bun run validate` requires all three `<pm>.json` files whenever a script in `package.json` calls `bun` or `bunx`,
requires each of them to override every such script, and checks that every overridden script exists in `package.json`.
So when you add or rename a script, update the three override files too. Test a change with a real install under each
package manager, because npm fails on peer dependency conflicts that bun ignores.

## The two READMEs

| File | Reader | Where it ends up |
|---|---|---|
| `README.md` (this file) | Contributors | GitHub only. It is not published |
| `docs/package-readme.md` | Users of the CLI | The README of every npm package |

`docs/package-readme.md` is the README of the published package. It has one placeholder, `{{templates}}`, which the
build replaces with a table generated from `templates.json`, so the template list never goes stale. To change what users
read on npm, edit that file, run `bun run build:packages`, and read `.packages/app/README.md`. Remember that an npm
README is part of a release: it only changes when you publish a new version.

A template's own `README.md` and `instruction.md` belong to that template and are copied into generated projects.

## Rules

- **The folder name and the `templates.json` name must match.** `bun run validate` checks this and runs before every
  package build.
- **Names are lowercase kebab-case**, and not names that look like npm dist-tags (`latest`, `next`).
- **Never commit secrets.** Templates ship `.env_example` (or `.env.example`) only, never `.env`.
- **No build output or dependencies** in a template: no `node_modules`, `dist`, `.next`, `.tanstack`, editor folders.
- **Each template must work on its own.** Anything that must be renamed per project (package name, Go module path) is
  done by its setup handler. Don't leave files that users must edit by hand after generating.
- **Keep templates consistent:** the same `.env_example` pattern and Dockerfile conventions across languages.
- **Templates are independent.** One template must not import from another.
- **Never hand-edit `.packages/` or `dist/`.** Change `scripts/build-packages.mjs` or `src/` instead.
- **Code comments:** only doc comments above functions. No inline comments in function bodies.
- **Releases:** a `src/`, `scripts/` or `docs/package-readme.md` change needs a `version` bump in `package.json`. Template changes do not.

## Pull requests

Before opening one:

- [ ] `bun run typecheck` and `bun run validate` pass.
- [ ] If you touched `src/`, `scripts/` or `docs/package-readme.md`: `bun run build:packages` works.
- [ ] If you changed a Node template's scripts: its `_pm/` files are updated and an install under npm and pnpm works.
- [ ] No secrets, `node_modules` or build output are included.
- [ ] You say in the description what you tried, and what you could not try.

## Publishing (maintainers)

One package is published, `@pipkit/create-app`, under the `pipkit` organization on npm. It is generated into
`.packages/app`, so publishing always goes through the script, never `npm publish` at the repo root (that is blocked on
purpose).

1. Push everything to GitHub first. The CLI downloads templates from there, so publishing before pushing gives users
   the old templates.
2. Bump `version` in `package.json`. npm rejects a version that already exists.
3. `npm login`, then `npm org ls pipkit` to check you may publish. With two-factor authentication on, npm asks for a
   code.
4. `bun run publish:packages` validates, builds and publishes. Use `node scripts/publish-packages.mjs --dry` after
   `bun run build:packages` to preview.
5. Try it in a clean folder: `npm create @pipkit/app test-api -- --template go-echo`, and a Node template with both
   npm and pnpm.

You only need to publish when the CLI, `scripts/` or `docs/package-readme.md` change. Adding or changing a template
does not need a release.

Every push to `master` is live for all users, because templates are downloaded from that branch. Users can pin a
tag with `--ref`, so tagging template versions that you consider stable (for example `templates-2026-12`) gives them a
fallback if `master` is ever broken.

## More

- [`instruction.md`](./instruction.md): rules for AI coding agents, and a good short list of the repo's conventions.
- [`docs/plans/`](./docs/plans): design notes and the step plans behind larger changes.

## License

Custom terms, see [LICENSE](./LICENSE). In short: use the CLI and templates freely, including commercially, and sell
what you build with them. Don't sell them or republish them as your own template.
