# @pipkit/create-app

Scaffold a new project from a ready-to-run template. Pick a template, name your project, and get a codebase with the
project name already applied.

## Quick start

```bash
npm create @pipkit/app
```

It asks which template to use and what to call the project. To skip the questions, name both:

```bash
npm create @pipkit/app my-app -- --template go-echo
```

Other package managers work too:

```bash
pnpm create @pipkit/app
yarn create @pipkit/app
bun create @pipkit/app
npx @pipkit/create-app
```

`npx` needs the full package name (`@pipkit/create-app`). The `create-` prefix is only added by `npm create`,
`pnpm create`, `yarn create` and `bun create`.

## Templates

Use the name in the first column with `--template`.

{{templates}}

The template list is read from GitHub each time the command runs, so new templates show up without updating this
package.

## What it does

- Downloads the template from GitHub when you run the command, so you always get its latest version.
- Applies your project name: the Go module path (`go.mod` and every import) or the `name` in `package.json`.
- Prints the commands to run next.

It never installs dependencies and never runs `git init`. You stay in control of both.

## Project name

| Command | Target folder | Project name |
|---|---|---|
| `npm create @pipkit/app my-api` | `./my-api` | `my-api` |
| `npm create @pipkit/app .` | the current folder | the folder's name, lowercased (`My Project` becomes `my-project`) |
| `npm create @pipkit/app` | asks "Project name?" (default: the template name) | what you type, and `.` means the current folder |

Names use lowercase letters, digits, `.`, `_` and `-`. For Go templates the name is also the module path, so names of
Go standard library packages (`log`, `errors`, `time`, ...) are rejected.

If the target folder is not empty you are told which folder and how many entries it holds, then asked to cancel or
overwrite. Overwriting replaces everything except `.git`, and only after the template downloaded successfully, so a
failed download or a cancelled prompt leaves your files alone.

## Options

| Option | What it does |
|---|---|
| `-t, --template <name>` | Pick the template without the menu |
| `--ref <name>` | Branch or tag of the templates to download (default: `master`). Pin a tag for a fixed version |
| `--pm <npm\|pnpm\|yarn\|bun>` | Package manager for Node templates. Without it you are asked, with the one you ran the command with preselected |
| `-y, --yes` | Never prompt: use the default name and the detected package manager (needs `--template`) |
| `--overwrite` | Empty a non-empty target folder without asking (with `--yes`, a non-empty folder is an error unless this is set) |
| `-h, --help`, `-v, --version` | Show help or the version |

npm 7+ swallows flags placed after the command, so put `--` before them:
`npm create @pipkit/app my-app -- --template go-echo --yes`. With `npx` the flags go straight to the command:
`npx @pipkit/create-app my-app --template go-echo --yes`.

## Package managers

Go templates ignore the package manager.

Node templates (the TanStack ones) are written for bun. With bun you get the template as is, including `bun.lock`. With
npm, pnpm or yarn the scripts that call bun are replaced with plain ones and `bun.lock` is removed, so your first
install creates the right lockfile. pnpm needs version 10 or newer.

## Requirements

- Node.js 20 or newer, to run the command.
- Network access to GitHub, because templates are downloaded when you run the command.
- For the generated project: the Go toolchain for Go templates, and bun, npm, pnpm or yarn for Node templates.

## License

You can use the CLI and the templates for personal and commercial projects, and sell what you build with them. You may
not sell the CLI or the templates themselves, or republish them as your own template, boilerplate or starter. The full
terms are in the `LICENSE` file shipped with this package.

## Source and issues

[github.com/prasetyaikrap/app-templates](https://github.com/prasetyaikrap/app-templates). Report problems or ask for a
template in the [issue tracker](https://github.com/prasetyaikrap/app-templates/issues).
