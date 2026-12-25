<script setup lang="ts">
import {
  area,
  containsPoint,
  doorSwing,
  footprint,
  outerWalls,
  panelCutouts,
  placeOpening,
  replaceOpening,
  roomEdge,
  planToUnderlay,
  snap,
  snapAngle,
  snapPoint,
  underlayToPlan,
  type FurnitureItem,
  type Opening,
  type Plan,
  type Point,
  type Room,
  planeOf,
  rectangleSides,
  movedWall,
} from "@zuhause/core";
import type { Box, SizeOnPiece } from "~/utils/measurements";

const editor = useEditor();
const { plan, viewport, tool, selection, issues, scan, view, showMeasurements } = editor;
const { underlay, measure } = scan;

/** New rooms snap to 10 cm and 45°, furniture and moved walls to 1 cm. Hold Alt to place freely. */
const ROOM_SNAP = 100;
const FURNITURE_SNAP = 10;
const WALL_SNAP = 10;
/** How far the pointer has to move before a click on a wall or opening becomes a drag. */
const DRAG_THRESHOLD_PX = 4;
/** Fingers waver: this far is still a tap. */
const TAP_PX = 10;
const CLOSE_DISTANCE_PX = 12;
/** A fingertip hides the corner it aims for. */
const CLOSE_DISTANCE_TOUCH_PX = 24;

const svg = ref<SVGSVGElement>();
const cursor = ref<Point>();
const draft = ref<Point[]>([]);
const dragging = ref<string>();
const touch = useTouch();
const phone = usePhone();
/** A wall or its length was tapped: the person wants to type it. */
const emit = defineEmits<{ measure: [edge: number] }>();

// --- sizing -------------------------------------------------------------------------
let observer: ResizeObserver | undefined;
/** On phones the panel comes back over part of the plan once a room is drawn: show the room again. */
let drawnRoom: string | undefined;
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (entry)
      editor.canvasSize.value = {
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      };
    if (drawnRoom) editor.fitRoom(drawnRoom);
    drawnRoom = undefined;
  });
  observer.observe(svg.value!);
  const rect = svg.value!.getBoundingClientRect();
  editor.canvasSize.value = { width: rect.width, height: rect.height };
  editor.fitView();
});
onBeforeUnmount(() => observer?.disconnect());

// --- coordinates ------------------------------------------------------------------
function screenPoint(e: { clientX: number; clientY: number }): Point {
  const rect = svg.value!.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}
const worldPoint = (e: PointerEvent | WheelEvent) => toWorld(viewport.value, screenPoint(e));
const screen = (p: Point) => toScreen(viewport.value, p);
const worldTransform = computed(
  () =>
    `translate(${viewport.value.offset.x} ${viewport.value.offset.y}) scale(${viewport.value.scale})`,
);
/** Hatch spacing stays 9 px on screen at any zoom. */
const hatch = computed(() => 9 / viewport.value.scale);

const grid = computed(() => {
  const size = gridStep(viewport.value.scale) * viewport.value.scale;
  const mod = (n: number) => ((n % size) + size) % size;
  return { size, x: mod(viewport.value.offset.x), y: mod(viewport.value.offset.y) };
});

// --- drawing helpers ----------------------------------------------------------------
const pointsAttr = (points: Point[]) => points.map((p) => `${p.x},${p.y}`).join(" ");

/** Footprint plus the two visible side faces of the height extrusion. */
function block(item: FurnitureItem) {
  const base = footprint(item);
  const o = item.dimensions.height * EXTRUSION;
  const top = base.map((p) => ({ x: p.x + o, y: p.y - o }));
  const faces = base.map((a, i) => {
    const b = base[(i + 1) % base.length]!;
    // The top sits up-right of the footprint, so the faces we see are the ones whose
    // outward normal points down or left, away from the extrusion.
    const nx = b.y - a.y;
    const ny = a.x - b.x;
    return { visible: nx - ny < 0, points: [a, b, top[(i + 1) % top.length]!, top[i]!] };
  });
  return {
    base: pointsAttr(base),
    top,
    faces: faces.filter((f) => f.visible).map((f) => pointsAttr(f.points)),
  };
}

/** Unshared wall stretches, drawn heavier so the apartment's shell reads as architecture. */
const shell = computed(() =>
  outerWalls(plan.value.rooms.map((r) => r.outline))
    .map((s) => `M${s.a.x} ${s.a.y}L${s.b.x} ${s.b.y}`)
    .join(""),
);

const blocks = computed(() =>
  plan.value.furniture.map((item) => ({
    item,
    ...block(item),
    invalid: issues.value.has(item.id),
    selected: selection.value?.kind === "furniture" && selection.value.id === item.id,
  })),
);

// --- doors and windows (screen space, so their symbols stay legible at any zoom) -------------
/** How far from a wall the pointer still reaches it, in pixels. */
const WALL_REACH_PX = 40;

const line = (p: Point, q: Point) => `M${p.x} ${p.y}L${q.x} ${q.y}`;

/** Plan symbol of a door or window: the gap in the wall, and the door with its swing. */
function openingSymbol(opening: Opening) {
  const placed = placeOpening(plan.value.rooms, opening);
  if (!placed) return undefined;
  const { inward, gap } = placed;
  const a = screen(placed.a);
  const b = screen(placed.b);
  const depth = gap * viewport.value.scale;
  /** A point `by` pixels into the room from `p`; negative values go through the wall. */
  const off = (p: Point, by: number) => ({ x: p.x + inward.x * by, y: p.y + inward.y * by });
  const [front, back] = [4, -depth - 4];
  const middle = -depth / 2;
  const swing = doorSwing(plan.value.rooms, opening);
  const leaf =
    swing &&
    (() => {
      const [hinge, open] = [screen(swing[0]!), screen(swing[1]!)];
      // Drawn over the room it opens into, in that room's ink.
      const centre = swing[Math.floor(swing.length / 2)]!;
      const index = plan.value.rooms.findIndex((r) => containsPoint(r.outline, centre));
      return {
        door: line(hinge, open),
        arc: pointsAttr(swing.slice(1).map(screen)),
        ink: index < 0 ? "var(--ink)" : roomPlane(planeOf(plan.value.rooms, index)).ink,
      };
    })();
  return {
    id: opening.id,
    gap: pointsAttr([off(a, front), off(b, front), off(b, back), off(a, back)]),
    jambs: line(off(a, front), off(a, back)) + line(off(b, front), off(b, back)),
    glass:
      opening.kind === "window"
        ? line(off(a, front), off(b, front)) +
          line(off(a, middle), off(b, middle)) +
          line(off(a, back), off(b, back))
        : undefined,
    leaf,
    reach: line(off(a, middle), off(b, middle)),
  };
}
const openingSymbols = computed(() =>
  (plan.value.openings ?? []).flatMap((o) => openingSymbol(o) ?? []),
);
/** What a click would place, drawn dashed. */
const newOpening = computed(() => {
  if (tool.value !== "opening" || !cursor.value || !worldFree.value || drag) return undefined;
  const opening = editor.newOpeningAt(worldFree.value, WALL_REACH_PX / viewport.value.scale);
  return opening && openingSymbol(opening);
});
const openingNote = ref<string>();

function addOpeningAt(e: PointerEvent) {
  const opening = editor.newOpeningAt(worldPoint(e), WALL_REACH_PX / viewport.value.scale);
  openingNote.value = opening
    ? undefined
    : `Hier passt nichts hin. ${touch.value ? "Tipp" : "Klick"} auf eine Wand, die lang genug und dort noch frei ist.`;
  if (opening) editor.createOpening(opening);
}

// --- walls of the selected room, to drag them -----------------------------------------------
/** How far the arrow on the moving wall reaches to either side. */
const ARROW_REACH = 26;

/** The wall that moves when the one being edited gets a new length. */
const movingWall = computed(() => {
  const [room, marked] = [editor.selectedRoom.value, editor.markedWall.value];
  return room && marked !== undefined ? movedWall(room, marked) : undefined;
});
/** The panel names the walls of any other shape than a rectangle by number, and so do the grips. */
const numbered = computed(
  () =>
    !!editor.selectedRoom.value &&
    !editor.readonly &&
    !rectangleSides(editor.selectedRoom.value.outline),
);
const walls = computed(() => {
  const room = editor.selectedRoom.value;
  if (!room || editor.readonly) return [];
  return room.outline.flatMap((_, index) => {
    const edge = roomEdge(room, index);
    if (!edge) return [];
    const [a, b] = [screen(edge.a), screen(edge.b)];
    // The grip goes where no door or window covers it: in the middle of the longest free stretch.
    const cutouts = panelCutouts(plan.value, edge);
    const starts = [0, ...cutouts.map((c) => c.to)];
    const ends = [...cutouts.map((c) => c.from), edge.length];
    const stretches = starts.map((from, i) => ({ from, to: ends[i]! }));
    const free = stretches.reduce((best, s) => (s.to - s.from > best.to - best.from ? s : best));
    const at = (free.from + free.to) / 2 / edge.length;
    // The two-headed arrow that comes closest to the way the wall moves.
    const angle = (Math.atan2(edge.inward.y, edge.inward.x) * 180) / Math.PI;
    const cursors = ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"];
    return {
      index,
      path: line(a, b),
      grip: { x: a.x + (b.x - a.x) * at, y: a.y + (b.y - a.y) * at },
      cursor: cursors[((Math.round(angle / 45) % 4) + 4) % 4],
      number: numbered.value ? index + 1 : undefined,
      size: numbered.value ? 18 : 10,
      arrow: movingWall.value === index ? angle : undefined,
    };
  });
});

/** How far a wall moves out of its room when the pointer goes from `start` to `to`. */
function wallShift(room: Room, index: number, start: Point, to: Point, exact: boolean): number {
  const { inward } = roomEdge(room, index)!;
  const by = (start.x - to.x) * inward.x + (start.y - to.y) * inward.y;
  if (exact) return Math.round(by);
  // Next to a right angle it is the neighbouring wall's length that snaps, as that gets measured.
  const next = roomEdge(room, (index + 1) % room.outline.length);
  const turn = next ? next.along.x * inward.x + next.along.y * inward.y : 0;
  if (!next || Math.abs(turn) < 0.999) return snap(by, WALL_SNAP);
  const sign = Math.sign(turn);
  return sign * (snap(next.length + sign * by, WALL_SNAP) - next.length);
}

// --- interaction ---------------------------------------------------------------------
type Drag =
  | { kind: "pan"; start: Point; offset: Point }
  | { kind: "furniture"; id: string; start: Point; origin: Point; before: Plan }
  | { kind: "opening"; opening: Opening; start: Point; moved: boolean; before: Plan }
  | { kind: "wall"; room: Room; index: number; start: Point; moved: boolean; before: Plan }
  | { kind: "underlay"; start: Point; origin: Point; before: Plan };
let drag: Drag | undefined;

function onWheel(e: WheelEvent) {
  e.preventDefault();
  viewport.value = zoomAt(
    viewport.value,
    screenPoint(e),
    Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)),
  );
}

/** Fingers on the plan, where they are on screen. Two of them move and zoom it. */
const fingers = new Map<number, Point>();
/**
 * What a tap does with the tool in hand. It waits for the finger to lift, because the first of two
 * fingers must not set a corner or a door.
 */
let tap: ((e: PointerEvent) => void) | undefined;
/** Does `action` at the pointer: right away with a mouse or pen, on lifting a finger. */
function onTap(e: PointerEvent, action: (e: PointerEvent) => void) {
  if (e.pointerType === "touch") tap = action;
  else action(e);
}
const twoFingers = () => [...fingers.values()].slice(0, 2) as [Point, Point];

/** A second finger: whatever the first one started is taken back. */
function startPinch() {
  tap = undefined;
  if (drag && drag.kind !== "pan") editor.preview(drag.before);
  drag = undefined;
  dragging.value = undefined;
  cursor.value = undefined;
}

function onPointerDown(e: PointerEvent) {
  svg.value!.setPointerCapture(e.pointerId);
  if (e.pointerType === "touch") {
    // The first finger of a touch: any others were lifted without the plan hearing of it.
    if (e.isPrimary) fingers.clear();
    fingers.set(e.pointerId, screenPoint(e));
    if (fingers.size > 1) return startPinch();
  }
  if (e.button === 1 || (e.button === 0 && e.shiftKey && tool.value !== "room")) return startPan(e);
  if (e.button !== 0) return;
  if (tool.value === "room") return onTap(e, addDraftPoint);
  if (tool.value === "measure") return onTap(e, addMeasurePoint);
  if (tool.value === "detect") return onTap(e, detectRoom);
  if (tool.value === "align" && underlay.value) {
    drag = {
      kind: "underlay",
      start: worldPoint(e),
      origin: underlay.value.origin,
      before: plan.value,
    };
    return;
  }

  const target = (e.target as Element).closest<SVGElement>("[data-kind]");
  const kind = target?.dataset.kind;
  const id = target?.dataset.id;
  if (e.pointerType === "touch" && tool.value !== "opening") {
    const own = id && selection.value?.kind === kind && selection.value?.id === id;
    const grip = kind === "wall" && (e.target as Element).closest("[data-grip]");
    // A finger moves only what is selected; anywhere else it moves the plan, and a tap selects.
    onTap(e, tapped(e, target));
    if (!grip && !(own && kind !== "room")) return startPan(e);
  }
  if (kind === "furniture" && id) {
    selection.value = { kind: "furniture", id };
    if (editor.readonly) return startPan(e);
    const item = plan.value.furniture.find((f) => f.id === id)!;
    drag = {
      kind: "furniture",
      id,
      start: worldPoint(e),
      origin: item.position,
      before: plan.value,
    };
    return;
  }
  if (kind === "opening" && id) {
    selection.value = { kind: "opening", id };
    if (editor.readonly) return startPan(e);
    const opening = plan.value.openings!.find((o) => o.id === id)!;
    drag = { kind: "opening", opening, start: screenPoint(e), moved: false, before: plan.value };
    return;
  }
  if (tool.value === "opening") return onTap(e, addOpeningAt);
  if (kind === "wall" && editor.selectedRoom.value) {
    drag = {
      kind: "wall",
      room: editor.selectedRoom.value,
      index: Number(target!.dataset.index),
      start: worldPoint(e),
      moved: false,
      before: plan.value,
    };
    return;
  }
  selection.value = kind === "room" && id ? { kind: "room", id } : undefined;
  startPan(e);
}

/** What a finger does that went down on `target` and lifts again without having moved. */
function tapped(down: PointerEvent, target: SVGElement | null) {
  const from = screenPoint(down);
  return (up: PointerEvent) => {
    const to = screenPoint(up);
    if (Math.hypot(to.x - from.x, to.y - from.y) > TAP_PX) return;
    const { kind, id, index } = target?.dataset ?? {};
    if (kind === "wall" || kind === "length") {
      if (phone.value) emit("measure", Number(index));
    } else if (!kind || !id) selection.value = undefined;
    else if (selection.value?.id !== id)
      selection.value = { kind: kind as "furniture" | "room" | "opening", id };
  };
}

function startPan(e: PointerEvent) {
  drag = { kind: "pan", start: screenPoint(e), offset: viewport.value.offset };
}

function draftTarget(e: PointerEvent): Point {
  const world = worldPoint(e);
  if (e.altKey) return world;
  const last = draft.value.at(-1);
  const p = snapPoint(world, ROOM_SNAP);
  return last ? snapAngle(last, p, 45) : p;
}

function onPointerMove(e: PointerEvent) {
  if (fingers.has(e.pointerId)) {
    const before = twoFingers();
    fingers.set(e.pointerId, screenPoint(e));
    if (fingers.size > 1) {
      viewport.value = pinch(viewport.value, before, twoFingers());
      return;
    }
  }
  cursor.value = draftTarget(e);
  worldFree.value = worldPoint(e);
  if (!drag) return;
  if (drag.kind === "pan") {
    const p = screenPoint(e);
    viewport.value = {
      ...viewport.value,
      offset: { x: drag.offset.x + p.x - drag.start.x, y: drag.offset.y + p.y - drag.start.y },
    };
    return;
  }
  const world = worldPoint(e);
  if (drag.kind === "opening") {
    const p = screenPoint(e);
    // A click must not shift it: it only follows once the pointer has clearly moved.
    drag.moved ||= Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > DRAG_THRESHOLD_PX;
    const next = drag.moved && editor.openingAt(drag.opening, world, 100 / viewport.value.scale);
    if (!next) return;
    drag.opening = next;
    editor.preview(replaceOpening(plan.value, next));
    return;
  }
  if (drag.kind === "wall") {
    const distance = Math.hypot(world.x - drag.start.x, world.y - drag.start.y);
    drag.moved ||= distance * viewport.value.scale > DRAG_THRESHOLD_PX;
    if (!drag.moved) return;
    const by = wallShift(drag.room, drag.index, drag.start, world, e.altKey);
    editor.dragWall(drag.before, drag.room.id, drag.index, by);
    return;
  }
  const moved = {
    x: drag.origin.x + world.x - drag.start.x,
    y: drag.origin.y + world.y - drag.start.y,
  };
  if (drag.kind === "underlay") {
    if (!underlay.value) return;
    const origin = { x: Math.round(moved.x), y: Math.round(moved.y) };
    editor.preview({ ...plan.value, underlay: { ...underlay.value, origin } });
    return;
  }
  const position = e.altKey ? moved : snapPoint(moved, FURNITURE_SNAP);
  const id = drag.id;
  dragging.value = id;
  editor.preview({
    ...plan.value,
    furniture: plan.value.furniture.map((f) => (f.id === id ? { ...f, position } : f)),
  });
}

function onPointerUp(e: PointerEvent) {
  const pinched = fingers.size > 1;
  fingers.delete(e.pointerId);
  if (pinched) {
    // The finger that stays goes on moving the plan.
    const [left] = fingers.values();
    if (left && fingers.size === 1)
      drag = { kind: "pan", start: left, offset: viewport.value.offset };
    return;
  }
  if (e.type === "pointerup") tap?.(e);
  tap = undefined;
  if (drag && drag.kind !== "pan") editor.commitFrom(drag.before);
  drag = undefined;
  dragging.value = undefined;
}

// --- room drawing --------------------------------------------------------------------
function addDraftPoint(e: PointerEvent) {
  const p = draftTarget(e);
  const first = draft.value[0];
  if (first && draft.value.length >= 3) {
    const a = screen(first);
    const b = screen(p);
    if (Math.hypot(a.x - b.x, a.y - b.y) <= CLOSE_DISTANCE_PX) return finishRoom();
    // Where the finger was counts too: snapping to 45° may have moved the corner away.
    const at = screenPoint(e);
    if (e.pointerType === "touch" && Math.hypot(a.x - at.x, a.y - at.y) <= CLOSE_DISTANCE_TOUCH_PX)
      return finishRoom();
  }
  const last = draft.value.at(-1);
  if (last && last.x === p.x && last.y === p.y) return;
  draft.value = [...draft.value, { x: Math.round(p.x), y: Math.round(p.y) }];
}

const closable = computed(() => draft.value.length >= 3 && area(draft.value) > 0);
function finishRoom() {
  if (closable.value) {
    const room = editor.createRoom(draft.value);
    if (phone.value) drawnRoom = room.id;
  }
  draft.value = [];
}

const removeCorner = () => (draft.value = draft.value.slice(0, -1));

watch(tool, (t) => t !== "room" && (draft.value = []));

const drawHint = computed(() => {
  const step = Math.min(draft.value.length, 3);
  if (touch.value)
    return [
      "Tipp die erste Ecke des Raums an.",
      "Tipp die nächste Ecke an.",
      "Tipp die nächste Ecke an.",
      "Tipp die nächste Ecke an. Ist es die letzte, wähl „Raum schließen“.",
    ][step];
  return [
    "Klick die erste Ecke des Raums.",
    "Klick die nächste Ecke.",
    "Klick die nächste Ecke.",
    "Klick die erste Ecke oder drück Enter, um den Raum zu schließen.",
  ][step];
});

// --- floor plan scan ----------------------------------------------------------------------
/** The scan in plan coordinates, for the <image> under the rooms. */
const underlayBox = computed(() => {
  const u = underlay.value;
  return (
    u && { x: u.origin.x, y: u.origin.y, width: u.width * u.mmPerPx, height: u.height * u.mmPerPx }
  );
});

/** Picks the ends of a known length; a third click starts a new measurement. */
function addMeasurePoint(e: PointerEvent) {
  const u = underlay.value;
  if (!u) return;
  const p = planToUnderlay(u, worldPoint(e));
  measure.value = measure.value.length >= 2 ? [p] : [...measure.value, p];
}

const measureLine = computed(() => {
  const u = underlay.value;
  if (!u || tool.value !== "measure") return undefined;
  const ends = measure.value.map((p) => underlayToPlan(u, p));
  const live = ends.length === 1 && cursor.value ? [ends[0]!, worldFree.value!] : [];
  return { ends, placed: ends.length === 2 ? pointsAttr(ends) : "", live: pointsAttr(live) };
});
/** The pointer without snapping: measuring and recognising work on the image, not the grid. */
const worldFree = ref<Point>();

const tapInto = computed(() => (touch.value ? "Tipp in" : "Klick in"));

async function detectRoom(e: PointerEvent) {
  const world = worldPoint(e);
  const existing = plan.value.rooms.find((r) => containsPoint(r.outline, world));
  if (existing) {
    scan.note.value = `Hier liegt schon „${existing.name}“. ${tapInto.value} einen anderen Raum.`;
    return;
  }
  scan.note.value = undefined;
  const result = await scan.recognise(world);
  if (result.ok) {
    const room = editor.createRoom(result.outline, true);
    const sqm = (area(room.outline) / 1e6).toFixed(1).replace(".", ",");
    scan.note.value = `„${room.name}“ erkannt, ${sqm} m². Passt die Form nicht, nimm sie mit ${touch.value ? "„Rückgängig“" : "⌘Z"} zurück.`;
    return;
  }
  scan.note.value = {
    "on-wall": `Da ist eine Wand. ${tapInto.value} die freie Fläche des Raums.`,
    open: "Um diese Stelle ist kein geschlossener Raum zu erkennen. Zeichne ihn mit „Raum zeichnen“ nach.",
    "too-small": `Die Fläche ist kleiner als 1 m², vermutlich ein Möbel oder eine Beschriftung. ${tapInto.value} die freie Fläche des Raums.`,
    outside: touch.value ? "Tipp auf die Vorlage." : "Klick auf die Vorlage.",
    failed:
      "Die Vorlage konnte nicht ausgewertet werden. Zeichne den Raum mit „Raum zeichnen“ nach.",
  }[result.reason];
}
watch(tool, () => (scan.note.value = openingNote.value = undefined));

const scanHint = computed(() => {
  if (tool.value === "measure")
    return {
      text: [
        touch.value
          ? "Tipp den Anfang einer Strecke an, deren Länge du kennst, zum Beispiel einer bemaßten Wand."
          : "Klick den Anfang einer Strecke, deren Länge du kennst, zum Beispiel einer bemaßten Wand.",
        touch.value ? "Tipp das Ende der Strecke an." : "Klick das Ende der Strecke.",
        "Gib ein, wie lang die Strecke ist.",
      ][Math.min(measure.value.length, 2)],
      aside: "Esc bricht ab",
    };
  if (tool.value === "detect")
    return scan.analysing.value
      ? { text: "Die Vorlage wird ausgewertet …" }
      : {
          text: scan.note.value ?? `${tapInto.value} einen Raum auf der Vorlage.`,
          aside: scan.note.value ? undefined : "Esc beendet",
        };
  if (tool.value === "align")
    return { text: "Zieh die Vorlage an ihren Platz.", aside: "Esc beendet" };
  return undefined;
});

// --- keyboard ------------------------------------------------------------------------
function onKeyDown(e: KeyboardEvent) {
  if (
    (e.target as HTMLElement).closest("input, textarea, select, [contenteditable], [role='dialog']")
  )
    return;
  const mod = e.metaKey || e.ctrlKey;
  const key = e.key.toLowerCase();
  if (mod && key === "z") {
    e.preventDefault();
    return e.shiftKey ? editor.redo() : editor.undo();
  }
  if (mod && key === "y") {
    e.preventDefault();
    return editor.redo();
  }
  if (tool.value === "room") {
    if (e.key === "Enter") return finishRoom();
    if (e.key === "Escape")
      return draft.value.length ? (draft.value = []) : (tool.value = "select");
    if (e.key === "Backspace") return removeCorner();
    return;
  }
  if (tool.value === "measure" && measure.value.length && e.key === "Escape")
    return (measure.value = []);
  if (tool.value === "measure" && e.key === "Backspace")
    return (measure.value = measure.value.slice(0, -1));
  if ((tool.value === "opening" || SCAN_TOOLS.includes(tool.value)) && e.key === "Escape")
    return (tool.value = "select");
  if (e.key === "Escape") return (selection.value = undefined);
  if (editor.readonly) return;
  // On the tour the room one stands in is always selected; the key must not tear it down.
  const touring = view.value === "tour" && selection.value?.kind === "room";
  if (e.key === "Delete" || e.key === "Backspace")
    return touring ? undefined : editor.deleteSelected();
  if (key === "r" && !mod) return editor.rotateSelected(e.shiftKey ? -90 : 90);
  if (key === "d" && !mod) return (tool.value = "room");
  if (key === "t" && !mod) return (tool.value = "opening");
  if (key === "m" && !mod) {
    // Keep the letter out of the name field the tool focuses.
    e.preventDefault();
    return (tool.value = "furniture");
  }

  const item = editor.selectedFurniture.value;
  const opening = editor.selectedOpening.value;
  const arrows: Record<string, Point> = {
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
  };
  const dir = arrows[e.key];
  const step = e.shiftKey ? 100 : 10;
  if (opening && dir) {
    e.preventDefault();
    const room = plan.value.rooms.find((r) => r.id === opening.room);
    const along = room && roomEdge(room, opening.edge)?.along;
    // Doors and windows only move along their wall.
    const by = along ? Math.round(along.x * dir.x + along.y * dir.y) * step : 0;
    if (by) editor.changeOpening(opening.id, { at: Math.max(0, opening.at + by) });
    return;
  }
  if (item && dir) {
    e.preventDefault();
    editor.changeFurniture(item.id, {
      position: { x: item.position.x + dir.x * step, y: item.position.y + dir.y * step },
    });
  }
}
onMounted(() => window.addEventListener("keydown", onKeyDown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeyDown));

// --- labels (screen space, so text keeps its size when zooming) -----------------------
/** Approximate label box in screen pixels: two lines, name in 17 px semibold. */
const labelBox = (name: string) => ({ w: Math.max(name.length * 9.5, 64) + 12, h: 46 });

/** Screen box of every piece including its extrusion, for keeping labels off furniture. */
const pieceBoxes = computed(() => [
  ...plan.value.furniture.map((item) => {
    const pts = footprint(item).map(screen);
    const o = item.dimensions.height * EXTRUSION * viewport.value.scale;
    return {
      id: item.id,
      minX: Math.min(...pts.map((p) => p.x)),
      maxX: Math.max(...pts.map((p) => p.x)) + o,
      minY: Math.min(...pts.map((p) => p.y)) - o,
      maxY: Math.max(...pts.map((p) => p.y)),
    };
  }),
  // Door swings are kept clear of labels like furniture.
  ...(plan.value.openings ?? []).flatMap((o) => {
    const pts = doorSwing(plan.value.rooms, o)?.map(screen);
    if (!pts) return [];
    const [xs, ys] = [pts.map((p) => p.x), pts.map((p) => p.y)];
    return {
      id: o.id,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    };
  }),
]);
/** True when the screen box centred on (cx, cy) touches no piece (other than `except`). */
const free = (cx: number, cy: number, box: { w: number; h: number }, except?: string) =>
  pieceBoxes.value.every(
    (p) =>
      p.id === except ||
      cx + box.w / 2 < p.minX ||
      cx - box.w / 2 > p.maxX ||
      cy + box.h / 2 < p.minY ||
      cy - box.h / 2 > p.maxY,
  );
const insideRoom = (outline: Point[], p: Point) =>
  containsPoint(outline, toWorld(viewport.value, p));

const boxAt = ({ x, y }: Point, { w, h }: { w: number; h: number }): Box => ({ x, y, w, h });

/** The scale bar's corner, bottom left: no measurement goes under it. */
const scaleBarBox = computed<Box>(() => ({
  x: 80,
  y: editor.canvasSize.value.height - 22,
  w: 160,
  h: 44,
}));

interface EdgeLabel {
  at: Point;
  box: { w: number; h: number };
  text: string;
  ink: string;
  angle?: number;
  /** Set for the walls of the selected room, whose lengths can be typed. */
  edge?: number;
}

/**
 * The length of a wall or a stretch of it, set just inside the room in the plane's own ink. `along`
 * is where on the stretch it stands, from 0 to 1.
 */
function edgeLabel(room: Room, a: Point, b: Point, along = 0.5) {
  const ink = roomPlane(planeOf(plan.value.rooms, plan.value.rooms.indexOf(room))).ink;
  const sa = screen(a);
  const sb = screen(b);
  const len = Math.hypot(sb.x - sa.x, sb.y - sa.y) || 1;
  const n = { x: -(sb.y - sa.y) / len, y: (sb.x - sa.x) / len };
  const mid = { x: sa.x + (sb.x - sa.x) * along, y: sa.y + (sb.y - sa.y) * along };
  const text = formatLength(Math.hypot(b.x - a.x, b.y - a.y));
  const box = { w: text.length * 8 + 4, h: 16 };
  // Clear the wall by half the label's extent across it, plus a gap. A number needs more of it.
  const wider = numbered.value && room === editor.selectedRoom.value ? 4 : 0;
  const gap = wider + Math.abs(n.x) * (box.w / 2 + 8) + Math.abs(n.y) * (box.h / 2 + 6);
  const inward = { x: mid.x + n.x * gap, y: mid.y + n.y * gap };
  const at = insideRoom(room.outline, inward)
    ? inward
    : { x: mid.x - n.x * gap, y: mid.y - n.y * gap };
  /** Share of the wall's length the text takes up along it. */
  const extent = Math.abs(n.y) * box.w + Math.abs(n.x) * box.h;
  return { at, box, text, ink, length: len, extent, mid, outward: at === inward ? -1 : 1, n };
}

/** The whole box centred on `p` lies inside the outline, or outside every room without one. */
function boxWithin(outline: Point[] | undefined, p: Point, box: { w: number; h: number }) {
  return [-1, 0, 1].every((sx) =>
    [-1, 0, 1].every((sy) => {
      const corner = { x: p.x + (sx * box.w) / 2, y: p.y + (sy * box.h) / 2 };
      return outline
        ? insideRoom(outline, corner)
        : !plan.value.rooms.some((r) => insideRoom(r.outline, corner));
    }),
  );
}

/** Where on a wall its length is tried, from the middle outwards. */
const ALONG_WALL = [0.5, 0.35, 0.65, 0.2, 0.8];

/**
 * The lengths of the walls of `rooms`: inside the room where furniture leaves space, otherwise in front of
 * the apartment along the wall. `taken` are labels already there.
 */
function placedEdgeLabels(
  rooms: readonly Room[],
  taken: EdgeLabel[] = [],
  measured: (room: Room, edge: number) => boolean = () => false,
) {
  const labels = [...taken];
  const grips = walls.value.map(({ grip, size, arrow }) => {
    const side = arrow === undefined ? size : 2 * ARROW_REACH;
    return boxAt(grip, { w: side, h: side });
  });
  const clear = (at: Point, box: { w: number; h: number }) =>
    free(at.x, at.y, box) &&
    !boxesOverlap(scaleBarBox.value, boxAt(at, box)) &&
    grips.every((grip) => !boxesOverlap(grip, boxAt(at, box))) &&
    labels.every((l) => !boxesOverlap(boxAt(l.at, l.box), boxAt(at, box)));
  for (const room of rooms)
    room.outline.forEach((a, edge) => {
      if (measured(room, edge)) return;
      const b = room.outline[(edge + 1) % room.outline.length]!;
      const tries = ALONG_WALL.map((along) => edgeLabel(room, a, b, along));
      const inside = tries.find(
        (l) => l.length >= l.extent && boxWithin(room.outline, l.at, l.box) && clear(l.at, l.box),
      );
      const own = room === editor.selectedRoom.value ? { edge } : {};
      if (inside) return labels.push({ ...inside, ...own });
      const angle = uprightAngle((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
      for (const { text, box: flat, length, mid, n, outward } of tries) {
        const box = turnedSize(flat, angle);
        // Clear of the heavy outer wall.
        const by = outward * (flat.h / 2 + 7);
        const at = { x: mid.x + n.x * by, y: mid.y + n.y * by };
        if (length >= flat.w && boxWithin(undefined, at, box) && clear(at, box))
          return labels.push({ at, box, text, angle, ink: "var(--ink)", ...own });
      }
    });
  return labels;
}

/**
 * Wall lengths of the selected room, or the wall left and right of the selected door or window;
 * with measurements switched on those of every other wall as well.
 */
const edgeLabels = computed<EdgeLabel[]>(() => {
  const opening = editor.selectedOpening.value;
  const room = editor.selectedRoom.value ?? (opening && editor.focusRoom.value);
  const all = showMeasurements.value;
  const placed = opening && placeOpening(plan.value.rooms, opening);
  if (room && placed) {
    const corner = (i: number) => room.outline[i % room.outline.length]!;
    // Next to an opening a label is left out where the stretch or furniture leaves no space.
    const beside = [
      edgeLabel(room, corner(opening.edge), placed.a),
      edgeLabel(room, placed.b, corner(opening.edge + 1)),
    ].filter((l) => l.length > l.box.w && free(l.at.x, l.at.y, l.box, opening.id));
    return all
      ? placedEdgeLabels(plan.value.rooms, beside, (r, edge) => r === room && edge === opening.edge)
      : beside;
  }
  // The selected room's come first: they get the best places.
  const others = all ? plan.value.rooms.filter((r) => r !== room) : [];
  // The arrow stands where the moving wall has its label.
  return placedEdgeLabels(
    room ? [room, ...others] : others,
    [],
    (r, edge) => r === room && edge === movingWall.value,
  );
});

const roomLabels = computed(() => {
  const v = viewport.value;

  return plan.value.rooms.flatMap((room, index) => {
    const pts = room.outline.map(screen);
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const box = labelBox(room.name);
    const inset = { x: box.w / 2 + 10, y: box.h / 2 + 8 };
    const candidates: Point[] = [
      { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
      { x: (minX + maxX) / 2, y: maxY - inset.y },
      { x: (minX + maxX) / 2, y: minY + inset.y },
      { x: minX + inset.x, y: maxY - inset.y },
      { x: maxX - inset.x, y: maxY - inset.y },
      { x: minX + inset.x, y: minY + inset.y },
      { x: maxX - inset.x, y: minY + inset.y },
      // Furniture and door swings in all the usual spots: try the rest of the room.
      ...[0.5, 0.3, 0.7, 0.15, 0.85].flatMap((fy) =>
        [0.5, 0.3, 0.7, 0.15, 0.85].map((fx) => ({
          x: minX + inset.x + (maxX - minX - 2 * inset.x) * fx,
          y: minY + inset.y + (maxY - minY - 2 * inset.y) * fy,
        })),
      ),
    ];
    // The whole label has to be inside: in an L-shaped room its middle alone is not enough.
    const inside = (p: Point) =>
      [-1, 1].every((sx) =>
        [-1, 1].every((sy) =>
          containsPoint(
            room.outline,
            toWorld(v, { x: p.x + (sx * box.w) / 2, y: p.y + (sy * box.h) / 2 }),
          ),
        ),
      );
    // No free spot (small room at this zoom): leave the label out rather than cover furniture;
    // the room is still named in the room list and the room switcher.
    const clearOfWalls = (c: Point) =>
      edgeLabels.value.every(
        (e) =>
          Math.abs(c.x - e.at.x) > (box.w + e.box.w) / 2 ||
          Math.abs(c.y - e.at.y) > (box.h + e.box.h) / 2,
      );
    const width = widthLine.value;
    const clearOfWidth = (c: Point) =>
      !width ||
      !boxesOverlap(boxAt(c, box), {
        x: (width.x1 + width.x2) / 2,
        y: (width.y + width.textY) / 2,
        w: Math.max(width.x2 - width.x1, width.text.length * 8.5 + 8),
        h: 34,
      });
    const at = candidates.find(
      (c) => inside(c) && free(c.x, c.y, box) && clearOfWalls(c) && clearOfWidth(c),
    );
    if (!at) return [];
    return [
      {
        id: room.id,
        name: room.name,
        area: `${(area(room.outline) / 1e6).toFixed(1).replace(".", ",")} m²`,
        at,
        ink: roomPlane(planeOf(plan.value.rooms, index)).ink,
      },
    ];
  });
});

/**
 * The size of every piece while measurements are shown: on the piece along its width, or beside it
 * in the same room where the piece is too small. Without a free spot it is left out.
 */
const pieceSizes = computed(() => {
  if (!showMeasurements.value) return { labels: [], missing: 0 };
  const { scale } = viewport.value;
  const taken: Box[] = [
    scaleBarBox.value,
    ...edgeLabels.value.map((l) => boxAt(l.at, l.box)),
    ...roomLabels.value.map((l) => boxAt(l.at, labelBox(l.name))),
  ];
  const clear = (box: Box) => taken.every((t) => !boxesOverlap(t, box));
  const labels: { id: string; at: Point; lines: string[]; angle: number; ink: string }[] = [];
  let missing = 0;

  const shapes = blocks.value.map((b) => [footprint(b.item), b.top]);
  const placed = new Set<string>();
  blocks.value.forEach(({ item, top }, index) => {
    const middle = screen({ x: (top[0]!.x + top[2]!.x) / 2, y: (top[0]!.y + top[2]!.y) / 2 });
    const outline = plan.value.rooms.find((r) => containsPoint(r.outline, item.position))?.outline;
    // Pieces drawn later may cover part of this one, and its top may lean over a wall.
    const covered = (at: Point, { w, h, angle }: SizeOnPiece) => {
      const rad = (angle * Math.PI) / 180;
      return [-0.5, 0, 0.5].some((fx) =>
        [-0.5, 0, 0.5].some((fy) => {
          const [x, y] = [fx * w, fy * h];
          const p = toWorld(viewport.value, {
            x: at.x + x * Math.cos(rad) - y * Math.sin(rad),
            y: at.y + x * Math.sin(rad) + y * Math.cos(rad),
          });
          if (outline && !containsPoint(outline, p)) return true;
          return shapes.slice(index + 1).some((s) => s.some((shape) => containsPoint(shape, p)));
        }),
      );
    };
    for (const size of sizesOnPiece(item, scale))
      for (const spot of size.spots) {
        const at = { x: middle.x + spot.x, y: middle.y + spot.y };
        const box = boxAt(at, turnedSize(size, size.angle));
        if (covered(at, size) || !clear(box)) continue;
        taken.push(box);
        placed.add(item.id);
        labels.push({ id: item.id, at, lines: size.lines, angle: size.angle, ink: "var(--ink)" });
        return;
      }
  });

  // Only then beside: sizes on the pieces have just one place to be.
  for (const { item } of blocks.value) {
    if (placed.has(item.id)) continue;
    const own = pieceBoxes.value.find((p) => p.id === item.id)!;
    const roomIndex = plan.value.rooms.findIndex((r) => containsPoint(r.outline, item.position));
    const spot = sizeTexts(item.dimensions)
      .flatMap((lines) => {
        const { w, h } = textSize(lines);
        const [cx, cy] = [(own.minX + own.maxX) / 2, (own.minY + own.maxY) / 2];
        return [
          { x: cx, y: own.maxY + h / 2 + 3 },
          { x: cx, y: own.minY - h / 2 - 3 },
          { x: own.maxX + w / 2 + 3, y: cy },
          { x: own.minX - w / 2 - 3, y: cy },
        ].map((at) => ({ at, lines, box: { ...at, w, h } }));
      })
      .find(
        ({ at, box }) =>
          boxWithin(plan.value.rooms[roomIndex]?.outline, at, box) &&
          free(at.x, at.y, box) &&
          clear(box),
      );
    if (spot) {
      taken.push(spot.box);
      const ink =
        roomIndex < 0 ? "var(--ink)" : roomPlane(planeOf(plan.value.rooms, roomIndex)).ink;
      labels.push({ id: item.id, at: spot.at, lines: spot.lines, angle: 0, ink });
      continue;
    }
    const at = screen(item.position);
    const { width, height } = editor.canvasSize.value;
    if (at.x >= 0 && at.y >= 0 && at.x <= width && at.y <= height) missing++;
  }
  return { labels, missing };
});
const missingNote = computed(() => missingSizesNote(pieceSizes.value.missing));

/**
 * Width of the selected piece as a dimension line, below its footprint or above its block,
 * whichever stays inside the piece's own room and clear of other furniture. None fits: no line.
 */
const widthLine = computed(() => {
  const item = editor.selectedFurniture.value;
  // With all measurements shown the piece already carries its size.
  if (!item || item.rotation % 90 !== 0 || showMeasurements.value) return undefined;
  const roomIndex = plan.value.rooms.findIndex((r) => containsPoint(r.outline, item.position));
  const room = plan.value.rooms[roomIndex];
  if (!room) return undefined;
  const quarter = (item.rotation / 90) % 2 === 1;
  const w = quarter ? item.dimensions.depth : item.dimensions.width;
  const d = quarter ? item.dimensions.width : item.dimensions.depth;
  const topLeft = screen({ x: item.position.x - w / 2, y: item.position.y - d / 2 });
  const bottomRight = screen({ x: item.position.x + w / 2, y: item.position.y + d / 2 });
  const o = item.dimensions.height * EXTRUSION * viewport.value.scale;
  const text = `${mmToCm(item.dimensions.width)} cm`;
  const x1 = topLeft.x;
  const x2 = bottomRight.x;
  const cx = (x1 + x2) / 2;
  const label = { w: text.length * 8.5 + 8, h: 18 };
  const candidates = [
    { y: bottomRight.y + 14, textY: bottomRight.y + 30 },
    { y: topLeft.y - o - 14, textY: topLeft.y - o - 30 },
  ];
  const fits = (c: { y: number; textY: number }) =>
    [
      { x: x1, y: c.y },
      { x: x2, y: c.y },
      { x: cx - label.w / 2, y: c.textY },
      { x: cx + label.w / 2, y: c.textY },
    ].every((p) => insideRoom(room.outline, p)) &&
    free(cx, (c.y + c.textY) / 2, { w: Math.max(x2 - x1, label.w), h: 30 }, item.id);
  const at = candidates.find(fits);
  return at && { x1, x2, ...at, text, ink: roomPlane(planeOf(plan.value.rooms, roomIndex)).ink };
});

const draftPreview = computed(() => {
  const last = draft.value.at(-1);
  const live = last && cursor.value && tool.value === "room" ? [last, cursor.value] : [];
  const segment =
    last && cursor.value
      ? {
          at: screen({ x: (last.x + cursor.value.x) / 2, y: (last.y + cursor.value.y) / 2 }),
          text: formatLength(Math.hypot(cursor.value.x - last.x, cursor.value.y - last.y)),
        }
      : undefined;
  return { placed: pointsAttr(draft.value), live: pointsAttr(live), segment };
});

const isSelectedRoom = (id: string) =>
  selection.value?.kind === "room" && selection.value.id === id;
</script>

<template>
  <svg
    ref="svg"
    class="canvas"
    :class="`tool-${tool}`"
    role="application"
    aria-label="Grundriss"
    @wheel="onWheel"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @touchend.prevent
    @pointerleave="cursor = undefined"
    @dblclick="tool === 'room' && finishRoom()"
  >
    <defs>
      <pattern
        id="grid"
        :width="grid.size"
        :height="grid.size"
        :x="grid.x"
        :y="grid.y"
        patternUnits="userSpaceOnUse"
      >
        <path :d="`M ${grid.size} 0 L 0 0 0 ${grid.size}`" class="grid-line" />
      </pattern>
      <pattern
        id="collision-hatch"
        :width="hatch"
        :height="hatch"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <line x1="0" y1="0" x2="0" :y2="hatch" class="hatch-line" />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#grid)" />

    <g :transform="worldTransform">
      <template v-if="underlayBox && scan.visible.value">
        <image
          v-if="scan.imageUrl.value"
          :href="scan.imageUrl.value"
          v-bind="underlayBox"
          preserveAspectRatio="none"
          class="underlay"
          :style="{ opacity: scan.opacity.value }"
        />
        <!-- Line form for state: a dashed frame while the scale is still a guess. -->
        <rect
          v-if="!underlay!.calibrated || tool === 'align'"
          v-bind="underlayBox"
          class="underlay-frame"
          :class="{ provisional: !underlay!.calibrated }"
        />
      </template>
      <polygon
        v-for="(room, index) in plan.rooms"
        :key="room.id"
        :points="pointsAttr(room.outline)"
        class="room"
        :class="{ selected: isSelectedRoom(room.id) }"
        :style="{ fill: roomPlane(planeOf(plan.rooms, index)).fill }"
        data-kind="room"
        :data-id="room.id"
      />

      <g
        v-for="b in blocks"
        :key="b.item.id"
        class="piece"
        :class="{ invalid: b.invalid, selected: b.selected, moving: dragging === b.item.id }"
        :style="blockColors(b.item.color)"
        data-kind="furniture"
        :data-id="b.item.id"
      >
        <polygon v-for="(face, i) in b.faces" :key="i" :points="face" class="side" />
        <polygon :points="pointsAttr(b.top)" class="top" />
        <polygon v-if="b.invalid" :points="pointsAttr(b.top)" class="top-hatch" />
        <polygon v-if="b.invalid" :points="pointsAttr(b.top)" class="top-double" />
        <polygon :points="b.base" class="base" />
      </g>

      <!-- Walls go over the furniture blocks: an extruded top may lean past a wall, but the wall
           line stays unbroken, so the room outline always reads as the truth. -->
      <polygon
        v-for="room in plan.rooms"
        :key="`wall-${room.id}`"
        :points="pointsAttr(room.outline)"
        class="walls"
        :class="{ selected: isSelectedRoom(room.id) }"
      />
      <path v-if="shell" :d="shell" class="shell" />

      <polyline v-if="draft.length > 1" :points="draftPreview.placed" class="draft" />
      <polyline v-if="draftPreview.live" :points="draftPreview.live" class="draft live" />
      <template v-if="measureLine">
        <polyline v-if="measureLine.placed" :points="measureLine.placed" class="measure" />
        <polyline v-if="measureLine.live" :points="measureLine.live" class="measure live" />
        <circle
          v-for="(p, i) in measureLine.ends"
          :key="`m${i}`"
          :cx="p.x"
          :cy="p.y"
          :r="5 / viewport.scale"
          class="draft-point first"
        />
      </template>
      <circle
        v-for="(p, i) in draft"
        :key="i"
        :cx="p.x"
        :cy="p.y"
        :r="(i === 0 ? 7 : 4) / viewport.scale"
        class="draft-point"
        :class="{ first: i === 0 }"
      />
    </g>

    <g v-if="phone && tool === 'select' && !editor.readonly">
      <template v-for="(label, i) in edgeLabels" :key="i">
        <rect
          v-if="label.edge !== undefined"
          :x="label.at.x - label.box.w / 2 - 8"
          :y="label.at.y - label.box.h / 2 - 12"
          :width="label.box.w + 16"
          :height="label.box.h + 24"
          class="length"
          data-kind="length"
          :data-index="label.edge"
        />
      </template>
    </g>
    <!-- Under doors and windows, so those stay the first to be grabbed. -->
    <g v-if="tool === 'select'" class="wall-grips">
      <g
        v-for="wall in walls"
        :key="wall.index"
        :style="{ cursor: wall.cursor }"
        data-kind="wall"
        :data-index="wall.index"
      >
        <path :d="wall.path" class="reach" />
        <path v-if="editor.markedWall.value === wall.index" :d="wall.path" class="marked" />
        <g data-grip>
          <circle :cx="wall.grip.x" :cy="wall.grip.y" :r="touch ? 22 : 16" class="reach" />
          <!-- The wall that moves when the marked one gets a new length. -->
          <path
            v-if="wall.arrow !== undefined"
            d="M-26 0H26M-19 -7L-26 0L-19 7M19 -7L26 0L19 7"
            :transform="`translate(${wall.grip.x} ${wall.grip.y}) rotate(${wall.arrow})`"
            class="arrow"
          />
          <rect
            :x="wall.grip.x - wall.size / 2"
            :y="wall.grip.y - wall.size / 2"
            :width="wall.size"
            :height="wall.size"
            class="grip"
          />
          <text v-if="wall.number" :x="wall.grip.x" :y="wall.grip.y" class="number">
            {{ wall.number }}
          </text>
        </g>
      </g>
    </g>
    <g
      v-for="o in openingSymbols"
      :key="o.id"
      class="opening"
      :class="{ selected: selection?.kind === 'opening' && selection.id === o.id }"
      data-kind="opening"
      :data-id="o.id"
    >
      <path :d="o.reach" class="reach" />
      <polygon :points="o.gap" class="gap" />
      <path :d="o.jambs" class="jambs" />
      <path v-if="o.glass" :d="o.glass" class="glass" />
      <g v-if="o.leaf" :style="{ stroke: o.leaf.ink }" class="leaf">
        <polyline :points="o.leaf.arc" />
        <path :d="o.leaf.door" class="door" />
      </g>
    </g>
    <g v-if="newOpening" class="opening new">
      <polygon :points="newOpening.gap" class="gap" />
      <path v-if="newOpening.glass" :d="newOpening.glass" class="glass" />
      <g v-if="newOpening.leaf" :style="{ stroke: newOpening.leaf.ink }" class="leaf">
        <polyline :points="newOpening.leaf.arc" />
        <path :d="newOpening.leaf.door" class="door" />
      </g>
    </g>

    <g class="labels">
      <g v-for="label in roomLabels" :key="label.id" :style="{ fill: label.ink }">
        <text :x="label.at.x" :y="label.at.y - 10" class="room-name">{{ label.name }}</text>
        <text :x="label.at.x" :y="label.at.y + 12" class="room-area">{{ label.area }}</text>
      </g>
      <text
        v-for="(edge, i) in edgeLabels"
        :key="i"
        :x="edge.at.x"
        :y="edge.at.y"
        class="dimension"
        :transform="edge.angle ? `rotate(${edge.angle} ${edge.at.x} ${edge.at.y})` : undefined"
        :style="{ fill: edge.ink }"
      >
        {{ edge.text }}
      </text>
      <g
        v-for="size in pieceSizes.labels"
        :key="`size-${size.id}`"
        :transform="`translate(${size.at.x} ${size.at.y}) rotate(${size.angle})`"
        :style="{ fill: size.ink }"
        class="piece-size"
      >
        <text v-for="(text, i) in size.lines" :key="i" :y="(i - (size.lines.length - 1) / 2) * 17">
          {{ text }}
        </text>
      </g>
      <g
        v-if="widthLine"
        class="width-line"
        :style="{ stroke: widthLine.ink, fill: widthLine.ink }"
      >
        <path
          :d="`M${widthLine.x1} ${widthLine.y - 6}v12M${widthLine.x2} ${widthLine.y - 6}v12M${widthLine.x1} ${widthLine.y}H${widthLine.x2}`"
        />
        <text
          :x="(widthLine.x1 + widthLine.x2) / 2"
          :y="widthLine.textY"
          class="dimension"
          :style="{ fill: widthLine.ink }"
        >
          {{ widthLine.text }}
        </text>
      </g>
      <text
        v-if="draftPreview.segment"
        :x="draftPreview.segment.at.x"
        :y="draftPreview.segment.at.y - 12"
        class="dimension live"
      >
        {{ draftPreview.segment.text }}
      </text>
    </g>
  </svg>
  <div v-if="tool === 'room'" class="drawing">
    <p class="hint" role="status">
      {{ drawHint }}
      <span v-if="!touch">Esc bricht ab · Alt ohne Raster</span>
    </p>
    <div class="draw-actions">
      <Button :disabled="!draft.length" @click="removeCorner">Ecke zurück</Button>
      <Button @click="tool = 'select'">Abbrechen</Button>
      <Button :class="{ primary: closable }" :disabled="!closable" @click="finishRoom"
        >Raum schließen</Button
      >
    </div>
  </div>
  <p
    v-else-if="tool === 'opening'"
    class="hint"
    :class="{ 'wide-only': !openingNote }"
    role="status"
  >
    {{ openingNote ?? "Wähl eine Größe und klick auf die Wand, in die sie gehört." }}
    <span v-if="!touch">Esc beendet</span>
  </p>
  <p v-else-if="scanHint" class="hint" role="status">
    {{ scanHint.text }}
    <span v-if="scanHint.aside && !touch">{{ scanHint.aside }}</span>
  </p>
  <p v-else-if="missingNote" class="hint" role="status">{{ missingNote }}</p>
</template>

<style scoped>
.hint {
  max-width: min(38rem, calc(100% - 3rem));
  position: absolute;
  top: 1rem;
  left: 1.5rem;
  margin: 0;
  padding: 0.5rem 0.75rem;
  background: var(--paper);
  border: var(--rule-thin);
  font-size: 0.9375rem;
  pointer-events: none;
}
.drawing {
  position: absolute;
  top: 1rem;
  left: 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  max-width: min(38rem, calc(100% - 3rem));
  /* Between the two the plan can still be clicked. */
  pointer-events: none;
}
.drawing .hint {
  position: static;
  max-width: none;
}
.draw-actions {
  display: flex;
  pointer-events: auto;
}
.draw-actions :deep(.akaza-button + .akaza-button) {
  margin-left: -1px;
}
.draw-actions :deep(.akaza-button:focus-visible) {
  position: relative;
}
.hint span {
  margin-left: 0.75rem;
  color: var(--ink-soft);
}
@media (max-width: 1130px) {
  /* The zoom group sits top-right on phones; the hint keeps clear of it. */
  .hint {
    top: 3.75rem;
    left: 0.75rem;
    max-width: calc(100% - 1.5rem);
    font-size: 0.8125rem;
  }
  .drawing {
    display: contents;
  }
  .drawing .hint {
    position: absolute;
    max-width: calc(100% - 1.5rem);
  }
  /* Along the bottom, within reach of the thumb. */
  .draw-actions {
    position: absolute;
    right: 0.75rem;
    bottom: 0.75rem;
    left: 0.75rem;
  }
  .draw-actions :deep(.akaza-button) {
    flex: 1 1 auto;
    min-height: 2.75rem;
    padding: 0 0.4rem;
    font-size: 0.875rem;
  }
  /* The sizes right below say what to do; the hint would only cover walls to tap on. */
  .hint.wide-only {
    display: none;
  }
  .hint span {
    display: block;
    margin-left: 0;
  }
}
.canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  user-select: none;
  cursor: grab;
}
.canvas.tool-room,
.canvas.tool-measure,
.canvas.tool-detect {
  cursor: crosshair;
}
.canvas.tool-opening {
  cursor: crosshair;
}
/* Doors and windows are gaps in the wall: paper, closed by ink lines. */
.opening {
  cursor: move;
}
.opening .gap {
  fill: var(--paper);
}
.opening .reach {
  fill: none;
  stroke: transparent;
  stroke-width: 24;
}
.opening .jambs,
.opening .glass {
  fill: none;
  stroke: var(--ink);
  stroke-width: 1.25;
}
.opening .leaf {
  fill: none;
  stroke-width: 1.25;
  pointer-events: none;
}
.opening .door {
  stroke-width: 3;
}
.opening.selected .gap {
  fill: var(--yellow);
  stroke: var(--ink);
  stroke-width: 1.5;
}
/* Walls of the selected room can be dragged: each has a square grip. */
.wall-grips .reach {
  fill: transparent;
  stroke: transparent;
  stroke-width: 14;
}
.wall-grips circle.reach {
  stroke: none;
}
.wall-grips .grip {
  fill: var(--paper);
  stroke: var(--ink);
  stroke-width: 1.5;
}
.wall-grips .number {
  font-size: 0.75rem;
  font-weight: 500;
  text-anchor: middle;
  dominant-baseline: central;
  fill: var(--ink);
  pointer-events: none;
}
.wall-grips .arrow {
  fill: none;
  stroke: var(--ink);
  stroke-width: 2;
  pointer-events: none;
}
.wall-grips .marked {
  fill: none;
  stroke: var(--yellow);
  stroke-width: 4;
  paint-order: stroke;
}
/* Not placed yet, so dashed like every other live line. */
.opening.new {
  pointer-events: none;
}
.opening.new .gap {
  stroke: var(--ink);
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
}
.canvas.tool-align {
  cursor: move;
}
/* The scan sits under the rooms in grey, multiplied into the ground so the grid shows through. */
.underlay {
  filter: grayscale(1);
  mix-blend-mode: multiply;
  pointer-events: none;
}
.underlay-frame {
  fill: none;
  stroke: var(--ink);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}
.underlay-frame.provisional {
  stroke-dasharray: 8 5;
}
.measure {
  fill: none;
  stroke: var(--ink);
  stroke-width: 3;
  vector-effect: non-scaling-stroke;
}
.measure.live {
  stroke-width: 2;
  stroke-dasharray: 8 5;
}
.grid-line {
  fill: none;
  stroke: var(--grid);
  stroke-width: 1;
}
.room {
  stroke: none;
}
.walls {
  fill: none;
  stroke: var(--ink);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}
.walls.selected {
  stroke-width: 3.5;
}
/* Line weight hierarchy: outer walls 6px, inner walls 1.5px (3.5px for the selected room). */
.shell {
  fill: none;
  stroke: var(--ink);
  stroke-width: 6;
  stroke-linecap: square;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}
.piece {
  cursor: move;
}
.piece .side {
  fill: var(--piece-side, var(--side));
  stroke: var(--ink);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.piece .top {
  fill: var(--piece, var(--paper));
  stroke: var(--ink);
  stroke-width: 1.25;
  vector-effect: non-scaling-stroke;
}
.piece.selected .top {
  stroke-width: 3;
}
.piece.moving .top {
  stroke-dasharray: 6 4;
}
.piece.invalid .side {
  fill: var(--ink);
}
.top-hatch {
  fill: url(#collision-hatch);
  pointer-events: none;
}
.hatch-line {
  stroke: var(--ink);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
}
/* Doubled outline: a heavy ink stroke with a thin paper line inside it. */
.top-double {
  fill: none;
  stroke: var(--ink);
  stroke-width: 5;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}
.piece.invalid .top {
  fill: var(--piece-hatched, var(--paper));
  stroke: var(--paper);
  stroke-width: 1.5;
}
/* State by line form: placed walls are solid, the wall still following the pointer is dashed. */
.draft {
  fill: none;
  stroke: var(--ink);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}
.draft.live {
  stroke-dasharray: 8 5;
}
/* The real footprint, drawn over the block so the measured outline is what reads. */
.base {
  fill: none;
  stroke: var(--ink);
  stroke-width: 1.25;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}
.draft-point {
  fill: var(--paper);
  stroke: var(--ink);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}
.draft-point.first {
  fill: var(--yellow);
}
.length {
  fill: transparent;
}
.labels {
  pointer-events: none;
  text-anchor: middle;
  dominant-baseline: middle;
}
.room-name {
  font-size: 1.0625rem;
  font-weight: 600;
}
.room-area {
  font-size: 0.875rem;
}
.dimension {
  font-size: 0.875rem;
  font-weight: 500;
  fill: var(--ink);
}
.piece-size {
  font-size: 0.8125rem;
  font-weight: 500;
}
/* The live wall length floats over anything while drawing, so it alone keeps a paper halo. */
.dimension.live {
  paint-order: stroke;
  stroke: var(--paper);
  stroke-width: 3px;
  stroke-linejoin: round;
}
.width-line path {
  fill: none;
  stroke-width: 1.25;
}
</style>
