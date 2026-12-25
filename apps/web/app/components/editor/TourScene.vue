<script setup lang="ts">
import {
  area,
  containsPoint,
  DEFAULT_CEILING_HEIGHT,
  DEFAULT_STYLE,
  footprint,
  headroom,
  tourRoute,
  tourStops,
  clearLine,
  walkBy,
  walkSpace,
  type Point,
  type Room,
  type TourStop,
} from "@zuhause/core";
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from "three";
import {
  dragGaze,
  eyeHeight,
  gazeDirection,
  headingTo,
  naturalFov,
  turnGaze,
  wrapAngle,
  zoomFov,
  type Gaze,
} from "~/utils/look-around";
import { buildPlanScene, type Hit, type PlanScene } from "~/utils/plan-scene";
import { createSceneStage, type SceneStage } from "~/utils/scene-stage";
import { createSteering, isWalkingKey, stride } from "~/utils/steering";
import {
  ease,
  nearestStop,
  overlook,
  pathLength,
  pointOnPath,
  restOfPath,
  stopTowards,
  viewFrom,
  walkSeconds,
} from "~/utils/walk";

/**
 * The room tour: standing in the planned rooms at eye level, looking around, and walking: freely
 * with the keyboard or a joystick as far as walls and furniture allow (`walkSpace`), or with a click
 * to spots that follow from the plan (`tourStops`).
 */
const editor = useEditor();
const { plan, selection, issues, focusPoint, tool, readonly } = editor;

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

const stops = computed(() => tourStops(plan.value));
const stopId = ref<string>();
/** The stop one stands on or, after walking freely, the nearest one. */
const stop = computed(() => stops.value.find((s) => s.id === stopId.value));
const space = computed(() => walkSpace(plan.value));
/** Whether one stands beside the stops, having walked freely. */
const offStop = () => {
  const at = stop.value?.position;
  return !at || Math.hypot(at.x - position.value.x, at.y - position.value.y) > 1;
};
/** The room one is in; inside the wall of a doorway still the one just left. */
const room = computed<Room | undefined>(
  (before) =>
    plan.value.rooms.find((r) => containsPoint(r.outline, position.value)) ??
    plan.value.rooms.find((r) => r.id === before?.id) ??
    plan.value.rooms.find((r) => r.id === stop.value?.room),
);

const { height: person } = usePersonHeight();
/** Eye height in metres, lower where one has to duck. */
const eyes = computed(() => {
  const ceiling = plan.value.ceilingHeight ?? DEFAULT_CEILING_HEIGHT;
  return eyeHeight(person.value, headroom(space.value, ceiling, position.value)) * M;
});

const roomOf = (s: TourStop) => plan.value.rooms.find((r) => r.id === s.room);
const middleOf = (r: Room) => standpoint(r.outline, plan.value.furniture).to;
/** What to look at from a stop to see most of its room. */
const viewInto = (r: Room, from: TourStop) => viewFrom(from.position, r.outline, middleOf(r));

/** How wide one sees, in radians. */
const viewAngle = computed(
  () =>
    2 * Math.atan((Math.tan((fov.value * Math.PI) / 360) * size.value.width) / size.value.height),
);

function standIn(target: Room) {
  const from = overlook(stops.value, target, middleOf(target));
  if (!from) return;
  halt();
  stopId.value = from.id;
  position.value = from.position;
  // Slightly down, where the furniture stands.
  gaze.value = { yaw: headingTo(from.position, viewInto(target, from)), pitch: -0.12 };
}

// --- walking ---------------------------------------------------------------------------------
interface Walk {
  path: Point[];
  length: number;
  /** On longer or sideways ways one looks where one is going; else the gaze stays. */
  turning: boolean;
  /** Ends on the current stop, not just somewhere on the floor. */
  toStop: boolean;
  /** Entering another room, one looks into it at the end. */
  arrive?: number;
  /** Millimetres walked so far. */
  along: number;
  start?: number;
  last?: number;
}
let walk: Walk | undefined;
const walking = ref(false);
function halt() {
  walk = undefined;
  walking.value = false;
}
/** Seconds after which about two thirds of a turn are made. */
const TURN_TIME = 0.35;

/** Goes to another stop, on foot where doors lead there. False when there is no way. */
function goTo(target: TourStop, turn = false): boolean {
  const free = walk ? !walk.toStop : offStop();
  if (free) {
    halt();
    settle();
  }
  const route = stopId.value && tourRoute(stops.value, stopId.value, target.id);
  if (!route) return false;
  // In the middle of a walk the new way starts where the current one ends.
  const now = walk ? restOfPath(walk.path, walk.along) : [position.value];
  // From beside the stops one joins the route as late as there is a clear line to it.
  const joined = free
    ? route.path.findLastIndex((p) => clearLine(space.value, position.value, p))
    : 1;
  const path = [...now, ...route.path.slice(Math.max(0, joined))];
  const entered = target.room === stop.value?.room ? undefined : roomOf(target);
  const arrive = entered && headingTo(target.position, viewInto(entered, target));
  stopId.value = target.id;
  follow(path, { toStop: true, turning: turn || route.stops.length > 2, arrive });
  return true;
}

/** Walks along a path, or is at its end at once when motion is to be reduced. */
function follow(
  path: Point[],
  { toStop, turning, arrive }: Pick<Walk, "toStop" | "turning" | "arrive">,
) {
  const length = pathLength(path);
  const end = path.at(-1)!;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !stage || length < 1) {
    const before = path.at(-2);
    const yaw = arrive ?? (turning && before && headingTo(before, end));
    if (typeof yaw === "number") gaze.value = { ...gaze.value, yaw };
    position.value = end;
    arrived();
  } else {
    walk = { path, length, toStop, turning, arrive, along: 0 };
    walking.value = true;
    stage.requestDraw();
  }
}

/** Moves on to where one is at the time `now` (ms). */
function advance(now: number) {
  if (!walk) return;
  walk.start ??= now;
  const passed = (now - (walk.last ?? now)) / 1000;
  walk.last = now;
  const t = Math.min(1, (now - walk.start) / 1000 / walkSeconds(walk.length));
  const along = ease(t) * walk.length;
  walk.along = along;
  position.value = pointOnPath(walk.path, along);
  const left = walk.length - along;
  let goal = left < 1000 ? walk.arrive : undefined;
  if (walk.turning && left > 300 && goal === undefined)
    goal = headingTo(position.value, pointOnPath(walk.path, along + 1000));
  const off = goal === undefined ? 0 : wrapAngle(goal - gaze.value.yaw);
  if (off) gaze.value = turnGaze(gaze.value, off * (1 - Math.exp(-passed / TURN_TIME)), 0);
  if (t < 1 || Math.abs(off) > 0.02) return stage?.requestDraw();
  arrived();
}
function arrived() {
  halt();
  if (offStop()) settle();
}

// --- walking freely ----------------------------------------------------------------------------
const steering = createSteering();
/** Time of the last frame at the controls (ms), while they are in use. */
let steered: number | undefined;
/** Longest time one frame may stand for, so nobody leaps after a stutter. */
const MAX_FRAME = 0.1;
/** The keys are explained until they were used once. */
const steeredOnce = ref(false);

function steer() {
  steeredOnce.value = true;
  if (steered === undefined) stage?.requestDraw();
}
/** Moves on as the controls say at the time `now` (ms). */
function advanceFreely(now: number) {
  const wish = steering.read(performance.now());
  if (!wish) {
    if (steered !== undefined && !walk) arrived();
    steered = undefined;
    return;
  }
  // Whoever takes the controls is no longer led.
  walk = undefined;
  const moving = !!(wish.forward || wish.sideways);
  if (walking.value && !moving) arrived();
  walking.value = moving;
  const seconds = Math.min(MAX_FRAME, (now - (steered ?? now - 16)) / 1000);
  steered = now;
  const { by, turn } = stride(wish, gaze.value.yaw, seconds);
  if (turn) gaze.value = turnGaze(gaze.value, turn, 0);
  if (moving) position.value = walkBy(space.value, position.value, by);
  stage?.requestDraw();
}

/** Finds the stop to go on from after walking freely: the nearest one in a clear line. */
function settle() {
  const inside = plan.value.rooms.find((r) => containsPoint(r.outline, position.value))?.id;
  const reachable = stops.value.filter((s) => clearLine(space.value, position.value, s.position));
  const next =
    nearestStop(reachable, position.value, inside) ??
    nearestStop(reachable, position.value) ??
    nearestStop(stops.value, position.value, inside);
  if (next) stopId.value = next.id;
}

/** Joystick for fingers; a mouse has the keyboard next to it. */
const touch = ref(false);
const listening = new AbortController();
onMounted(() => {
  const { signal } = listening;
  const coarse = window.matchMedia("(any-pointer: coarse)");
  touch.value = coarse.matches;
  coarse.addEventListener("change", () => (touch.value = coarse.matches), { signal });
  // Before the plan's own shortcuts, where D draws a room.
  window.addEventListener("keydown", onWalkingKey, { signal, capture: true });
  window.addEventListener(
    "keyup",
    (e) => {
      steering.release(e.code);
      if (e.key === "Shift") steering.setFast(false);
    },
    { signal, capture: true },
  );
  window.addEventListener("blur", steering.letGo, { signal });
});
onBeforeUnmount(() => listening.abort());

function onWalkingKey(e: KeyboardEvent) {
  if (e.key === "Shift") steering.setFast(true);
  if (!isWalkingKey(e.code) || e.metaKey || e.ctrlKey || e.altKey) return;
  const target = e.target as HTMLElement;
  if (
    target.closest(
      "input, textarea, select, [contenteditable], [role=dialog], [role=combobox], [role=listbox]",
    )
  )
    return;
  if (e.code.startsWith("Arrow")) {
    // Arrows belong to the control in focus, and move a selected piece as on the plan.
    const own = target === canvas.value || target === document.body;
    if (!own || editor.selectedFurniture.value) return;
  }
  e.preventDefault();
  e.stopPropagation();
  steering.press(e.code, performance.now(), e.shiftKey);
  steer();
}

/** Goes to a room: on foot when doors lead there, otherwise one is there at once. */
function goToRoom(target: Room) {
  const to = overlook(stops.value, target, middleOf(target));
  if (to && !goTo(to)) standIn(target);
}
// The room one is in counts as selected unless a piece is, so the panel and the room lists follow.
// The other way round, a room selected there or on the map is one to go to.
function selectOwnRoom() {
  if (room.value && selection.value?.kind !== "furniture")
    selection.value = { kind: "room", id: room.value.id };
}
watch(() => room.value?.id, selectOwnRoom);
watch(selection, (s) => {
  if (s?.kind === "furniture") return;
  const chosen = s?.kind === "room" && plan.value.rooms.find((r) => r.id === s.id);
  if (chosen && chosen !== room.value) goToRoom(chosen);
  else if (!chosen) selectOwnRoom();
});

/** No door leads out of this room, although there are others. */
const doorless = computed(
  () =>
    plan.value.rooms.length > 1 &&
    !stops.value.some((s) => s.room === room.value?.id && s.links.some((l) => l.opening)),
);
const hintClosed = ref(false);

/** Goes to the next stop in a direction, if there is one. */
function stepTowards(yaw: number) {
  const next = !walking.value && stop.value && stopTowards(stops.value, stop.value, yaw);
  if (next) goTo(next);
}

/** Radius of a marker on the floor, in metres. */
const MARKER = 0.17;
/** Space markers keep from the stage's edges, in pixels. */
const EDGE = 28;
const within = (v: number, max: number) => Math.min(max - EDGE, Math.max(EDGE, v));

interface Marker {
  target: TourStop;
  /** The room behind a door; undefined for spots in the same room. */
  name?: string;
  label: string;
  /** Out of view: shown at this edge instead of on the floor. */
  side?: "left" | "right";
  style: Record<string, string | number>;
}
/** The stops one can walk to from here: discs on the floor, or signs at the edge to turn to. */
const markers = computed<Marker[]>(() => {
  const here = stop.value;
  if (!here || walking.value) return [];
  placeCamera();
  const { width, height } = size.value;
  const slope = Math.tan((fov.value * Math.PI) / 360);
  const halfView = viewAngle.value / 2;
  const [dx, dy] = [here.position.x - position.value.x, here.position.y - position.value.y];
  const beside = Math.hypot(dx, dy) > 800;
  const ways = beside ? [{ to: here.id, via: [] }, ...here.links] : here.links;
  const placed = ways.flatMap((link) => {
    const target = stops.value.find((s) => s.id === link.to);
    const behind = plan.value.rooms.find((r) => r.id === target?.room);
    if (!target || !behind) return [];
    // A door's marker lies in the doorway: the spot behind it may be hidden by the wall.
    const [a, b] = [link.via[0], link.via.at(-1)];
    const at = a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : target.position;
    const aside = wrapAngle(headingTo(position.value, at) - gaze.value.yaw);
    const metres = Math.hypot(at.x - position.value.x, at.y - position.value.y) * M;
    const name = target.room === here.room ? undefined : behind.name;
    const label = name ? `Zu ${name}` : `Weiter, ${metres.toFixed(1).replace(".", ",")} m`;
    return [{ target, at, aside, metres, name, label }];
  });
  const inView = placed.filter((m) => Math.abs(m.aside) < halfView * 0.95);
  // What is out of view is signposted: every door, and other spots in the room if none shows.
  const stuck = inView.every((m) => m.name);
  const signed = placed
    .filter((m) => !inView.includes(m) && (m.name || stuck))
    .toSorted((m, n) => Math.abs(m.aside) - Math.abs(n.aside));

  const onFloor = inView.map(({ target, at, aside, metres, name, label }): Marker => {
    const p = new Vector3(at.x * M, 0, at.y * M);
    const distance = Math.hypot(metres, eyes.value);
    const close = -p.clone().applyMatrix4(camera.matrixWorldInverse).z < 0.3;
    p.project(camera);
    // Right in front of one's feet: at the lower edge, in the direction it lies.
    if (close) p.set(Math.tan(aside) / Math.tan(halfView), -1, 0);
    const across = Math.min(110, Math.max(24, (MARKER * height) / slope / distance));
    return {
      target,
      name,
      label,
      style: {
        left: `${within(((p.x + 1) / 2) * width, width)}px`,
        top: `${within(((1 - p.y) / 2) * height, height)}px`,
        zIndex: Math.max(1, 1000 - Math.round(distance * 10)),
        "--across": `${across}px`,
        // Seen at a slant, a disc is as flat as the view is shallow.
        "--deep": `${Math.max(9, (across * eyes.value) / distance)}px`,
      },
    };
  });
  const atEdge = (["left", "right"] as const).flatMap((side) =>
    signed
      .filter((m) => m.aside < 0 === (side === "left"))
      .map(({ target, name, label }, i): Marker => ({
        target,
        name: name ?? "Weiter",
        label,
        side,
        style: { [side]: 0, top: `calc(50% + ${i * 3}rem)` },
      })),
  );
  return [...onFloor, ...atEdge];
});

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

function draw(now: number) {
  if (!stage) return;
  advanceFreely(now);
  advance(now);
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
  camera.position.set(position.value.x * M, eyes.value, position.value.y * M);
  camera.lookAt(camera.position.clone().add(new Vector3(...gazeDirection(gaze.value))));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

watch([position, gaze, fov, size, eyes], () => stage?.requestDraw());
watch([plan, issues, marked], () => {
  built?.dispose();
  built = undefined;
  stage?.requestDraw();
});
// A changed plan can move the stops. One stays where one is and goes on from the nearest, unless
// a piece now stands there or the room is gone.
watch(plan, () => {
  const inside = plan.value.rooms.find((r) => containsPoint(r.outline, position.value));
  const nearest = nearestStop(stops.value, position.value, inside?.id);
  if (!nearest) return;
  halt();
  stopId.value = nearest.id;
  const blocked = plan.value.furniture.some((f) => containsPoint(footprint(f), position.value));
  if (blocked || !inside) position.value = nearest.position;
  stage?.requestDraw();
});

// --- pointer: drag to look, two fingers or the wheel to zoom, click to pick ---------------------
const pointers = new Map<number, { x: number; y: number }>();
/** Whether the press so far is a click: one pointer that hardly moved. */
let click: { x: number; y: number } | undefined;

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return;
  // The first finger of a touch: any others were lifted without the stage hearing of it.
  if (e.isPrimary) pointers.clear();
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  click = pointers.size === 1 ? { x: e.clientX, y: e.clientY } : undefined;
  // A finger on a marker or a sign belongs to it, until it turns out to look around or zoom.
  if (e.currentTarget === canvas.value || !click) takePointers();
}
/** From here on the pointers are the stage's, wherever they went down. */
function takePointers() {
  for (const id of pointers.keys()) canvas.value!.setPointerCapture(id);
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
  if (click) takePointers();
  click = undefined;
  gaze.value = dragGaze(gaze.value, e.clientX - from.x, e.clientY - from.y, {
    fov: fov.value,
    height: size.value.height,
  });
}
function onPointerUp(e: PointerEvent) {
  if (!pointers.delete(e.pointerId)) return;
  if (click && e.type === "pointerup" && e.currentTarget === canvas.value) pick(e);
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
  const first = ray.intersectObjects(built.targets(), false)[0];
  const hit = first?.object.userData as Hit | undefined;
  selection.value = hit?.kind === "furniture" ? { ...hit } : undefined;
  if (!first || !hit || hit.kind === "furniture" || !stop.value) return;

  const door = stop.value.links.find((l) => hit.kind === "opening" && l.opening === hit.id);
  const p = { x: first.point.x / M, y: first.point.z / M };
  const onFloor = hit.kind === "room" && first.point.y < 0.01;
  // Any free spot on the floor in sight will do, not only the marked ones.
  if (onFloor && clearLine(space.value, position.value, p))
    return follow([position.value, p], { toStop: false, turning: false });
  const target = door
    ? stops.value.find((s) => s.id === door.to)
    : onFloor && nearestStop(stops.value, p, hit.id);
  if (target && target !== stop.value) goTo(target);
  else if (!target) stepTowards(headingTo(position.value, p));
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === "+") zoomBy(1.25);
  else if (e.key === "-") zoomBy(1 / 1.25);
}

// --- life cycle ----------------------------------------------------------------------------------
onMounted(() => {
  const start = startRoom();
  if (start) standIn(start);
  selectOwnRoom();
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
    <template v-else>
      <button
        v-for="m in markers"
        :key="m.target.id"
        type="button"
        :class="m.side ? ['signpost', m.side] : 'marker'"
        :style="m.style"
        :aria-label="m.label"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @click="goTo(m.target, !!m.side)"
      >
        <span v-if="m.name" class="sign">{{ m.name }}</span>
        <i v-if="!m.side" />
      </button>
      <div class="where">
        <span v-if="room" class="caption">{{ room.name }}</span>
        <EditorTourPerson />
        <div v-if="doorless && !readonly && !hintClosed" class="hint">
          <p>Von hier führt noch keine Tür weiter. Andere Räume erreichst du über die Karte.</p>
          <div>
            <Button @click="tool = 'opening'">Tür einsetzen</Button>
            <Button @click="hintClosed = true">Ausblenden</Button>
          </div>
        </div>
      </div>
      <p v-if="!touch && !steeredOnce" class="keys">
        Gehen mit <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, umsehen durch Ziehen.
      </p>
      <EditorTourStick
        v-if="touch"
        class="stick"
        @push="
          (to) => {
            steering.push(to);
            steer();
          }
        "
      />
      <EditorTourMap
        v-if="plan.rooms.length > 1"
        class="map"
        :rooms="plan.rooms"
        :openings="plan.openings ?? []"
        :position="position"
        :yaw="gaze.yaw"
        :view="viewAngle"
        :current="room?.id"
        @go="(id) => (selection = { kind: 'room', id })"
      />
    </template>
  </div>
</template>

<style scoped>
.tour {
  position: absolute;
  inset: 0;
  overflow: hidden;
  /* Keeps the markers' order among themselves, below the stage's controls. */
  isolation: isolate;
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
/* Lies on the floor where it leads to; the sign of a door stands above it. */
.marker {
  position: absolute;
  display: grid;
  place-items: center;
  min-width: 2.75rem;
  min-height: 2.75rem;
  padding: 0;
  translate: -50% -50%;
  font: inherit;
  background: none;
  border: 0;
  cursor: pointer;
  touch-action: none;
}
.marker i {
  width: var(--across);
  height: var(--deep);
  background: var(--paper);
  border: 2px solid var(--ink);
  border-radius: 50%;
}
.marker:hover i {
  background: var(--ink);
}
.marker .sign {
  position: absolute;
  bottom: calc(50% + var(--deep) / 2 + 0.35rem);
}
.sign {
  padding: 0.2rem 0.5rem;
  white-space: nowrap;
  background: var(--paper);
  border: var(--rule-thin);
  font-size: 0.875rem;
  font-weight: 500;
}
/* A way out of view: a sign at the edge one has to turn to, pointed that way. */
.signpost {
  position: absolute;
  z-index: 1001;
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  max-width: 45%;
  padding: 0;
  font: inherit;
  background: none;
  border: 0;
  cursor: pointer;
  touch-action: none;
}
.signpost.right {
  flex-direction: row-reverse;
}
.signpost::before {
  content: "";
  width: 0.7rem;
  height: 1.25rem;
  background: var(--ink);
  clip-path: polygon(100% 0, 0 50%, 100% 100%);
}
.signpost.right::before {
  clip-path: polygon(0 0, 100% 50%, 0 100%);
}
.signpost .sign {
  overflow: hidden;
  text-overflow: ellipsis;
}
.signpost:hover .sign,
.marker:hover .sign {
  background: var(--ink);
  color: var(--paper);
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
.where {
  position: absolute;
  z-index: 1002;
  top: 1.25rem;
  left: 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  max-width: 45%;
  pointer-events: none;
}
.hint {
  width: 17rem;
  max-width: 100%;
  padding: 0.75rem;
  background: var(--paper);
  border: var(--rule-thin);
  font-size: 0.875rem;
  pointer-events: auto;
}
.hint p {
  margin: 0 0 0.6rem;
}
.hint div {
  display: flex;
  flex-wrap: wrap;
}
.hint :deep(.akaza-button) {
  margin: 0 -1px -1px 0;
  font-size: 0.875rem;
}
.map {
  position: absolute;
  z-index: 1002;
  left: 1.5rem;
  bottom: 1.25rem;
}
.stick {
  position: absolute;
  z-index: 1002;
  right: 1.5rem;
  /* Above the zoom group. */
  bottom: 4.75rem;
}
.keys {
  position: absolute;
  z-index: 1001;
  left: 50%;
  bottom: 1.25rem;
  translate: -50% 0;
  max-width: calc(100% - 33rem);
  margin: 0;
  padding: 0.4rem 0.75rem;
  background: var(--paper);
  border: var(--rule-thin);
  font-size: 0.875rem;
  pointer-events: none;
}
.keys kbd {
  display: inline-block;
  min-width: 1.4rem;
  margin-right: 0.2rem;
  border: var(--rule-thin);
  font: inherit;
  font-weight: 600;
  text-align: center;
}
.caption {
  max-width: 100%;
  padding: 0.3rem 0.6rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: var(--ink);
  color: var(--paper);
  font-size: 0.875rem;
  font-weight: 500;
}
@media (max-width: 1130px) {
  .where {
    top: 4rem;
    left: 0.75rem;
    max-width: 75%;
  }
  .stick {
    right: 0.75rem;
    bottom: 0.75rem;
  }
  .keys {
    display: none;
  }
  .map {
    left: 0.75rem;
    bottom: 0.75rem;
  }
}
</style>
