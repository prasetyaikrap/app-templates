# app-templates

A collection of project templates plus the CLI that scaffolds them. Pick a template, name your project, and get a
ready-to-run codebase.

The CLI and the templates live in this one repo. The CLI is published to npm in small pieces; the templates stay on
GitHub and are downloaded when you run a command.

## Templates

| Template | Language | Description | Command |
|---|---|---|---|
| `nextjs-chakra` | node | Next.js + Chakra UI | `npm create @prasetyaikrap/nextjs-chakra my-app` |
| `tanstack-start` | node | TanStack Start + Chakra UI frontend (no auth, no admin panel) | `npm create @prasetyaikrap/tanstack-start my-app` |
| `tanstack-start-admin` | node | TanStack Start + Chakra UI with admin panel and OAuth2 login (go-echo-auth) | `npm create @prasetyaikrap/tanstack-start-admin my-app` |
| `tanstack-start-fullstack` | node | TanStack Start + Chakra UI fullstack with Drizzle (Postgres) and session auth | `npm create @prasetyaikrap/tanstack-start-fullstack my-app` |
| `go-echo` | go | Go Echo service | `npm create @prasetyaikrap/go-echo my-app` |
| `go-echo-auth` | go | Go Echo service with OAuth2 authentication (authorization code + PKCE, RBAC) | `npm create @prasetyaikrap/go-echo-auth my-app` |
| `go-echo-langchain` | go | Go Echo service with OAuth2 authentication (authorization code + PKCE, RBAC) and LangChain agents (OpenAI, Claude, Gemini, Ollama) | `npm create @prasetyaikrap/go-echo-langchain my-app` |

`templates.json` is the source of truth for this list.

## Usage

```bash
# Interactive: asks for the project name and which template to use
npm create @prasetyaikrap

# Direct: one command per template
npm create @prasetyaikrap/go-echo my-app

# Also works with bun, or npx using the full package name
bun create @prasetyaikrap/go-echo my-app
npx @prasetyaikrap/create-go-echo my-app
```

`npm create @prasetyaikrap/<name>` runs the package `@prasetyaikrap/create-<name>`. `npx` does not add the `create-`
prefix, so use `npm create` or the full package name with `npx`.

## How it works

```
src/            CLI source
scripts/        validate, import and package-generation scripts
templates/      one folder per template (stays on GitHub, downloaded at runtime)
templates.json  template registry: name, lang, description
```

- `@prasetyaikrap/create` is the interactive picker. It reads `templates.json` from GitHub.
- `@prasetyaikrap/create-<name>` is generated from each `templates.json` entry by `bun run build:packages`.
- Template files are downloaded from this repo's `main` branch, so a template change is live as soon as it's pushed.
  Only CLI changes need an npm publish.

## Contributing

### Setup

```bash
bun install
bun run typecheck
bun run validate
```

### Adding a template

1. Name it `<language-or-framework>-<style>` in lowercase kebab-case (for example `go-clean`, `nextjs-chakra`).
   The name becomes the folder, the registry entry, the package name and the command, and it is hard to change after
   the first publish.
2. Import it:
   ```bash
   bun run import <path-to-boilerplate> <name> --lang <node|go|python> --desc "Short description"
   ```
   This copies the files, skips junk (`node_modules`, `.git`, `.env`, build output) and adds the registry entry.
3. Run `bun run validate` and fix anything it reports.
4. If it is a new language, add a setup handler in `src/setup/` and register it in `src/setup/index.ts`.
5. Open a pull request.

### Rules

- **The folder name and the `templates.json` name must match.** `bun run validate` checks this and runs before every
  package build.
- **Names are lowercase kebab-case.** Don't use names that look like npm dist-tags (`latest`, `next`).
- **Never commit secrets.** Templates ship `.env_example` (or `.env.example`) only, never `.env`.
- **No build output or dependencies** in a template: no `node_modules`, `dist`, `.next`, `.tanstack`, or editor folders.
- **Each template must work on its own.** Anything that must be renamed per project (package name, Go module path)
  is handled by its setup handler in `src/setup/`. Don't add other files that need manual editing after generation.
- **Keep templates consistent.** Same `.env_example` pattern and the same Dockerfile conventions across languages.
- **Template changes:** push to `main`. **CLI or setup changes:** bump `version` in `package.json` so it can be
  published.
- **Run before opening a PR:** `bun run typecheck` and `bun run validate`.

### Publishing (maintainers)

```bash
npm login
bun run publish:packages        # validate, build, and publish every template package
node scripts/publish-packages.mjs --dry   # preview without publishing (after build:packages)
npm publish --access public     # the generic @prasetyaikrap/create picker
```

npm rejects a version that already exists, so bump `version` before each publish.

For agent-specific guidance, see [`instruction.md`](./instruction.md).
