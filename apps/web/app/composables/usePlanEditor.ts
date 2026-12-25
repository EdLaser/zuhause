import {
  addFurniture,
  addOpening,
  DEFAULT_CEILING_HEIGHT,
  fitOpening,
  nearestWall,
  removeOpening,
  replaceOpening,
  containsPoint,
  addRoom,
  placementIssues,
  planBounds,
  removeFurniture,
  removeRoom,
  updateFurniture,
  updateRoom,
  underlayBounds,
  calibrateUnderlay,
  type FurnitureItem,
  type Opening,
  type Plan,
  type Point,
  type Project,
  type Room,
  type StyleId,
  type Underlay,
  snap,
} from "@zuhause/core";
import type { InjectionKey } from "vue";

/** Toolbar tools, plus the three floor plan scan tools the Vorlage panel starts. */
export type Tool = "select" | "room" | "opening" | "furniture" | "measure" | "detect" | "align";
export const SCAN_TOOLS: readonly Tool[] = ["measure", "detect", "align"];
export type Selection = { kind: "furniture" | "room" | "opening"; id: string } | undefined;
export type SaveState = "saved" | "saving" | "unsaved" | "error";

const AUTOSAVE_DELAY_MS = 600;
const newId = () => crypto.randomUUID();
/**
 * Screen space kept clear when fitting. Desktop: hint and 2D/3D switch at the top, scale bar and zoom along the
 * bottom. Phone (narrow stage): switch and zoom sit at the top and only the scale bar stays at the bottom.
 */
const fitInsets = (size: { width: number }) =>
  size.width < 600
    ? { top: 52, right: 12, bottom: 36, left: 12 }
    : { top: 76, right: 32, bottom: 76, left: 32 };

/** State and actions of the floor plan editor for one project. */
export function usePlanEditor(project: Project) {
  const api = useApi();

  const name = ref(project.name);
  const history = shallowRef(createHistory<Plan>(project.plan));
  const plan = computed(() => history.value.present);
  const issues = computed(() => placementIssues(plan.value));
  const scan = useScan(project.id, plan);

  const tool = ref<Tool>("select");
  const selection = ref<Selection>();
  const viewport = ref<Viewport>({ offset: { x: 0, y: 0 }, scale: 0.1 });
  const canvasSize = ref({ width: 800, height: 600 });

  // --- 3D view -----------------------------------------------------------------
  const view = ref<"2d" | "3d">("2d");
  /** Second style shown next to the plan's own, to compare them. */
  const compareStyle = ref<StyleId>();
  /** Walls cut low to see into the rooms, or up to the ceiling. */
  const cutWalls = ref(true);
  /** Plan point the 3D camera looks at; new pieces land there while in 3D. */
  const focusPoint = ref<Point>();
  // Drawing and the floor plan template only exist on the 2D plan.
  watch(tool, (t) => ["room", "opening", ...SCAN_TOOLS].includes(t) && (view.value = "2d"));
  watch(view, (v) => {
    if (v === "3d" && tool.value !== "furniture") tool.value = "select";
  });
  watch(
    () => plan.value.rooms.length,
    (rooms) => !rooms && (view.value = "2d"),
  );

  // --- history -------------------------------------------------------------
  const apply = (next: Plan) => (history.value = push(history.value, next));
  /** Shows an intermediate state (e.g. while dragging) without an undo step. */
  const preview = (next: Plan) => (history.value = replace(history.value, next));
  /** Turns everything since `before` into a single undo step. */
  function commitFrom(before: Plan) {
    const h = history.value;
    if (h.present === before) return;
    history.value = {
      past: [...h.past, before].slice(-MAX_HISTORY),
      present: h.present,
      future: [],
    };
  }
  const canUndo = computed(() => history.value.past.length > 0);
  const canRedo = computed(() => history.value.future.length > 0);
  const undoChange = () => (history.value = undo(history.value));
  const redoChange = () => (history.value = redo(history.value));

  // --- selection -------------------------------------------------------------
  const selectedFurniture = computed(() =>
    selection.value?.kind === "furniture"
      ? plan.value.furniture.find((f) => f.id === selection.value!.id)
      : undefined,
  );
  const selectedRoom = computed(() =>
    selection.value?.kind === "room"
      ? plan.value.rooms.find((r) => r.id === selection.value!.id)
      : undefined,
  );

  const selectedOpening = computed(() =>
    selection.value?.kind === "opening"
      ? plan.value.openings?.find((o) => o.id === selection.value!.id)
      : undefined,
  );

  /** The room the inspector is about: the selected one, or that of the selected piece or opening. */
  const focusRoom = computed(
    () =>
      selectedRoom.value ??
      plan.value.rooms.find((r) => r.id === selectedOpening.value?.room) ??
      (selectedFurniture.value
        ? plan.value.rooms.find((r) => containsPoint(r.outline, selectedFurniture.value!.position))
        : undefined),
  );

  // --- actions ---------------------------------------------------------------
  /** Adds a room and selects it. Drawing ends; recognising stays on for the next room. */
  function createRoom(outline: Room["outline"], keepTool = false) {
    const room: Room = { id: newId(), name: `Raum ${plan.value.rooms.length + 1}`, outline };
    apply(addRoom(plan.value, room));
    selection.value = { kind: "room", id: room.id };
    if (!keepTool) tool.value = "select";
    return room;
  }

  // --- floor plan scan -------------------------------------------------------------------
  /**
   * Lays a newly uploaded image under the plan. Until it is measured the scale is a guess:
   * the image spans the rooms already drawn, or 12 m on its long side.
   */
  function placeUnderlay(image: { imageId: string; width: number; height: number }) {
    const bounds = planBounds({ ...plan.value, furniture: [] });
    const long = Math.max(image.width, image.height);
    const mmPerPx = bounds
      ? Math.max(bounds.max.x - bounds.min.x, 4000) / image.width
      : 12_000 / long;
    const underlay: Underlay = {
      ...image,
      origin: bounds ? { ...bounds.min } : { x: 0, y: 0 },
      mmPerPx,
      calibrated: false,
    };
    apply({ ...plan.value, underlay });
    scan.visible.value = true;
    selection.value = undefined;
    fitView();
    tool.value = "measure";
  }

  function removeUnderlay() {
    const { underlay: _removed, ...rest } = plan.value;
    apply(rest);
    if (SCAN_TOOLS.includes(tool.value)) tool.value = "select";
  }

  /** Sets the scale: the image pixels a→b are `lengthMm` long; point a stays where it is. */
  function calibrate(a: Point, b: Point, lengthMm: number) {
    const u = plan.value.underlay;
    if (!u) return;
    apply({ ...plan.value, underlay: calibrateUnderlay(u, a, b, lengthMm) });
  }

  function createFurniture(item: Omit<FurnitureItem, "id" | "position" | "rotation">) {
    const center =
      (view.value === "3d" && focusPoint.value) ||
      toWorld(viewport.value, { x: canvasSize.value.width / 2, y: canvasSize.value.height / 2 });
    const full: FurnitureItem = {
      ...item,
      id: newId(),
      position: { x: Math.round(center.x), y: Math.round(center.y) },
      rotation: 0,
    };
    apply(addFurniture(plan.value, full));
    selection.value = { kind: "furniture", id: full.id };
    tool.value = "select";
  }

  // --- doors and windows -------------------------------------------------------------------
  const openingPreset = shallowRef<OpeningPreset>(OPENING_PRESETS[0]!);

  /**
   * `opening` moved to the wall nearest to a plan point, or undefined when no wall is within
   * `reach` or it does not fit there. On a wall between two rooms it stays with its own room.
   */
  function openingAt(opening: Opening, p: Point, reach: number): Opening | undefined {
    const rooms = plan.value.rooms;
    const nearest = nearestWall(rooms, p, reach);
    if (!nearest) return undefined;
    const own = nearestWall(
      rooms.filter((r) => r.id === opening.room),
      p,
      nearest.distance + 1,
    );
    const { room, edge, at } = own ?? nearest;
    // The distance to the corner snaps to 1 cm, because that is what gets measured.
    const half = opening.width / 2;
    return fitOpening(plan.value, { ...opening, room, edge, at: snap(at - half, 10) + half });
  }

  /** What the chosen preset would become at a plan point. */
  const newOpeningAt = (p: Point, reach: number) =>
    openingAt({ ...openingPreset.value.opening, id: newId(), room: "", edge: 0, at: 0 }, p, reach);

  function createOpening(opening: Opening) {
    apply(addOpening(plan.value, opening));
    selection.value = { kind: "opening", id: opening.id };
  }

  /** Changes a door or window, or says what keeps the change from fitting. */
  function changeOpening(id: string, patch: Partial<Opening>): "wall" | "height" | undefined {
    const current = plan.value.openings?.find((o) => o.id === id);
    if (!current) return undefined;
    const next = { ...current, ...patch };
    const ceiling = plan.value.ceilingHeight ?? DEFAULT_CEILING_HEIGHT;
    if ((patch.height || patch.sill) && next.sill + next.height > ceiling) return "height";
    const fitted = fitOpening(plan.value, next);
    if (!fitted) return "wall";
    apply(replaceOpening(plan.value, fitted));
    return undefined;
  }

  const changeFurniture = (id: string, patch: Partial<Omit<FurnitureItem, "id">>) =>
    apply(updateFurniture(plan.value, id, patch));
  const changeRoom = (id: string, patch: Partial<Omit<Room, "id">>) =>
    apply(updateRoom(plan.value, id, patch));

  const setStyle = (style: StyleId) => apply({ ...plan.value, style });
  const setCeilingHeight = (ceilingHeight: number) => apply({ ...plan.value, ceilingHeight });

  function rotateSelected(delta: number) {
    const item = selectedFurniture.value;
    if (item) changeFurniture(item.id, { rotation: item.rotation + delta });
  }

  function deleteSelected() {
    const s = selection.value;
    if (!s) return;
    const remove = { furniture: removeFurniture, room: removeRoom, opening: removeOpening }[s.kind];
    apply(remove(plan.value, s.id));
    selection.value = undefined;
  }

  function zoomBy(factor: number) {
    const c = { x: canvasSize.value.width / 2, y: canvasSize.value.height / 2 };
    viewport.value = zoomAt(viewport.value, c, factor);
  }

  function fitRoom(id: string) {
    const room = plan.value.rooms.find((r) => r.id === id);
    if (!room) return;
    const xs = room.outline.map((p) => p.x);
    const ys = room.outline.map((p) => p.y);
    viewport.value = fitBounds(
      {
        min: { x: Math.min(...xs), y: Math.min(...ys) },
        max: { x: Math.max(...xs), y: Math.max(...ys) },
      },
      canvasSize.value,
      fitInsets(canvasSize.value),
    );
    selection.value = { kind: "room", id };
  }

  function fitView() {
    const drawn = planBounds(plan.value);
    const u = scan.visible.value ? plan.value.underlay : undefined;
    const image = u && underlayBounds(u);
    const bounds =
      drawn && image
        ? {
            min: { x: Math.min(drawn.min.x, image.min.x), y: Math.min(drawn.min.y, image.min.y) },
            max: { x: Math.max(drawn.max.x, image.max.x), y: Math.max(drawn.max.y, image.max.y) },
          }
        : (drawn ?? image ?? { min: { x: 0, y: 0 }, max: { x: 5000, y: 4000 } });
    viewport.value = fitBounds(bounds, canvasSize.value, fitInsets(canvasSize.value));
  }

  // --- fit changes stay marked until seen -------------------------------------
  const unseen = ref(new Set<string>());
  const signature = (id: string) =>
    (issues.value.get(id) ?? [])
      .map((i) => i.kind)
      .toSorted()
      .join(",");
  let previous = new Map(plan.value.furniture.map((f) => [f.id, signature(f.id)]));
  watch(issues, () => {
    const next = new Map(plan.value.furniture.map((f) => [f.id, signature(f.id)]));
    const changed = new Set(unseen.value);
    for (const [id, sig] of next) {
      const selected = selection.value?.kind === "furniture" && selection.value.id === id;
      if (previous.has(id) && previous.get(id) !== sig && !selected) changed.add(id);
    }
    for (const id of changed) if (!next.has(id)) changed.delete(id);
    unseen.value = changed;
    previous = next;
  });
  function markSeen(id: string) {
    if (!unseen.value.has(id)) return;
    const next = new Set(unseen.value);
    next.delete(id);
    unseen.value = next;
  }
  watch(selection, (s) => s?.kind === "furniture" && markSeen(s.id));

  // The furniture tool shows the add form; picking something on the plan returns to selecting.
  watch(tool, (t) => t === "furniture" && (selection.value = undefined));
  watch(selection, (s) => s && tool.value === "furniture" && (tool.value = "select"));

  // --- persistence -------------------------------------------------------------
  const saveState = ref<SaveState>("saved");
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function save() {
    saveState.value = "saving";
    try {
      await api.updateProject(project.id, {
        name: name.value.trim() || project.name,
        plan: plan.value,
      });
      saveState.value = timer ? "unsaved" : "saved";
    } catch {
      saveState.value = "error";
    }
  }

  watch([plan, name], () => {
    saveState.value = "unsaved";
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void save();
    }, AUTOSAVE_DELAY_MS);
  });

  onBeforeUnmount(() => {
    if (timer) {
      clearTimeout(timer);
      void save();
    }
  });

  return {
    projectId: project.id,
    name,
    plan,
    issues,
    tool,
    selection,
    selectedFurniture,
    selectedRoom,
    selectedOpening,
    openingPreset,
    openingAt,
    newOpeningAt,
    createOpening,
    changeOpening,
    focusRoom,
    viewport,
    canvasSize,
    view,
    compareStyle,
    cutWalls,
    focusPoint,
    setStyle,
    setCeilingHeight,
    saveState,
    canUndo,
    canRedo,
    preview,
    commitFrom,
    undo: undoChange,
    redo: redoChange,
    createRoom,
    createFurniture,
    scan,
    placeUnderlay,
    removeUnderlay,
    calibrate,
    changeFurniture,
    changeRoom,
    rotateSelected,
    deleteSelected,
    fitView,
    fitRoom,
    zoomBy,
    unseen,
    markSeen,
    save,
  };
}

export type PlanEditor = ReturnType<typeof usePlanEditor>;
export const PlanEditorKey: InjectionKey<PlanEditor> = Symbol("PlanEditor");

export function useEditor(): PlanEditor {
  const editor = inject(PlanEditorKey);
  if (!editor) throw new Error("useEditor() must be used inside the plan editor");
  return editor;
}
