# zuhause

Home furniture planning app. Bun monorepo: `apps/web` (Nuxt 4, client-side),
`services/api` (Hono + Drizzle + Postgres), `packages/core` (shared domain model
and geometry). See `docs/architecture.md`.

## Commands (run from the repo root)

- `bun install` — install dependencies and enable git hooks
- `bun run dev` — web on :3001 and API on :3000 (needs `bun run db:up` first)
- `bun run check` — format check, lint, typecheck, tests
- `bun run test:affected` — only the unit tests a change can affect (as CI on PRs)
- `bun run test:e2e` — Playwright end-to-end tests in `apps/web/e2e` (needs the
  database); specs list the code they cover in `scripts/affected-tests.ts`
- `bun run fmt` / `bun run lint:fix` — oxfmt / oxlint
- `bun run db:up` | `db:generate` | `db:migrate` | `db:studio` — database tasks.
  Always use these scripts, never call `drizzle-kit` or `docker compose` directly.

## Conventions

- Bun is the only package manager.
- Commits and PR titles follow Conventional Commits (enforced by hook and CI);
  PRs are squash-merged and release-please builds versions from them.
- Lengths are integer millimetres, angles degrees.
- UI copy is German. UI components come from akaza-ui (headless, pinned alpha);
  style them in `apps/web/app/assets/css/main.css`, never with inline colours.
- Design work goes through the impeccable skill: product context in
  `PRODUCT.md`, visual system in `DESIGN.md`. The skill is committed in
  `.claude/skills/impeccable` and its hooks in `.claude/settings.json`; never edit
  the skill by hand, update it with `npx impeccable update`.
- Validate all API input with the zod schemas from `@zuhause/core`.
- After changing `services/api/src/db/schema.ts`, run `bun run db:generate` and
  commit the migration.
- `apps/web` pins TypeScript 6: `vue-tsc` (used by `nuxt typecheck`) cannot run on
  the native TypeScript 7 compiler used everywhere else.
