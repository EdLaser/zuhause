# zuhause

Plan the furniture and layout of your home: map out your apartment, try out
arrangements, see where new pieces fit, and preview how different looks and
styles work in your rooms.

> Status: early development. See [docs/roadmap.md](docs/roadmap.md).

## Getting started

Requires [Bun](https://bun.sh) and Docker.

```sh
git clone git@github.com:EdLaser/zuhause.git
cd zuhause
bun install            # also enables the git hooks
cp services/api/.env.example services/api/.env
bun run db:up          # Postgres on localhost:5433
bun run db:migrate
bun run dev            # web: http://localhost:3001, API: http://localhost:3000
```

Accounts need an invitation. On the first start the API prints a link to create the admin account.

## Repository layout

| Path            | What                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------- |
| `apps/web`      | Web app (Nuxt 4, Vue, three.js)                                                              |
| `services/api`  | HTTP API (Bun, Hono, Drizzle, Postgres)                                                      |
| `packages/core` | Shared domain model, schemas and geometry                                                    |
| `docs/`         | [Architecture](docs/architecture.md), [hosting](docs/hosting.md), [roadmap](docs/roadmap.md) |

## Scripts

| Command               | Does                                     |
| --------------------- | ---------------------------------------- |
| `bun run check`       | Format check, lint, typecheck and tests  |
| `bun run fmt`         | Format with oxfmt                        |
| `bun run lint`        | Lint with oxlint                         |
| `bun run db:generate` | Create a migration after a schema change |

See [CONTRIBUTING.md](CONTRIBUTING.md) for commit conventions and workflow.
Releases are created by [release-please](https://github.com/googleapis/release-please)
from the commit history.

## License

[GPL-3.0](LICENSE)
