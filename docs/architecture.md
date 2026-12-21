# Architecture

## Repository layout

```
apps/        User-facing applications
  web/       Web app (Nuxt 4 in client-side mode). Native iOS/Android shells will wrap its static build later.
services/    Backend services, each deployable on its own
  api/       HTTP API (Bun + Hono + Drizzle + Postgres)
packages/    Shared libraries, consumed as TypeScript source
  core/      Domain model, zod schemas and geometry, shared by apps and services
docs/        Architecture and roadmap
```

New deployables go into `apps/` (things users open) or `services/` (things that
run on a server, such as a future floor-plan recognition or shop-import worker).
Code shared by more than one of them goes into `packages/`. Every workspace is a
Bun workspace with its own `package.json`, `tsconfig.json` and the scripts
`typecheck`, `test` and, where it applies, `dev` and `build`.

## Domain model (`@zuhause/core`)

- All lengths are **integer millimetres**, angles are **degrees**, and the plan is
  a 2D top view with x to the right and y downwards.
- `Project` — one home being planned; holds a `Plan`.
- `Plan` — `rooms` (closed outlines) and `furniture`.
- `FurnitureItem` — dimensions (width × depth × height), centre position,
  rotation and a `source`: `manual` (measured by hand) or `shop` (imported from a
  shop URL).
- Geometry helpers check whether a piece fits inside a room (`fitsInside`) and
  which pieces overlap (`findCollisions`).

The same model drives the 2D editor now and the three.js 3D view later; 3D only
adds height and materials on top of the footprint.

## Persistence

The API stores each project's plan as a validated JSONB document in Postgres.
The editor's data shape will change often early on, and a document avoids a
migration for every field. Data that has to be queried across projects, such as
a furniture catalog of imported shop products, gets its own tables.

The API depends on a `ProjectRepository` interface. The Drizzle implementation
is used in production. The in-memory one is used in tests, so they run without a
database.

## Rendering

- **2D editor:** SVG. Crisp at any zoom, easy hit-testing, and dimension labels
  are plain text. Furniture is drawn as blocks extruded by their real height.
- **3D view:** three.js, built from the same `Plan`.

## UI components and design

- Controls come from [akaza-ui](https://akaza-ui.com), a headless Vue library
  registered via its Nuxt module (`akaza-ui/nuxt`). It provides behaviour,
  accessibility and structural CSS only; every visual is ours, styled through
  its `akaza-*` classes and `data-akaza-*` / `aria-*` state attributes in
  `apps/web/app/assets/css/main.css`. It is an alpha release, so the version is
  pinned exactly.
- The visual system (Bauhaus architecture: primary colour planes, ink lines,
  Baumans headings and Comfortaa body text) is recorded in `DESIGN.md` with
  machine-readable tokens in `.impeccable/design.json`; product context in
  `PRODUCT.md`.
- UI copy is German. Fit verdicts come from `placementIssues` in
  `@zuhause/core`, which measures overlaps and protrusions in millimetres, and
  are phrased by `apps/web/app/utils/verdict.ts`.
- Editor deep links: `/projects/<id>?piece=<id>` or `?room=<id>` select on load.

## Web app

Nuxt 4 with `ssr: false`. The editor is fully interactive and gains nothing from
server rendering, and `nuxt generate` produces the static bundle that native
shells (such as Capacitor) need. The browser calls the API at
`runtimeConfig.public.apiBase` (`/api` by default). Nuxt forwards `/api/**` to
`API_URL` (default `http://localhost:3000`) in dev and when Nuxt's own server
serves the app.
