import { footprint, placeOpening, type Point } from "@zuhause/core";
import type { InjectionKey } from "vue";
import { SCAN_TOOLS, type PlanEditor } from "./usePlanEditor";

/** What the bar opens: lists over the plan, or one group of controls right above the bar. */
export type PhonePart =
  | "rooms"
  | "furniture"
  | "add"
  | "openings"
  | "look"
  | "scan"
  | "size"
  | "color"
  | "name"
  | "more";
const LISTS: ReadonlySet<PhonePart> = new Set(["rooms", "furniture", "add"]);
/** These belong to what is selected. */
const OF_SELECTION: ReadonlySet<PhonePart> = new Set(["size", "color", "name", "more"]);

const REVEAL_MS = 200;
const MARGIN = 24;
/** The view switch and the zoom lie over the top of the plan. */
const MARGIN_TOP = 72;

/** How far something from `low` to `high` has to move to lie between `from` and `to`. */
function past(low: number, high: number, from: number, to: number): number {
  // Larger than the screen: whoever zoomed in there wants it that way.
  if (high - low > to - from) return 0;
  return low < from ? from - low : high > to ? to - high : 0;
}

/** The editor on phones: which part is open, and that the selected thing stays in sight. */
export function usePhoneEditor(editor: PlanEditor) {
  const { selection, tool, view, scan, plan, viewport, canvasSize } = editor;
  const phone = usePhone();
  const part = ref<PhonePart>();
  /** Covers the plan: lists, and the page of an uploaded floor plan. */
  const covers = computed(
    () => !!part.value && (LISTS.has(part.value) || (part.value === "scan" && scan.pending.value)),
  );

  function toggle(next: PhonePart) {
    if (part.value === next) return close();
    part.value = next;
    if (next === "openings") {
      selection.value = undefined;
      tool.value = "opening";
    } else if (tool.value !== "select") tool.value = "select";
  }
  function close() {
    part.value = undefined;
    if (tool.value !== "room") tool.value = "select";
  }

  watch(tool, (now) => {
    if (SCAN_TOOLS.includes(now)) part.value = "scan";
    else if (now === "room" || (part.value === "openings" && now !== "opening"))
      part.value = undefined;
  });
  watch(
    () => scan.pending.value,
    (pending) => {
      if (pending) part.value = "scan";
      else if (!plan.value.underlay && part.value === "scan") part.value = undefined;
    },
  );
  watch(selection, (now, before) => {
    if (!phone.value) return;
    // A door is placed: what it needs next is its own bar.
    if (now?.kind === "opening" && tool.value === "opening") tool.value = "select";
    if (!part.value || part.value === "scan") return;
    // Another room can be measured with the same fields; anything picked from a list is shown.
    if (OF_SELECTION.has(part.value) && now?.kind === before?.kind) return;
    if (now || OF_SELECTION.has(part.value)) part.value = undefined;
  });
  watch(view, () => (part.value = undefined));

  // --- keeping the selection in sight -----------------------------------------------------------
  const selected = computed<Point[] | undefined>(() => {
    const { selectedRoom, selectedFurniture, selectedOpening } = editor;
    if (selectedRoom.value) return selectedRoom.value.outline;
    if (selectedFurniture.value) return footprint(selectedFurniture.value);
    const at = selectedOpening.value && placeOpening(plan.value.rooms, selectedOpening.value);
    return at && [at.a, at.b];
  });

  let frame = 0;
  function moveBy(x: number, y: number) {
    cancelAnimationFrame(frame);
    const { scale, offset } = viewport.value;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let last = viewport.value;
    const step = (now: number) => {
      // Someone moved the plan meanwhile: it is theirs.
      if (viewport.value !== last) return;
      const t = still ? 1 : Math.min(1, Math.max(0, (now - start) / REVEAL_MS));
      const eased = 1 - (1 - t) ** 3;
      viewport.value = { scale, offset: { x: offset.x + x * eased, y: offset.y + y * eased } };
      last = viewport.value;
      if (t < 1) frame = requestAnimationFrame(step);
    };
    step(start);
  }

  /** Moves the plan just as far as it takes to see the selected thing whole. */
  function reveal() {
    if (!phone.value || view.value !== "2d" || !selected.value || covers.value) return;
    const { width, height } = canvasSize.value;
    const points = selected.value.map((p) => toScreen(viewport.value, p));
    const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
    const top = Math.min(MARGIN_TOP, height / 4);
    const room = editor.selectedRoom.value;
    const larger =
      Math.max(...xs) - Math.min(...xs) > width ||
      Math.max(...ys) - Math.min(...ys) > height - 16 - top;
    // Its sizes are about the whole room.
    if (room && part.value === "size" && larger) return editor.showRoom(room);
    const x = past(Math.min(...xs), Math.max(...xs), MARGIN, width - MARGIN);
    const y = past(Math.min(...ys), Math.max(...ys), top, height - 16);
    if (Math.abs(x) > 1 || Math.abs(y) > 1) moveBy(x, y);
  }
  watch(
    () => [canvasSize.value.width, canvasSize.value.height],
    // The scan panel takes part of the plan's place: the template is fitted into the rest.
    () => (phone.value && part.value === "scan" && !covers.value ? editor.fitView() : reveal()),
  );
  onBeforeUnmount(() => cancelAnimationFrame(frame));

  return { phone, part, covers, toggle, close };
}

export type PhoneEditor = ReturnType<typeof usePhoneEditor>;
export const PhoneEditorKey: InjectionKey<PhoneEditor> = Symbol("PhoneEditor");
export function usePhoneParts(): PhoneEditor {
  const found = inject(PhoneEditorKey);
  if (!found) throw new Error("usePhoneParts() must be used inside the plan editor");
  return found;
}
