# zuhause

Home furniture planning app. Bun monorepo: `apps/web` (Vite + React),
`services/api` (Hono + Drizzle + Postgres), `packages/core` (shared domain model
and geometry). See `docs/architecture.md`.

## Commands (run from the repo root)

- `bun install` — install dependencies and enable git hooks
- `bun run dev` — web on :5173 and API on :3000 (needs `bun run db:up` first)
- `bun run check` — format check, lint, typecheck, tests
- `bun run fmt` / `bun run lint:fix` — oxfmt / oxlint
- `bun run db:up` | `db:generate` | `db:migrate` | `db:studio` — database tasks.
  Always use these scripts, never call `drizzle-kit` or `docker compose` directly.

## Conventions

- Bun is the only package manager.
- Commits and PR titles follow Conventional Commits (enforced by hook and CI);
  PRs are squash-merged and release-please builds versions from them.
- Lengths are integer millimetres, angles degrees.
- Validate all API input with the zod schemas from `@zuhause/core`.
- After changing `services/api/src/db/schema.ts`, run `bun run db:generate` and
  commit the migration.
