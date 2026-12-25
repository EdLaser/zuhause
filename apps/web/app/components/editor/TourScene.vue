<script setup lang="ts">
import { area, containsPoint, DEFAULT_STYLE, type Point, type Room } from "@zuhause/core";
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from "three";
import {
  dragGaze,
  EYE_HEIGHT,
  gazeDirection,
  headingTo,
  naturalFov,
  turnGaze,
  zoomFov,
  type Gaze,
} from "~/utils/look-around";
import { buildPlanScene, type Hit, type PlanScene } from "~/utils/plan-scene";
import { createSceneStage, type SceneStage } from "~/utils/scene-stage";

/** The room tour: standing in the planned rooms at eye level and looking around. */
const editor = useEditor();
const { plan, selection, issues, focusPoint } = editor;

const CLICK_TOLERANCE_PX = 5;
/** How far ahead new pieces are put down. */
const AHEAD = 1800;
const M = 1 / 1000;

const canvas = ref<HTMLCanvasElement>();
const failed = ref(false);
const size = ref({ width: 1, height: 1 });

// --- where one stands and looks --------------------------------------------------------------
const position = shallowRef<Point>({ x: 0, y: 0 });
const gaze = shallowRef<Gaze>({ yaw: 0, pitch: 0 });
/** Zoom factor on the stage's natural field of view, so turning a phone keeps it. */
const zoom = ref(1);
const fov = computed(() => zoomFov(naturalFov(size.value.width / size.value.height), zoom.value));
const room = computed(() => plan.value.rooms.find((r) => containsPoint(r.outline, position.value)));

function standIn(target: Room) {
  const { from, to } = standpoint(target.outline, plan.value.furniture);
  position.value = from;
  // Slightly down, where the furniture stands.
  gaze.value = { yaw: headingTo(from, to), pitch: -0.12 };
}

/** The room in focus, or else the one last looked at, or else the largest. */
function startRoom(): Room | undefined {
  const rooms = plan.value.rooms;
  const at = focusPoint.value;
  return (
    editor.focusRoom.value ??
    (at && rooms.find((r) => containsPoint(r.outline, at))) ??
    rooms.toSorted((a, b) => area(b.outline) - area(a.outline))[0]
  );
}

function zoomBy(factor: number) {
  const natural = naturalFov(size.value.width / size.value.height);
  zoom.value = natural / zoomFov(fov.value, factor);
}
/** Back to the natural view, straight ahead. */
function resetView() {
  zoom.value = 1;
  gaze.value = { ...gaze.value, pitch: 0 };
}
defineExpose({ zoomBy, resetView });

// New pieces land in front of one's feet, but never behind the wall.
watch([position, gaze, room], () => {
  const [x, , z] = gazeDirection({ yaw: gaze.value.yaw, pitch: 0 });
  const ahead = (by: number) => ({ x: position.value.x + x * by, y: position.value.y + z * by });
  const free = [AHEAD, AHEAD / 2, AHEAD / 4]
    .map(ahead)
    .find((p) => room.value && containsPoint(room.value.outline, p));
  focusPoint.value = free ?? position.value;
});

// --- drawing: only when something changed ------------------------------------------------------
let stage: SceneStage | undefined;
let built: PlanScene | undefined;
const camera = new PerspectiveCamera(65, 1, 0.05, 200);

/** Only pieces are marked: the room one stands in needs no outline. */
const marked = computed(() =>
  selection.value?.kind === "furniture" ? selection.value.id : undefined,
);

function draw() {
  if (!stage) return;
  built ??= buildPlanScene(plan.value, {
    style: plan.value.style ?? DEFAULT_STYLE,
    walls: "closed",
    invalid: new Set(issues.value.keys()),
    selected: marked.value ? { kind: "furniture", id: marked.value } : undefined,
    cssColor: stage.cssColor,
  });
  placeCamera();
  stage.renderer.render(built.scene, camera);
}

function placeCamera() {
  camera.fov = fov.value;
  camera.aspect = size.value.width / size.value.height;
  camera.position.set(position.value.x * M, EYE_HEIGHT, position.value.y * M);
  camera.lookAt(camera.position.clone().add(new Vector3(...gazeDirection(gaze.value))));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

watch([position, gaze, fov, size], () => stage?.requestDraw());
watch([plan, issues, marked], () => {
  built?.dispose();
  built = undefined;
  // The room one stood in is gone.
  if (!room.value) {
    const next = startRoom();
    if (next) standIn(next);
  }
  stage?.requestDraw();
});

// --- pointer: drag to look, two fingers or the wheel to zoom, click to pick ---------------------
const pointers = new Map<number, { x: number; y: number }>();
/** Whether the press so far is a click: one pointer that hardly moved. */
let click: { x: number; y: number } | undefined;

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return;
  canvas.value!.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  click = pointers.size === 1 ? { x: e.clientX, y: e.clientY } : undefined;
}
const spread = () => {
  const [a, b] = [...pointers.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
};
function onPointerMove(e: PointerEvent) {
  const last = pointers.get(e.pointerId);
  if (!last) return;
  const before = spread();
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    if (before && spread()) zoomBy(spread() / before);
    return;
  }
  if (click && Math.hypot(e.clientX - click.x, e.clientY - click.y) <= CLICK_TOLERANCE_PX) return;
  // Starts from the press, so nothing jumps once it turns out to be a drag.
  const from = click ?? last;
  click = undefined;
  gaze.value = dragGaze(gaze.value, e.clientX - from.x, e.clientY - from.y, {
    fov: fov.value,
    height: size.value.height,
  });
}
function onPointerUp(e: PointerEvent) {
  if (!pointers.delete(e.pointerId)) return;
  if (click && e.type === "pointerup") pick(e);
  click = undefined;
}
function onWheel(e: WheelEvent) {
  zoomBy(Math.exp(-e.deltaY / 600));
}

function pick(e: PointerEvent) {
  if (!built) return;
  const rect = canvas.value!.getBoundingClientRect();
  placeCamera();
  const ray = new Raycaster();
  ray.setFromCamera(
    new Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2,
    ),
    camera,
  );
  const hit = ray.intersectObjects(built.targets(), false)[0]?.object.userData as Hit | undefined;
  selection.value = hit?.kind === "furniture" ? { ...hit } : undefined;
}

/** Arrow keys turn the head, unless a piece is selected: then they move it, as on the plan. */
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
    gaze.value = turnGaze(gaze.value, ...turn);
  } else if (e.key === "+") zoomBy(1.25);
  else if (e.key === "-") zoomBy(1 / 1.25);
}

// --- life cycle ----------------------------------------------------------------------------------
onMounted(() => {
  const start = startRoom();
  if (start) standIn(start);
  try {
    stage = createSceneStage(canvas.value!, { resized: (s) => (size.value = s), draw });
  } catch {
    failed.value = true;
  }
});
onBeforeUnmount(() => {
  built?.dispose();
  stage?.dispose();
  stage = undefined;
});
</script>

<template>
  <div class="tour">
    <canvas
      ref="canvas"
      tabindex="0"
      role="application"
      :aria-label="room ? `Rundgang, ${room.name}` : 'Rundgang'"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @wheel.prevent="onWheel"
      @keydown="onKeyDown"
    />
    <p v-if="failed" class="failed" role="alert">
      Dein Browser kann den Rundgang nicht zeigen, weil WebGL fehlt oder ausgeschaltet ist. Der
      Grundriss in 2D funktioniert weiter.
    </p>
    <span v-else-if="room" class="caption">{{ room.name }}</span>
  </div>
</template>

<style scoped>
.tour {
  position: absolute;
  inset: 0;
  user-select: none;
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
  max-width: 40%;
  padding: 0.3rem 0.6rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: var(--ink);
  color: var(--paper);
  font-size: 0.875rem;
  font-weight: 500;
  pointer-events: none;
}
@media (max-width: 760px) {
  .caption {
    top: 4rem;
    left: 0.75rem;
  }
}
</style>
