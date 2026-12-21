# Contributing

## Setup

After cloning, install dependencies. This also enables the git hooks:

```sh
bun install
```

This sets `core.hooksPath` to `.githooks/`, which holds the versioned hooks.

## Commit messages

We follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org).
The `commit-msg` hook checks every commit locally, and CI checks every commit
and the PR title again.

```
<type>(<optional scope>)<optional !>: <description>

<optional body>

<optional footer(s)>
```

| Type       | Use for                                                 |
| ---------- | ------------------------------------------------------- |
| `feat`     | A new user-facing feature                               |
| `fix`      | A bug fix                                               |
| `docs`     | Documentation only                                      |
| `style`    | Formatting, no code change                              |
| `refactor` | Code change that neither fixes a bug nor adds a feature |
| `perf`     | Performance improvement                                 |
| `test`     | Adding or fixing tests                                  |
| `build`    | Build system or dependencies                            |
| `ci`       | CI configuration                                        |
| `chore`    | Maintenance that fits nowhere else                      |
| `revert`   | Reverting a previous commit                             |

Rules: lowercase type, a space after the colon, no trailing period, header at
most 100 characters, and a blank line before the body. Mark breaking changes
with `!` after the type/scope or with a `BREAKING CHANGE:` footer.

Examples:

```
feat(planner): add drag-and-drop for furniture
fix(room): keep walls snapped after undo
docs: describe floor plan import
feat(api)!: rename room endpoint
```

## Workflow

1. Branch off `main` (`feat/furniture-catalog`, `fix/wall-snapping`, …).
2. Open a pull request; its title must be a valid Conventional Commit.
3. PRs are squash-merged, so the PR title becomes the commit on `main`.

## Tests

| Command                     | Runs                                                          |
| --------------------------- | ------------------------------------------------------------- |
| `bun run test`              | every unit test (`bun test` in each workspace)                |
| `bun run test:affected`     | the unit tests a change can affect, compared to `origin/main` |
| `bun run test:e2e`          | the end-to-end tests in `apps/web/e2e` (Playwright)           |
| `bun run test:e2e:affected` | lists the end-to-end specs a change can affect                |

The end-to-end tests need the database (`bun run db:up`, `bun run db:migrate`).
They reuse `bun run dev` when it is running, otherwise they start the API and
the web app themselves, and they drive your installed Google Chrome. Each test
creates its own project and deletes it afterwards.

On pull requests CI runs only the tests a change can affect:

- **Unit tests** follow the import graph: a test runs when it imports a changed
  file, directly or through other files, also across workspaces (a change in
  `@zuhause/core` runs the API and web tests that use it). Type-only imports do
  not count; the typecheck covers those.
- **End-to-end specs** list the code they exercise in `E2E_COVERS` in
  `scripts/affected-tests.ts`. A spec runs when it or that code changed. When
  you add a spec, or move code a spec relies on, update the list.

Changes to shared setup (dependencies, TypeScript or CI configuration, the
database schema, the app shell) run everything. Pushes to `main` always run
every test.
