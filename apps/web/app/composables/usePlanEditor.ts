import {
  addFurniture,
  containsPoint,
  addRoom,
  placementIssues,
  planBounds,
  removeFurniture,
  removeRoom,
  updateFurniture,
  updateRoom,
  type FurnitureItem,
  type Plan,
  type Project,
  type Room,
} from "@zuhause/core";
import type { InjectionKey } from "vue";

export type Tool = "select" | "room" | "furniture";
export type Selection = { kind: "furniture" | "room"; id: string } | undefined;
export type SaveState = "saved" | "saving" | "unsaved" | "error";

const AUTOSAVE_DELAY_MS = 600;
const newId = () => crypto.randomUUID();
/**
 * Screen space kept clear when fitting. Desktop: hint top-left, scale bar and zoom along the
 * bottom. Phone (narrow stage): zoom sits top-right and only the scale bar stays at the bottom.
 */
const fitInsets = (size: { width: number }) =>
  size.width < 600
    ? { top: 52, right: 12, bottom: 36, left: 12 }
    : { top: 56, right: 32, bottom: 76, left: 32 };

/** State and actions of the floor plan editor for one project. */
export function usePlanEditor(project: Project) {
  const api = useApi();

  const name = ref(project.name);
  const history = shallowRef(createHistory<Plan>(project.plan));
  const plan = computed(() => history.value.present);
  const issues = computed(() => placementIssues(plan.value));

  const tool = ref<Tool>("select");
  const selection = ref<Selection>();
  const viewport = ref<Viewport>({ offset: { x: 0, y: 0 }, scale: 0.1 });
  const canvasSize = ref({ width: 800, height: 600 });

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

  /** The room the inspector is about: the selected room, or the room holding the selected piece. */
  const focusRoom = computed(
    () =>
      selectedRoom.value ??
      (selectedFurniture.value
        ? plan.value.rooms.find((r) => containsPoint(r.outline, selectedFurniture.value!.position))
        : undefined),
  );

  // --- actions ---------------------------------------------------------------
  function createRoom(outline: Room["outline"]) {
    const room: Room = { id: newId(), name: `Raum ${plan.value.rooms.length + 1}`, outline };
    apply(addRoom(plan.value, room));
    selection.value = { kind: "room", id: room.id };
    tool.value = "select";
  }

  function createFurniture(item: Omit<FurnitureItem, "id" | "position" | "rotation">) {
    const center = toWorld(viewport.value, {
      x: canvasSize.value.width / 2,
      y: canvasSize.value.height / 2,
    });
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

  const changeFurniture = (id: string, patch: Partial<Omit<FurnitureItem, "id">>) =>
    apply(updateFurniture(plan.value, id, patch));
  const changeRoom = (id: string, patch: Partial<Omit<Room, "id">>) =>
    apply(updateRoom(plan.value, id, patch));

  function rotateSelected(delta: number) {
    const item = selectedFurniture.value;
    if (item) changeFurniture(item.id, { rotation: item.rotation + delta });
  }

  function deleteSelected() {
    const s = selection.value;
    if (!s) return;
    apply(
      s.kind === "furniture" ? removeFurniture(plan.value, s.id) : removeRoom(plan.value, s.id),
    );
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
    const bounds = planBounds(plan.value) ?? { min: { x: 0, y: 0 }, max: { x: 5000, y: 4000 } };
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
    focusRoom,
    viewport,
    canvasSize,
    saveState,
    canUndo,
    canRedo,
    preview,
    commitFrom,
    undo: undoChange,
    redo: redoChange,
    createRoom,
    createFurniture,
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
