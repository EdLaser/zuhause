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
