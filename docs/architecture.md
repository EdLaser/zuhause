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
- `Opening` — a door, window or doorway in a wall. It is anchored to one edge of one
  room's outline (`room`, `edge`, `at`), and `placeOpening` finds the room behind the
  wall, so one door opens both rooms' walls, also across the gap of a scanned plan.
  `fitOpening` keeps openings inside their wall and off each other.
- `moveWall` and `setWallLength` (`room-size.ts`) change a room's size afterwards: a wall moves
  along its normal and the walls next to it get longer or shorter. Rooms behind the wall move
  theirs along unless told not to, also across the gap of a scanned plan. Doors and windows keep
  their place in the apartment, furniture stays put, and a change that would fold a room or leave
  no space for a door or window is refused.
- `FurnitureItem` — dimensions (width × depth × height), centre position,
  rotation and a `source`: `manual` (measured by hand) or `shop` (imported from a
  shop URL).
- Geometry helpers check whether a piece fits inside a room (`fitsInside`) and
  which pieces overlap (`findCollisions`). `placementIssues` also reports pieces
  standing in a door's swing (`doorSwing`).
- `walkSpace` and `walkBy` (`walk-space.ts`) say how far someone gets who walks through the rooms.
- `tourStops` (`tour.ts`) works out where one can stand in each room and which spots are
  connected, for the room tour. Nothing of it is stored: it follows from rooms, openings and
  furniture. Stops stay clear of walls, furniture and open doors; rooms are only linked through
  doors and doorways between them; every room has at least one stop. Where furniture leaves no way
  around, a way may pass over low pieces, never through tall ones. `tourRoute` finds the shortest
  way between two stops.

The same model drives the 2D editor and the three.js 3D view; 3D only adds height
and materials on top of the footprint.

## Persistence

The API stores each project's plan as a validated JSONB document in Postgres.
The editor's data shape will change often early on, and a document avoids a
migration for every field. Data that has to be queried across projects, such as
a furniture catalog of imported shop products, gets its own tables.

The API depends on a `ProjectRepository` interface. The Drizzle implementation
is used in production. The in-memory one is used in tests, so they run without a
database.

Images (floor plan scans) are not stored in Postgres. The table `plan_images`
keeps a record per image (project, type, size); the bytes go to object storage
under `projects/<project>/images/<image>`, behind the `BlobStore` interface in
`services/api/src/images/store.ts`:

- **S3-compatible bucket** (AWS S3, Cloudflare R2, MinIO, …) when `S3_BUCKET`
  is set, via Bun's built-in S3 client. Credentials and endpoint come from
  `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT` and `S3_REGION`.
- **A folder on disk** (`IMAGE_DIR`, default `services/api/.data/images`)
  otherwise, for local development without another service.

The API serves images itself (`GET /api/projects/<id>/images/<image>`), so the
bucket stays private. Deleting a project deletes its images from the store.

## Accounts

Accounts exist only by invitation: people register with name, e-mail address and password through a
link that works once, for seven days (`invitations`). The API refuses any registration without one. [Better Auth](https://better-auth.com)
serves `/api/auth/*` (`services/api/src/auth/auth.ts`) and keeps `users`, `sessions`,
`accounts` (password hashes) and `verifications` in Postgres.

- The session is an `HttpOnly`, `SameSite=Lax` cookie. Sign-in requests are only accepted from
  `WEB_URL`, which is also the only origin CORS allows.
- `AUTH_SECRET` signs the cookies. It has a default for development; with
  `NODE_ENV=production` the API does not start without a real one.
- With `NODE_ENV=production`, sign-in attempts are limited per IP address, read from
  `X-Forwarded-For`. Run the API behind a proxy that sets this header itself; without it all
  visitors share one limit.
- No e-mail is sent yet, so addresses are not verified and a forgotten password cannot be reset.
- **Admins** (`users.role`) create and withdraw invitations on `/people` and see who has an account
  (`/api/admin/*`, `requireAdmin`). They cannot open other people's projects. The role comes from
  the invitation, never from what someone sends when registering.
- **The first admin:** while there is none, the API prints a link for one to its log at every start.
  `bun run invite --admin` in `services/api` prints one at any time.
- Everything under `/api/projects`, `/api/catalog` and `/api/imports` needs a session
  (`requireUser`). The repositories take the person asking and find nothing they may not see, so
  other people's projects answer 404.
- Projects and catalog pieces from before there were accounts have no owner. The first person to register gets them (`adopt.ts`).
- Deleting an account deletes its projects, images and catalog.

## Sharing

The owner shares a project by link (`project_links`, one per role, with a random token):

- **Ansehen** (`viewer`): `/shared/<token>` shows the plan read-only, without an account.
- **Mitplanen** (`editor`): the same address invites to join. Whoever accepts, signed in, becomes
  a member (`project_members`) and finds the project among their own.

Editors change the plan and its name; only the owner deletes the project, manages links and
removes members. Switching a link off ends it for good, a new one gets a new token. People who
already joined stay until removed.

**Changes at the same time:** `Project.revision` goes up with every change, and a change names the
revision it is based on. If the project has moved on, the API answers 409 and the editor merges
its own changes with the newer state (`mergeProject` in `@zuhause/core`): by room, piece and
opening, and for rooms and pieces by field. Only when both changed the same thing does the person
choose which state to keep. An open project also looks for newer states every 10 seconds. Taking
in someone else's changes starts the undo history afresh, because older steps lack them.

## Shop import and catalog

`POST /api/imports` takes a product page URL. The API fetches the page and reads
what it can, then the web app shows a preview to confirm and correct before
anything is placed:

- **Name and image:** from schema.org `Product` data (JSON-LD), with Open Graph
  tags and the page title as fallbacks.
- **Dimensions:** from the product data, then from labelled text on the page
  ("Maße (B x T x H): 228 x 95 x 84 cm", "Breite: 80 cm"). An unlabelled
  "a × b × c" is read as width × depth × height and flagged as an assumed order.
- **Category:** guessed from the shop's own category and breadcrumbs, then the
  product name (`guessCategory` in `@zuhause/core`).

The fetcher (`services/api/src/imports/fetch-page.ts`) guards against
server-side request forgery:

- It allows only http(s) on default ports, with no credentials in the URL.
- Every resolved address must be public: private, loopback, link-local,
  reserved and IPv4-mapped ranges are rejected.
- Redirects are followed manually and each hop is checked again.
- Requests time out after 8 s, and pages are capped at 3 MB.

DNS is resolved separately from the fetch, so DNS rebinding remains possible in
principle. Run the API with outbound traffic limited to the public internet as a
second line of defence.

Imported or measured pieces can be kept in the personal catalog
(`/api/catalog`, table `catalog_items`); every person has their own. The web app manages it on
`/catalog`: import by link, add own measurements, edit, remove, search, and
group by shop or by category. The editor's Möbel tool shows the same catalog
for placing pieces.

## Colour palettes

Everyone has palettes of their own (`/api/palettes`, table `palettes`): a name and up to 24 colours
as `#rrggbb`. They are put together in a dialog that opens from the catalog page and from every
colour field (`components/color/`).

Palettes are only something to pick from. A catalog piece and a placed piece each store the colour
itself, so changing or removing a palette recolours nothing, and people a project is shared with
see its colours without having the palette. A piece placed from the catalog starts in the catalog
piece's colour and goes its own way from there.

## Floor plan scan

A photo, scan or PDF of a floor plan can be laid under the plan as a template
(`Plan.underlay`) to trace or recognise rooms from.

- **Preparing:** the browser turns the file into one upright image before
  upload. PDFs are rendered with pdf.js (loaded only when a PDF is picked), one
  chosen page; images can be turned in 90° steps. The long side is capped at
  3000 px. PDFs are stored as PNG, photos as WebP or JPEG.
- **Upload:** `POST /api/projects/<id>/images` takes the raw bytes, up to 12 MB.
  The type is read from the file's own first bytes, and only PNG, JPEG and WebP
  are accepted (no SVG, which could carry script).
- **Scale:** until measured, the image spans 12 m (or the rooms already drawn).
  The person clicks the two ends of a known length and enters it;
  `calibrateUnderlay` sets millimetres per pixel and keeps the first point in
  place.
- **Recognition** (`packages/core/src/scan.ts`, pure functions on binary
  rasters, run in the browser):
  1. Ink is separated from paper against the local mean brightness, so uneven
     lighting in photos does not matter.
  2. An opening keeps strokes at least 6 cm thick: the walls. Text, dimension
     lines, door arcs and furniture symbols drop out.
  3. Door openings up to 1.15 m inside straight walls are bridged. Across a
     hallway the side walls are too short to count, so hallways stay open.
  4. A flood fill from the clicked point finds the floor. Its outer boundary is
     traced along pixel edges, simplified, and edges within 3° of horizontal or
     vertical are squared.

  If the fill escapes to the image border (walls drawn as thin outlines, or a
  gap wider than a door), it is retried on all drawn lines. Results under
  1 m² are refused as symbols or labels. Rooms follow the walls' inner faces,
  so the walls' thickness stays between rooms.

The image's display (shown or hidden, opacity) is a view setting kept per
project in the browser, not part of the plan.

## Rendering

- **Two fingers** zoom and move the 2D plan (`pinch` in `viewport.ts`), the 3D view (OrbitControls)
  and the tour. A second finger takes back what the first one started, so on touch the drawing tools
  act when the finger lifts.
- **2D editor:** SVG. Crisp at any zoom, easy hit-testing, and dimension labels
  are plain text. Furniture is drawn as blocks extruded by their real height.
- **3D view:** three.js, built from the same `Plan`; see below.
- **Measurements** ("Maße") are a view setting of the editor and not saved. What is written and
  which spots are tried comes from `measurements.ts`; `PlanCanvas.vue` sets them as SVG text, and
  `PlanScene.vue` projects them onto an SVG over the canvas after each drawing.

## 3D view

`apps/web/app/utils/plan-scene.ts` turns a `Plan` into a three.js scene, in metres
with y up. The scene is rebuilt when the plan changes and drawn only when
something changed; there is no running animation loop. three.js is loaded when the
view is first opened (`/projects/<id>?view=3d` opens it directly).

- **Walls** (`wallPanels` in `@zuhause/core`) stand behind the room outline, so
  they never cover measured floor. Every room has its own wall face, and only
  faces turned towards the camera are shown, so one always looks into the rooms.
  In the overview walls are cut at 1.2 m, as in a floor plan's section; at eye level
  they reach the ceiling (`Plan.ceilingHeight`, 2.5 m by default). Openings cut
  holes into the panels (`panelCutouts`); doors stand open as drawn on the plan.
- **Furniture** (`furniture-parts.ts`) is built from a few boxes that read as a
  sofa, table, bed or shelf. The kind is guessed from the name; the parts always
  fill the measured dimensions exactly. The back is the top edge of the unrotated
  footprint.
- **Looks** (`packages/core/src/look.ts`): a style names a floor, a wall colour and
  furniture materials per category. `Plan.style` picks one; `Room.floor`,
  `Room.wall` and `FurnitureItem.finish` override it for one room or piece, in
  every style. Colours and patterns of the materials live in `materials.ts` and
  `main.css`; patterns are drawn in code at real size.
- **Own colours:** `FurnitureItem.color` dyes a piece's main material in every style; pattern, gloss
  and accents (legs, bedding) stay. The 2D plan draws the block in the same colour.
- **Comparing** draws the plan twice, in two styles, with one shared camera. Which
  style is compared is a view setting and not saved.

## Room tour

"Rundgang" (`TourScene.vue`, `/projects/<id>?view=tour`, optionally with `&room=<id>`) shows the
same scene from inside, at an eye height of 1.6 m. The camera stands still and turns its head
(`look-around.ts`): dragging pulls the picture along, two fingers or the wheel narrow the field of
view. `buildPlanScene` closes the rooms for it (`walls: "closed"`): every wall stands, also those
turned away from the camera, and rooms get a ceiling. Where two rooms share one line, each room's
wall is a sheet only visible from its own side. Both 3D views draw through `scene-stage.ts`, which
owns the renderer, the canvas size and drawing on demand.

One stands on the stops worked out by `tourStops` and walks along their links (`walk.ts`). Ways are
offered as HTML buttons projected onto the floor; doors out of view are signposted at the edge.
A click on a door, the floor or a wall takes the way that fits, a click on a piece selects it. While
walking, the position follows the route in the draw loop, which stops on arrival. With reduced
motion one is there at once. When the plan changes, one goes on from the nearest stop.

The room one is in is the editor's selected room, so the panel, the room lists and the map
(`TourMap.vue`) follow; selecting another room there goes to it, on foot when `tourRoute` finds a
way and otherwise directly.

One can also walk freely: with W/A/S/D and the arrow keys, or on touch screens with a joystick
(`TourStick.vue`, up walks and sideways turns). `steering.ts` collects both into one wish per frame.
`walkBy` in `@zuhause/core` (`walk-space.ts`) moves a body of 40 cm across the plan: it slides along
walls and furniture, and passes doors and doorways between rooms. Whoever heads for a doorway but
would catch on the wall beside it is led in, and open door leaves stop nobody. Afterwards the
nearest stop in a clear line is the one to go on from, so markers, map and links keep working. A
click on any free spot of the floor in sight goes right there.

The person's height is set on the stage (`TourPerson.vue`) and kept in the browser
(`usePersonHeight`), because it belongs to whoever looks and not to the plan. The eyes are at 94 % of
it (`eyeHeight`), or lower where `headroom` leaves less: under a low ceiling and in low doorways the
person ducks.

Shared links open the tour as well: `/shared/<token>?view=tour&room=<id>`. "Teilen" copies such an
address next to the plain link to view.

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
- Editor deep links: `/projects/<id>?piece=<id>` or `?room=<id>` select on load,
  `?view=3d` and `?view=tour` open those views.

## Installable app (PWA)

`@vite-pwa/nuxt` (options in `apps/web/nuxt.config.ts`) adds the manifest and a service worker.
Both only work over https (or on localhost), and the worker only exists in production builds:
`bun run build` and `bun run preview` in `apps/web`, or `CI=1` for the e2e specs.

- **Offline reading:** the app itself is stored on installation. API answers to `GET` requests are
  asked from the network first; without one, or after 6 s, the last answer is used. PDF import is
  left out, as it needs the server anyway.
- **Offline changes** to an opened project stay on the device (`utils/offline.ts`) with the
  revision they are based on, also when the app is closed. Once there is a connection, they are
  saved, and merged if someone else changed the project meanwhile. Everything else (new projects,
  catalog, sharing) needs a connection.
- **Signing out** removes stored answers and unsaved changes from the device.
- **Updates:** a new version is downloaded in the background and waits. `AppUpdate.vue` offers it;
  put off, it stays available on the account page. The app looks for one when it starts, when it
  comes back to the front, and every hour.
- **Installing:** `InstallApp.vue` offers the browser's own prompt where there is one, and the
  steps by hand on iPhone and iPad. Installed apps on iOS keep their own cookies, so people sign in
  once more there.
- **Icons** in `public/` are drawn from `icon.svg`; the maskable one has more margin.

## Hosting

`compose.production.yaml` runs the web app, the API and Postgres from two Dockerfiles
(`apps/web/Dockerfile`, `services/api/Dockerfile`), built with the repository root as context. Only
the web app is public; it forwards `/api/**`. See [hosting](hosting.md) for Dokploy and every
environment variable.

## Web app

Nuxt 4 with `ssr: false`. The editor is fully interactive and gains nothing from
server rendering, and `nuxt generate` produces the static bundle that native
shells (such as Capacitor) need. The browser calls the API at
`runtimeConfig.public.apiBase` (`/api` by default). Nuxt forwards `/api/**` to
`API_URL` (default `http://localhost:3000`) in dev and when Nuxt's own server
serves the app.
