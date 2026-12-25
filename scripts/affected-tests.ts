/**
 * Runs only the tests a change can affect: what changed, and what uses what changed.
 *
 *   bun scripts/affected-tests.ts unit <base>   unit tests (bun test) of every workspace
 *   bun scripts/affected-tests.ts e2e <base>    the end-to-end specs, printed one per line
 *
 * <base> is the branch or commit to compare against, e.g. origin/main. Changes since the
 * merge base count, plus uncommitted ones.
 *
 * Unit tests follow the import graph: a test file runs when it imports a changed file, directly
 * or through other files, also across workspaces (the API's tests run when `@zuhause/core`
 * changes underneath them). `bun test --changed` does the same within one workspace but stops
 * at workspace packages, so the graph is built here.
 *
 * End-to-end specs drive the app through the browser and import none of its code, so each
 * spec lists the code it exercises in E2E_COVERS below. Keep it in step when a spec or the
 * code under it moves.
 */
import { dirname, relative, resolve } from "node:path";
import { $, Glob } from "bun";

const ROOT = resolve(import.meta.dir, "..");

/** Where each workspace keeps its unit tests (the web app's e2e specs are not unit tests). */
const UNIT_TESTS: Record<string, string> = {
  "packages/core": "src/**/*.test.ts",
  "services/api": "src/**/*.test.ts",
  "apps/web": "app/**/*.test.ts",
};

/** Changes here can affect anything: every test runs. */
const EVERYTHING = [
  "package.json",
  "**/package.json",
  "bun.lock",
  "bunfig.toml",
  "tsconfig.base.json",
  "**/tsconfig.json",
  "scripts/affected-tests.ts",
  ".github/workflows/ci.yml",
];

/** Changes here can affect every end-to-end spec: the app's shell, styles, server and data. */
const E2E_EVERYTHING = [
  ...EVERYTHING,
  "apps/web/nuxt.config.ts",
  "apps/web/playwright.config.ts",
  "apps/web/app/app.vue",
  "apps/web/app/assets/**",
  "apps/web/app/composables/{useApi,useSession}.ts",
  "apps/web/app/middleware/**",
  "apps/web/e2e/support/**",
  "packages/core/src/schema.ts",
  "packages/core/src/index.ts",
  "services/api/src/{app,index,env}.ts",
  "services/api/src/db/**",
  "services/api/src/invite.ts",
  "services/api/src/invitations/**",
  "services/api/src/auth/**",
  "services/api/drizzle/**",
];

/** The code each end-to-end spec exercises, besides the spec itself. */
const E2E_COVERS: Record<string, string[]> = {
  "apps/web/e2e/pinch.spec.ts": [
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/editor/{PlanCanvas,TourScene}.vue",
    "apps/web/app/utils/{look-around,scene-stage,viewport}.ts",
  ],
  "apps/web/e2e/touch-room.spec.ts": [
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/editor/{PlanCanvas,EditorSidebar,EditorToolbar}.vue",
    "apps/web/app/composables/{usePlanEditor,useTouch}.ts",
    "apps/web/app/utils/viewport.ts",
    "packages/core/src/{geometry,plan,room-size}.ts",
  ],
  "apps/web/e2e/editor.spec.ts": [
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/{PieceBlock,PlanThumb}.vue",
    "apps/web/app/components/editor/**",
    "apps/web/app/composables/{usePlanEditor,useCatalog,useCatalogGrouping,useScan}.ts",
    "apps/web/app/utils/{history,library,planes,units,verdict,viewport,categories}.ts",
    "packages/core/src/{geometry,plan}.ts",
    "services/api/src/projects/**",
  ],
  "apps/web/e2e/measurements.spec.ts": [
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/editor/{PlanCanvas,PlanScene}.vue",
    "apps/web/app/composables/usePlanEditor.ts",
    "apps/web/app/utils/{measurements,camera,plan-scene,planes,scene-stage,units,viewport}.ts",
    "packages/core/src/{geometry,plan}.ts",
    "services/api/src/projects/**",
  ],
  "apps/web/e2e/openings.spec.ts": [
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/editor/{PlanCanvas,PlanScene,OpeningPanel,OpeningInspector,EditorSidebar,EditorToolbar}.vue",
    "apps/web/app/composables/usePlanEditor.ts",
    "apps/web/app/utils/{openings,plan-scene,scene-stage,planes,units,verdict,viewport,history}.ts",
    "packages/core/src/{geometry,openings,plan}.ts",
    "services/api/src/projects/**",
  ],
  "apps/web/e2e/phone-editor.spec.ts": [
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/editor/**",
    "apps/web/app/composables/{useKeyboardStrip,usePhone,usePhoneEditor,usePlanEditor}.ts",
    "apps/web/app/utils/{openings,verdict,viewport}.ts",
  ],
  "apps/web/e2e/room-feedback.spec.ts": [
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/editor/{EditorSidebar,PlanCanvas,RoomSize}.vue",
    "apps/web/app/composables/usePlanEditor.ts",
    "apps/web/app/utils/{history,planes}.ts",
    "packages/core/src/{openings,plan,room-size}.ts",
  ],
  "apps/web/e2e/keyboard-strip.spec.ts": [
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/editor/{EditorSidebar,PlanCanvas,RoomSize,WallLengthField}.vue",
    "apps/web/app/composables/{useKeyboardStrip,usePhone,usePhoneEditor,usePlanEditor}.ts",
    "apps/web/app/utils/viewport.ts",
  ],
  "apps/web/e2e/room-size.spec.ts": [
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/editor/{PlanCanvas,RoomSize,WallLengthField,NameField,EditorSidebar,EditorToolbar}.vue",
    "apps/web/app/composables/usePlanEditor.ts",
    "apps/web/app/utils/{units,viewport,history}.ts",
    "packages/core/src/{geometry,openings,plan,room-size}.ts",
    "services/api/src/projects/**",
  ],
  "apps/web/e2e/scene.spec.ts": [
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/editor/{PlanScene,LookPanel,CeilingField,EditorSidebar,EditorToolbar}.vue",
    "apps/web/app/composables/usePlanEditor.ts",
    "apps/web/app/utils/{camera,furniture-parts,materials,plan-scene,planes,scene-stage,units}.ts",
    "packages/core/src/{geometry,look,catalog,openings,plan}.ts",
    "services/api/src/projects/**",
  ],
  "apps/web/e2e/tour.spec.ts": [
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/editor/{TourScene,TourMap,TourPerson,TourStick,PlanCanvas,ShareDialog,LookPanel,CeilingField,EditorSidebar,EditorToolbar}.vue",
    "apps/web/app/composables/usePlanEditor.ts",
    "apps/web/app/utils/{camera,furniture-parts,look-around,materials,plan-scene,planes,scene-stage,steering,walk}.ts",
    "packages/core/src/{geometry,look,catalog,openings,plan,tour,walk-space}.ts",
    "services/api/src/projects/**",
  ],
  "apps/web/e2e/pwa.spec.ts": [
    "apps/web/public/**",
    "apps/web/app/pages/{index,account}.vue",
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/{AppUpdate,InstallApp,ProjectEditor}.vue",
    "apps/web/app/composables/{useAppUpdate,useOnline,usePlanEditor}.ts",
    "apps/web/app/utils/offline.ts",
  ],
  "apps/web/e2e/sharing.spec.ts": [
    "apps/web/app/pages/{login,account,index,people}.vue",
    "apps/web/app/pages/{projects,shared,invite}/**",
    "apps/web/app/components/{AccountForm,AppHeader,ProjectEditor}.vue",
    "apps/web/app/components/editor/{ShareDialog,EditorSidebar,EditorToolbar,PlanCanvas}.vue",
    "apps/web/app/composables/usePlanEditor.ts",
    "apps/web/app/utils/next-path.ts",
    "packages/core/src/merge.ts",
    "services/api/src/{projects,sharing}/**",
  ],
  "apps/web/e2e/catalog.spec.ts": [
    "apps/web/app/pages/catalog.vue",
    "apps/web/app/components/{AppHeader,CmField,PieceBlock}.vue",
    "apps/web/app/components/catalog/**",
    "apps/web/app/components/editor/{EditorSidebar,FurnitureLibrary}.vue",
    "apps/web/app/composables/{useCatalog,useCatalogGrouping,useSaving}.ts",
    "apps/web/app/utils/{catalog-list,categories,library,units}.ts",
    "packages/core/src/catalog.ts",
    "services/api/src/{catalog,imports}/**",
  ],
  "apps/web/e2e/colors.spec.ts": [
    "apps/web/app/pages/catalog.vue",
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/{PieceBlock,ProjectEditor}.vue",
    "apps/web/app/components/color/**",
    "apps/web/app/components/editor/{EditorSidebar,FurnitureLibrary,PieceAxonometry,PlanCanvas,PlanScene}.vue",
    "apps/web/app/composables/{useCatalog,usePalettes,usePlanEditor}.ts",
    "apps/web/app/utils/{colors,materials,plan-scene}.ts",
    "packages/core/src/look.ts",
    "services/api/src/{catalog,palettes}/**",
  ],
  "apps/web/e2e/scan.spec.ts": [
    "apps/web/e2e/fixtures/floor-plan.png",
    "apps/web/app/pages/projects/**",
    "apps/web/app/components/ProjectEditor.vue",
    "apps/web/app/components/editor/{ScanPanel,PlanCanvas,EditorSidebar,EditorToolbar}.vue",
    "apps/web/app/composables/{usePlanEditor,useScan}.ts",
    "apps/web/app/utils/{scan-image,viewport,units,planes,history}.ts",
    "packages/core/src/{scan,plan,geometry}.ts",
    "services/api/src/{images,projects}/**",
  ],
};

const matches = (patterns: string[], file: string) => patterns.some((p) => new Glob(p).match(file));

async function changedFiles(base: string): Promise<string[]> {
  const committed = await $`git diff --name-only ${base}...HEAD`.text();
  const uncommitted = await $`git diff --name-only HEAD`.text();
  const untracked = await $`git ls-files --others --exclude-standard`.text();
  return [...new Set(`${committed}\n${uncommitted}\n${untracked}`.split("\n").filter(Boolean))];
}

const transpiler = new Bun.Transpiler({ loader: "ts" });
const importCache = new Map<string, string[]>();

/** The repository files a file imports at runtime (type-only imports are dropped). */
async function importsOf(file: string): Promise<string[]> {
  const cached = importCache.get(file);
  if (cached) return cached;
  const found: string[] = [];
  const code = await Bun.file(file).text();
  for (const { path } of transpiler.scan(code).imports) {
    try {
      const target = Bun.resolveSync(path, dirname(file));
      if (target.startsWith(ROOT) && !target.includes("/node_modules/")) found.push(target);
    } catch {
      // Built-ins and virtual modules have no file to follow.
    }
  }
  importCache.set(file, found);
  return found;
}

/** True when `file` is changed or imports a changed file, directly or through others. */
async function reaches(file: string, changed: Set<string>, seen = new Set<string>()) {
  if (changed.has(file)) return true;
  seen.add(file);
  for (const next of await importsOf(file))
    // oxlint-disable-next-line no-await-in-loop -- depth-first, stops at the first hit
    if (!seen.has(next) && (await reaches(next, changed, seen))) return true;
  return false;
}

async function unit(base: string, files: string[]) {
  const all = files.some((f) => matches(EVERYTHING, f));
  const changed = new Set(files.map((f) => resolve(ROOT, f)));
  console.info(all ? "Shared setup changed: running every unit test." : `Changed since ${base}:`);
  if (!all) for (const f of files) console.info(`  ${f}`);

  let failed = false;
  for (const [dir, pattern] of Object.entries(UNIT_TESTS)) {
    const tests = [...new Glob(pattern).scanSync({ cwd: resolve(ROOT, dir), absolute: true })];
    const selected: string[] = [];
    // oxlint-disable-next-line no-await-in-loop -- the import cache is shared across workspaces
    for (const t of tests) if (all || (await reaches(t, changed))) selected.push(t);
    console.info(`\n${dir}: ${selected.length} of ${tests.length} test files`);
    if (!selected.length) continue;
    const paths = selected.map((t) => `./${relative(resolve(ROOT, dir), t)}`).toSorted();
    // One workspace after the other, so their output does not interleave.
    // oxlint-disable-next-line no-await-in-loop -- sequential on purpose (see above)
    const result = await $`bun test ${paths}`.cwd(resolve(ROOT, dir)).nothrow();
    failed ||= result.exitCode !== 0;
  }
  process.exit(failed ? 1 : 0);
}

function e2e(files: string[]) {
  const specs = Object.keys(E2E_COVERS);
  const all = files.some((f) => matches(E2E_EVERYTHING, f));
  const affected = all
    ? specs
    : specs.filter(
        (spec) => files.includes(spec) || files.some((f) => matches(E2E_COVERS[spec]!, f)),
      );
  for (const spec of affected) console.info(spec.replace("apps/web/", ""));
}

const [mode, base = "origin/main"] = process.argv.slice(2);
const files = await changedFiles(base);
if (mode === "unit") await unit(base, files);
else if (mode === "e2e") e2e(files);
else {
  console.error("Usage: bun scripts/affected-tests.ts <unit|e2e> [base]");
  process.exit(2);
}
