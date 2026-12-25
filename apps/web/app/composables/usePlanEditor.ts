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
  moveWall,
  setWallLength,
  mergeProject,
  placementIssues,
  sameContent,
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
  type ResizeRefusal,
  type Project,
  type ProjectContent,
  type Room,
  type StyleId,
  type Underlay,
  snap,
} from "@zuhause/core";
import type { InjectionKey } from "vue";

/** Toolbar tools, plus the three floor plan scan tools the Vorlage panel starts. */
export type Tool = "select" | "room" | "opening" | "furniture" | "measure" | "detect" | "align";
export const SCAN_TOOLS: readonly Tool[] = ["measure", "detect", "align"];
/** The plan from above, as a model in 3D, or from inside at eye level. */
export type PlanView = "2d" | "3d" | "tour";
export type Selection = { kind: "furniture" | "room" | "opening"; id: string } | undefined;
export type SaveState = "saved" | "saving" | "unsaved" | "error" | "conflict";

const AUTOSAVE_DELAY_MS = 600;
/** How often an open project looks for changes by the others. */
const REFRESH_MS = 10_000;
const newId = () => crypto.randomUUID();
/**
 * Screen space kept clear when fitting. Desktop: hint and 2D/3D switch at the top, scale bar and zoom along the
 * bottom. Phone (narrow stage): switch and zoom sit at the top, clear of the top wall's grip, and only the scale bar
 * stays at the bottom.
 */
const fitInsets = (size: { width: number }) =>
  size.width < 600 || window.matchMedia(PHONE_QUERY).matches
    ? { top: 88, right: 12, bottom: 36, left: 12 }
    : { top: 76, right: 32, bottom: 76, left: 32 };

/**
 * State and actions of the floor plan editor for one project. With the token of a share link the
 * project is shown without an account; viewers can look around but change nothing.
 */
export function usePlanEditor(project: Project, shareToken?: string) {
  const api = useApi();
  const readonly = project.role === "viewer";
  const fetchProject = () => (shareToken ? api.getShared(shareToken) : api.getProject(project.id));

  // Changes that could not be sent last time continue from where they were.
  const draft = readonly ? undefined : readDraft(project.id);
  const name = ref(draft?.content.name ?? project.name);
  const history = shallowRef(createHistory<Plan>(draft?.content.plan ?? project.plan));
  const plan = computed(() => history.value.present);
  const issues = computed(() => placementIssues(plan.value));
  const scan = useScan(project.id, plan, (imageId) =>
    shareToken ? api.getSharedImage(shareToken, imageId) : api.getPlanImage(project.id, imageId),
  );

  const tool = ref<Tool>("select");
  const selection = ref<Selection>();
  const viewport = ref<Viewport>({ offset: { x: 0, y: 0 }, scale: 0.1 });
  const canvasSize = ref({ width: 800, height: 600 });

  /** Whether every wall length and furniture size is written on the 2D plan and the 3D view. */
  const showMeasurements = ref(false);

  // --- 3D view -----------------------------------------------------------------
  const view = ref<PlanView>("2d");
  /** Second style shown next to the plan's own, to compare them. */
  const compareStyle = ref<StyleId>();
  /** Walls cut low to see into the rooms, or up to the ceiling. */
  const cutWalls = ref(true);
  /** Plan point the 3D camera looks at; new pieces land there while in 3D or on the tour. */
  const focusPoint = ref<Point>();
  // Drawing and the floor plan template only exist on the 2D plan.
  watch(tool, (t) => ["room", "opening", ...SCAN_TOOLS].includes(t) && (view.value = "2d"));
  watch(view, (v) => {
    if (v !== "2d" && tool.value !== "furniture") tool.value = "select";
  });
  watch(
    () => plan.value.rooms.length,
    (rooms) => !rooms && (view.value = "2d"),
  );

  // --- history -------------------------------------------------------------
  // Every change goes through these two, so this is where viewers are kept from changing things.
  const apply = (next: Plan) => {
    if (!readonly) history.value = push(history.value, next);
  };
  /** Shows an intermediate state (e.g. while dragging) without an undo step. */
  const preview = (next: Plan) => {
    if (!readonly) history.value = replace(history.value, next);
  };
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
  /** Goes through the history. A room that comes back that way is selected, as it was before. */
  function travel(step: typeof undo) {
    const before = new Set(plan.value.rooms.map((r) => r.id));
    history.value = step(history.value);
    const back = plan.value.rooms.filter((r) => !before.has(r.id));
    if (back.length === 1) selection.value = { kind: "room", id: back[0]!.id };
  }
  const undoChange = () => travel(undo);
  const redoChange = () => travel(redo);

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
      (view.value !== "2d" && focusPoint.value) ||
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

  // --- room size -----------------------------------------------------------------------------
  /** Rooms behind a wall move theirs along with it, so both keep sharing it. */
  const moveNeighbours = ref(true);
  /** The wall of the selected room whose length is being edited, shown on the plan. */
  const markedWall = ref<number>();
  watch(selection, () => (markedWall.value = undefined));
  /** The wall whose length was tapped on the plan: its field takes the focus and clears this. */
  const askedWall = ref<number>();
  /** What kept a wall of the selected room from its last new place, until something changes. */
  const wallRefusal = ref<ResizeRefusal>();
  watch([plan, selection], () => (wallRefusal.value = undefined), { flush: "sync" });

  /** Gives a wall of a room a new length, unless `wallRefusal` says what keeps it from changing. */
  function resizeWall(id: string, edge: number, length: number) {
    const next = setWallLength(plan.value, id, edge, length, { shared: moveNeighbours.value });
    if (typeof next === "string") wallRefusal.value = next;
    else apply(next);
  }

  /** Shows a wall moved out of its room by `by` from where it is in `before`, as far as it can go. */
  function dragWall(before: Plan, id: string, edge: number, by: number) {
    const next = moveWall(before, id, edge, by, { shared: moveNeighbours.value });
    if (typeof next === "string") wallRefusal.value = next;
    else preview(next);
  }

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
    const room = selectedRoom.value;
    const left = room
      ? plan.value.furniture.filter((f) => containsPoint(room.outline, f.position)).length
      : 0;
    apply(remove(plan.value, s.id));
    selection.value = undefined;
    if (room) removal.value = { name: room.name, left, plan: plan.value };
  }
  const removal = shallowRef<{ name: string; left: number; plan: Plan }>();
  /** The room just removed and how many pieces stood in it, until the next change or selection. */
  const removedRoom = computed(() =>
    removal.value?.plan === plan.value && !selection.value ? removal.value : undefined,
  );

  function zoomBy(factor: number) {
    const c = { x: canvasSize.value.width / 2, y: canvasSize.value.height / 2 };
    viewport.value = zoomAt(viewport.value, c, factor);
  }

  /** Moves the plan so that a room fills the canvas, with only `margin` pixels around it. */
  function frameRoom(room: Room | undefined, margin = 24) {
    if (room) showRoom(room, { top: margin, right: margin, bottom: margin, left: margin });
  }

  function fitRoom(id: string) {
    const room = plan.value.rooms.find((r) => r.id === id);
    if (!room) return;
    showRoom(room);
    selection.value = { kind: "room", id };
  }

  /** Fits a room without selecting it. */
  function showRoom(room: Room, insets = fitInsets(canvasSize.value)) {
    const xs = room.outline.map((p) => p.x);
    const ys = room.outline.map((p) => p.y);
    viewport.value = fitBounds(
      {
        min: { x: Math.min(...xs), y: Math.min(...ys) },
        max: { x: Math.max(...xs), y: Math.max(...ys) },
      },
      canvasSize.value,
      insets,
    );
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
    const insets = fitInsets(canvasSize.value);
    // On phones the hint for a scan lies over the plan; the lines to measure must stay free.
    if (window.matchMedia(PHONE_QUERY).matches && SCAN_TOOLS.includes(tool.value)) insets.top = 120;
    viewport.value = fitBounds(bounds, canvasSize.value, insets);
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
  /** The last state known to be stored; what differs from it is still to be saved. */
  let stored: StoredProject = draft?.stored ?? {
    name: project.name,
    plan: project.plan,
    revision: project.revision,
  };
  /** Set while the person has to decide between their own state and this one. */
  let theirs: Project | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving = false;
  const scheduled = () => timer !== undefined;

  const content = (): ProjectContent => ({
    name: name.value.trim() || stored.name,
    plan: plan.value,
  });
  const dirty = () => {
    const now = content();
    return now.plan !== stored.plan || now.name !== stored.name;
  };

  /** Shows a state from the server. Undo starts afresh: older steps lack the others' changes. */
  function show(next: ProjectContent) {
    if (next.name !== content().name) name.value = next.name;
    if (sameContent(next.plan, plan.value)) return;
    history.value = createHistory(next.plan);
    const s = selection.value;
    const items = {
      furniture: next.plan.furniture,
      room: next.plan.rooms,
      opening: next.plan.openings,
    };
    if (s && !items[s.kind]?.some((i) => i.id === s.id)) selection.value = undefined;
  }

  /** Brings a newer state from the server together with what is not saved yet. */
  function takeOver(newer: Project) {
    // Without a connection the offline copy may answer, which can be older than what we have.
    if (newer.revision <= stored.revision) throw new Error("outdated state");
    const merged = mergeProject(stored, content(), newer);
    if (!merged) {
      theirs = newer;
      keepDraft();
      saveState.value = "conflict";
      return;
    }
    const nothingOwn = sameContent(merged.plan, newer.plan);
    stored = { name: newer.name, plan: newer.plan, revision: newer.revision };
    show(nothingOwn ? { name: merged.name, plan: newer.plan } : merged);
    // `dirty` compares by identity: the plan on screen is the stored one if nothing differs.
    if (nothingOwn) stored.plan = plan.value;
  }

  /** Keeps what is not saved on this device, for when the app is closed before it could be sent. */
  function keepDraft() {
    if (!readonly && dirty()) writeDraft(project.id, { stored, content: content() });
  }

  /** Saves until nothing is left to save, one request at a time. */
  async function save() {
    clearTimeout(timer);
    timer = undefined;
    if (readonly || saving || theirs) return;
    saving = true;
    saveState.value = "saving";
    try {
      while (dirty() && !scheduled() && !theirs) {
        const sent = content();
        try {
          // oxlint-disable-next-line no-await-in-loop -- each save builds on the one before
          const saved = await api.updateProject(project.id, { ...sent, revision: stored.revision });
          stored = { ...sent, revision: saved.revision };
        } catch (error) {
          if (errorStatus(error) !== 409) throw error;
          // oxlint-disable-next-line no-await-in-loop -- see above
          takeOver(await fetchProject());
        }
      }
      if (!theirs) {
        saveState.value = timer ? "unsaved" : "saved";
        if (!timer) removeDraft(project.id);
      }
    } catch (error) {
      saveState.value = "error";
      // Refused for good (4xx) would be refused again; anything else is tried again later.
      const status = errorStatus(error);
      if (!status || status >= 500 || status === 401) keepDraft();
    } finally {
      saving = false;
    }
  }

  /** The person's decision when both sides changed the same thing. */
  function resolveConflict(keep: "mine" | "theirs") {
    const newer = theirs;
    if (!newer) return;
    theirs = undefined;
    stored = { name: newer.name, plan: newer.plan, revision: newer.revision };
    if (keep === "theirs") {
      show(newer);
      stored.plan = plan.value;
    }
    void save();
  }

  watch([plan, name], () => {
    if (readonly || theirs || !dirty()) return;
    saveState.value = "unsaved";
    clearTimeout(timer);
    timer = setTimeout(() => void save(), AUTOSAVE_DELAY_MS);
  });

  /** Nothing of one's own is waiting to be saved. */
  const idle = () => !saving && !scheduled() && !theirs && !dirty();
  /** Picks up what others changed while there is nothing of one's own to save. */
  async function refresh() {
    if (document.hidden) return;
    if (saveState.value === "error") return save();
    if (!idle()) return;
    try {
      const newer = await fetchProject();
      if (idle() && newer.revision > stored.revision) takeOver(newer);
    } catch {
      // Offline or no longer shared: the next save says so.
    }
  }
  let refreshTimer: ReturnType<typeof setInterval> | undefined;
  onMounted(() => {
    refreshTimer = setInterval(() => void refresh(), REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("pagehide", keepDraft);
    if (draft) void save();
  });

  onBeforeUnmount(() => {
    clearInterval(refreshTimer);
    document.removeEventListener("visibilitychange", refresh);
    window.removeEventListener("online", refresh);
    window.removeEventListener("pagehide", keepDraft);
    if (timer) void save();
  });

  return {
    project,
    readonly,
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
    showMeasurements,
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
    moveNeighbours,
    markedWall,
    askedWall,
    wallRefusal,
    removedRoom,
    resizeWall,
    dragWall,
    rotateSelected,
    deleteSelected,
    fitView,
    fitRoom,
    frameRoom,
    showRoom,
    zoomBy,
    unseen,
    markSeen,
    save,
    resolveConflict,
  };
}

export type PlanEditor = ReturnType<typeof usePlanEditor>;
export const PlanEditorKey: InjectionKey<PlanEditor> = Symbol("PlanEditor");

export function useEditor(): PlanEditor {
  const editor = inject(PlanEditorKey);
  if (!editor) throw new Error("useEditor() must be used inside the plan editor");
  return editor;
}
