<script setup lang="ts">
import {
  DEFAULT_CEILING_HEIGHT,
  DEFAULT_STYLE,
  area,
  containsPoint,
  planBounds,
  type StyleId,
} from "@zuhause/core";
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Vec3 } from "~/utils/camera";
import { EYE_HEIGHT } from "~/utils/look-around";
import type { Box } from "~/utils/measurements";
import { buildPlanScene, CUT_HEIGHT, type Hit, type PlanScene } from "~/utils/plan-scene";
import { createSceneStage, type SceneStage } from "~/utils/scene-stage";

const editor = useEditor();
const { plan, selection, issues, compareStyle, cutWalls, focusPoint, showMeasurements } = editor;

const FOV = 40;
const EYE_FOV = 65;
const CLICK_TOLERANCE_PX = 5;
/** Height of the button rows on a narrow stage. */
const CONTROLS_PX = 56;
const M = 1 / 1000;
/** How far in front of a wall its length lies on the floor, in millimetres. */
const WALL_LABEL_INSET = 200;

const canvas = ref<HTMLCanvasElement>();
const failed = ref(false);

/** One look, or two side by side (one above the other on a narrow stage). */
const styles = computed<StyleId[]>(() => {
  const own = plan.value.style ?? DEFAULT_STYLE;
  return compareStyle.value ? [own, compareStyle.value] : [own];
});
const size = ref({ width: 1, height: 1 });
const stacked = computed(() => size.value.width < 600);
const panes = computed(() => {
  const { width, height } = size.value;
  if (styles.value.length === 1) return [{ x: 0, y: 0, width, height }];
  // Stacked halves are low: keep them clear of the buttons along the top and bottom edge.
  const half = height / 2 - CONTROLS_PX;
  return stacked.value
    ? [CONTROLS_PX, height / 2].map((y) => ({ x: 0, y, width, height: half }))
    : [0, 1].map((i) => ({ x: (width / 2) * i, y: 0, width: width / 2, height }));
});

let stage: SceneStage | undefined;
let controls: OrbitControls | undefined;
let scenes: PlanScene[] = [];
let dirty = true;
const camera = new PerspectiveCamera(FOV, 1, 0.05, 500);

// --- drawing: only when something changed -------------------------------------------------
function requestDraw(rebuild = false) {
  dirty ||= rebuild;
  stage?.requestDraw();
}

function rebuildScenes() {
  for (const s of scenes) s.dispose();
  scenes = styles.value.map((style) =>
    buildPlanScene(plan.value, {
      style,
      walls: cutWalls.value ? "cut" : "full",
      invalid: new Set(issues.value.keys()),
      selected: selection.value,
      cssColor: stage!.cssColor,
    }),
  );
  dirty = false;
}

function draw() {
  if (!stage) return;
  const { renderer } = stage;
  if (dirty) rebuildScenes();
  const { height } = size.value;
  renderer.setScissorTest(false);
  renderer.clear();
  renderer.setScissorTest(true);
  panes.value.forEach((pane, i) => {
    const scene = scenes[i];
    if (!scene) return;
    // WebGL counts from the bottom edge.
    const box = [pane.x, height - pane.y - pane.height, pane.width, pane.height] as const;
    renderer.setViewport(...box);
    renderer.setScissor(...box);
    camera.aspect = pane.width / pane.height;
    camera.updateProjectionMatrix();
    scene.faceCamera(camera);
    renderer.render(scene.scene, camera);
  });
  measure();
}

// --- measurements ----------------------------------------------------------------------------
interface Measurement {
  key: string;
  text: string;
  wall: boolean;
  w: number;
  h: number;
  spots: { x: number; y: number }[];
}
const measurements = shallowRef<(Measurement & { at: Box })[]>([]);
const missingNote = ref<string>();
/** Pixels between a label and what it names, tried one after the other. */
const LABEL_OFFSETS = [-14, -38, 14];

/** Writes every size next to its piece and every wall length onto the floor in front of it. */
function measure() {
  if (!showMeasurements.value) {
    measurements.value = [];
    missingNote.value = undefined;
    return;
  }
  let missing = 0;
  measurements.value = panes.value.flatMap((pane, index) => {
    const scene = scenes[index];
    if (!scene) return [];
    const walls = scene.targets().filter((o) => (o.userData as Hit).kind === "room");
    const ray = new Raycaster();
    /** Where a point is on screen, unless it is out of view or behind a wall. */
    const project = (p: Vector3) => {
      const ndc = p.clone().project(camera);
      if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1 || ndc.z > 1) return undefined;
      const direction = p.clone().sub(camera.position);
      ray.far = direction.length() - 0.05;
      ray.set(camera.position, direction.normalize());
      if (ray.intersectObjects(walls, false).length) return undefined;
      return {
        x: pane.x + ((ndc.x + 1) / 2) * pane.width,
        y: pane.y + ((1 - ndc.y) / 2) * pane.height,
      };
    };
    const label = (key: string, text: string, wall: boolean, spots: { x: number; y: number }[]) => {
      const { w, h } = textSize([text]);
      return { key: `${index}-${key}`, text, wall, w: w + 12, h: h + 5, spots };
    };

    const chosen = editor.selectedFurniture.value?.id;
    const pieces = plan.value.furniture
      .map((item) => {
        const { x, y } = item.position;
        const top = new Vector3(x * M, item.dimensions.height * M + 0.02, y * M);
        return { item, top, near: item.id === chosen ? 0 : camera.position.distanceTo(top) };
      })
      .toSorted((a, b) => a.near - b.near)
      .flatMap(({ item, top }) => {
        const p = project(top);
        if (!p) return [];
        const spots = LABEL_OFFSETS.map((by) => ({ x: p.x, y: p.y + by }));
        return label(item.id, formatSize(item.dimensions), false, spots);
      });
    const lengths = plan.value.rooms.flatMap((room) =>
      room.outline.flatMap((a, i) => {
        const b = room.outline[(i + 1) % room.outline.length]!;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (!length) return [];
        const n = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
        const spots = [0.5, 0.3, 0.7].flatMap((t) => {
          const mid = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
          const side = containsPoint(room.outline, { x: mid.x + n.x * 50, y: mid.y + n.y * 50 });
          const by = side ? WALL_LABEL_INSET : -WALL_LABEL_INSET;
          const p = new Vector3((mid.x + n.x * by) * M, 0.02, (mid.y + n.y * by) * M);
          return project(p) ?? [];
        });
        return label(`${room.id}-${i}`, formatLength(length), true, spots);
      }),
    );
    const placed = placeLabels([...pieces, ...lengths], pane);
    missing += pieces.length - placed.filter((l) => !l.wall).length;
    return placed;
  });
  missingNote.value = missingSizesNote(missing);
}

// --- camera ----------------------------------------------------------------------------------
/** Corners of everything drawn, in metres, for fitting the view. */
function extent(): { corners: Vec3[]; middle: Vec3 } | undefined {
  const bounds = planBounds(plan.value);
  if (!bounds) return undefined;
  const top = cutWalls.value ? CUT_HEIGHT : (plan.value.ceilingHeight ?? DEFAULT_CEILING_HEIGHT);
  const corners = [bounds.min.x, bounds.max.x].flatMap((x) =>
    [0, top].flatMap((y) => [bounds.min.y, bounds.max.y].map((z) => [x * M, y * M, z * M] as Vec3)),
  );
  return {
    corners,
    middle: [((bounds.min.x + bounds.max.x) / 2) * M, 0, ((bounds.min.y + bounds.max.y) / 2) * M],
  };
}

/** How walls were shown before standing in a room, where they always start at full height. */
let wallsBefore: boolean | undefined;

function look(from: Vector3, to: Vector3, fov: number) {
  if (fov === FOV && wallsBefore !== undefined) {
    cutWalls.value = wallsBefore;
    wallsBefore = undefined;
  }
  camera.fov = fov;
  camera.position.copy(from);
  controls!.target.copy(to);
  controls!.update();
  onMove();
}

/** Shows the whole plan from a direction, by default the one the camera already has. */
function fit(direction?: Vec3) {
  const all = extent();
  if (!all || !controls) return;
  const from = direction ? new Vector3(...direction) : camera.position.clone().sub(controls.target);
  // From eye level the plan would be seen edge-on: go back up to the overview.
  if (!direction && camera.fov !== FOV) from.set(...OVERVIEW);
  from.normalize();
  const pane = panes.value[0]!;
  const target = new Vector3(...all.middle);
  const distance = fitDistance(
    all.corners,
    all.middle,
    from.toArray() as Vec3,
    FOV,
    pane.width / pane.height,
  );
  look(target.clone().addScaledVector(from, distance), target, FOV);
}
const OVERVIEW: Vec3 = [0.35, 1, 0.8];
const fromAbove = () => fit([0, 1, 0.0001]);
const overview = () => fit(OVERVIEW);

/** Stands in the room in focus, or else the one looked at, or else the largest. */
function eyeLevel() {
  const rooms = plan.value.rooms;
  const at = focusPoint.value;
  const room =
    editor.focusRoom.value ??
    (at && rooms.find((r) => containsPoint(r.outline, at))) ??
    rooms.toSorted((a, b) => area(b.outline) - area(a.outline))[0];
  if (!room) return;
  wallsBefore ??= cutWalls.value;
  cutWalls.value = false;
  const { from, to } = standpoint(room.outline, plan.value.furniture);
  look(
    new Vector3(from.x * M, EYE_HEIGHT, from.y * M),
    new Vector3(to.x * M, 1.1, to.y * M),
    EYE_FOV,
  );
}

function zoomBy(factor: number) {
  if (!controls) return;
  const offset = camera.position.clone().sub(controls.target).divideScalar(factor);
  offset.clampLength(controls.minDistance, controls.maxDistance);
  look(controls.target.clone().add(offset), controls.target.clone(), camera.fov);
}

function orbitBy(across: number, up: number) {
  if (!controls) return;
  const offset = camera.position.clone().sub(controls.target);
  const flat = Math.hypot(offset.x, offset.z);
  const polar = Math.min(controls.maxPolarAngle, Math.max(0.0001, Math.atan2(flat, offset.y) - up));
  const around = Math.atan2(offset.x, offset.z) + across;
  offset.setFromSphericalCoords(offset.length(), polar, around);
  look(controls.target.clone().add(offset), controls.target.clone(), camera.fov);
}

function onMove() {
  const t = controls!.target;
  focusPoint.value = { x: t.x / M, y: t.z / M };
  requestDraw();
}

defineExpose({ fit, fromAbove, overview, eyeLevel, zoomBy });

// --- picking -----------------------------------------------------------------------------------
let pressed: { x: number; y: number } | undefined;
function onPointerDown(e: PointerEvent) {
  pressed = e.button === 0 && e.isPrimary ? { x: e.clientX, y: e.clientY } : undefined;
}
function onPointerUp(e: PointerEvent) {
  const start = pressed;
  pressed = undefined;
  // Turning the view is not a click.
  if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > CLICK_TOLERANCE_PX) return;
  const rect = canvas.value!.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const index = panes.value.findIndex(
    (p) => x >= p.x && x < p.x + p.width && y >= p.y && y < p.y + p.height,
  );
  const pane = panes.value[index];
  const scene = scenes[index];
  if (!pane || !scene) return;
  const ray = new Raycaster();
  ray.setFromCamera(
    new Vector2(((x - pane.x) / pane.width) * 2 - 1, 1 - ((y - pane.y) / pane.height) * 2),
    camera,
  );
  const hit = ray.intersectObjects(scene.targets(), false)[0];
  selection.value = hit ? ({ ...hit.object.userData } as Hit) : undefined;
}

/** Arrow keys turn the view, unless a piece is selected: then they move it, as on the plan. */
function onKeyDown(e: KeyboardEvent) {
  const step = Math.PI / 24;
  const turns: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, step],
    ArrowDown: [0, -step],
  };
  const turn = turns[e.key];
  if (turn && !editor.selectedFurniture.value) {
    e.preventDefault();
    orbitBy(...turn);
  } else if (e.key === "+") zoomBy(1.25);
  else if (e.key === "-") zoomBy(1 / 1.25);
}

// --- life cycle -----------------------------------------------------------------------------------
onMounted(() => {
  const el = canvas.value!;
  try {
    stage = createSceneStage(el, { resized: (s) => (size.value = s), draw });
  } catch {
    failed.value = true;
    return;
  }
  controls = new OrbitControls(camera, el);
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.minDistance = 0.3;
  controls.maxDistance = 200;
  controls.addEventListener("change", onMove);

  overview();
});

watch([plan, selection, issues, styles, cutWalls], () => requestDraw(true));
watch(showMeasurements, () => requestDraw());
// Each half shows the whole plan when a comparison opens or closes, unless standing in a room.
watch(
  () => styles.value.length,
  () => camera.fov === FOV && fit(),
);

onBeforeUnmount(() => {
  controls?.dispose();
  for (const s of scenes) s.dispose();
  stage?.dispose();
  stage = undefined;
});
</script>

<template>
  <div class="scene">
    <canvas
      ref="canvas"
      tabindex="0"
      role="application"
      aria-label="3D-Ansicht"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @keydown="onKeyDown"
    />
    <p v-if="failed" class="failed" role="alert">
      Dein Browser kann die 3D-Ansicht nicht zeigen, weil WebGL fehlt oder ausgeschaltet ist. Der
      Grundriss in 2D funktioniert weiter.
    </p>
    <template v-else-if="styles.length === 2">
      <span class="caption first">{{ STYLE_LABELS[styles[0]!] }}</span>
      <span class="caption second" :class="{ stacked }">{{ STYLE_LABELS[styles[1]!] }}</span>
      <i class="divider" :class="{ stacked }" />
    </template>
    <svg v-if="measurements.length" class="measurements">
      <g
        v-for="m in measurements"
        :key="m.key"
        :class="{ wall: m.wall }"
        :transform="`translate(${m.at.x} ${m.at.y})`"
      >
        <rect :x="-m.w / 2" :y="-m.h / 2" :width="m.w" :height="m.h" />
        <text>{{ m.text }}</text>
      </g>
    </svg>
    <p v-if="missingNote && styles.length === 1" class="note" role="status">{{ missingNote }}</p>
  </div>
</template>

<style scoped>
.scene {
  position: absolute;
  inset: 0;
}
canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: grab;
}
canvas:active {
  cursor: grabbing;
}
canvas:focus-visible {
  box-shadow: none;
  outline: 3px solid var(--yellow);
  outline-offset: -3px;
}
.failed {
  position: absolute;
  top: 50%;
  left: 50%;
  translate: -50% -50%;
  width: min(26rem, calc(100% - 3rem));
  margin: 0;
  padding: 1.5rem;
  background: var(--paper);
  border: var(--rule-heavy);
}
.caption {
  position: absolute;
  top: 1.25rem;
  left: 1.5rem;
  padding: 0.3rem 0.6rem;
  background: var(--ink);
  color: var(--paper);
  font-size: 0.875rem;
  font-weight: 500;
  pointer-events: none;
}
.caption.second {
  left: calc(50% + 1.5rem);
}
/* Sizes of furniture on paper, lengths of walls in ink, so the two are never mixed up. */
.measurements {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  font-size: 0.8125rem;
  font-weight: 500;
  text-anchor: middle;
  dominant-baseline: central;
}
.measurements rect {
  fill: var(--paper);
  stroke: var(--ink);
  stroke-width: 1;
}
.measurements text {
  fill: var(--ink);
}
.measurements .wall rect {
  fill: var(--ink);
}
.measurements .wall text {
  fill: var(--paper);
}
.note {
  position: absolute;
  top: 1rem;
  left: 1.5rem;
  max-width: min(38rem, calc(100% - 3rem));
  margin: 0;
  padding: 0.5rem 0.75rem;
  background: var(--paper);
  border: var(--rule-thin);
  font-size: 0.9375rem;
  pointer-events: none;
}
.divider {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 3px;
  margin-left: -1.5px;
  background: var(--ink);
  pointer-events: none;
}
.divider.stacked {
  top: 50%;
  bottom: auto;
  left: 0;
  width: 100%;
  height: 3px;
  margin: -1.5px 0 0;
}
@media (max-width: 1130px) {
  .note {
    top: 3.75rem;
    left: 0.75rem;
    max-width: calc(100% - 1.5rem);
    font-size: 0.8125rem;
  }
  .caption {
    top: 4rem;
    left: 0.75rem;
  }
  .caption.second.stacked {
    top: calc(50% + 0.75rem);
    left: 0.75rem;
  }
}
</style>
