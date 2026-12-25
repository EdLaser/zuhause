import type { usePlanEditor } from "./usePlanEditor";

/** On-screen keyboards are taller than this; browser bars that come and go are not. */
const KEYBOARD_PX = 120;
/** From one length to the next no field has the focus for a moment. */
const BETWEEN_FIELDS_MS = 150;

/**
 * While a wall's length is typed on a touch screen, the keyboard leaves about half of the screen.
 * `area` is that part; the editor then shows only the room and its lengths in it.
 */
export function useKeyboardStrip(editor: ReturnType<typeof usePlanEditor>) {
  const { markedWall, selectedRoom, canvasSize, viewport, plan } = editor;
  const area = ref<{ top: number; height: number }>();
  /** The visible part of the page without a keyboard. */
  let open = { width: 0, height: 0 };
  let before: { plan: typeof plan.value; viewport: typeof viewport.value } | undefined;
  let leaving: ReturnType<typeof setTimeout> | undefined;

  function measure() {
    const visible = window.visualViewport!;
    // Zoomed in, less of the page is visible without any keyboard.
    const height = visible.height * visible.scale;
    const width = window.innerWidth;
    open = { width, height: Math.max(height, open.width === width ? open.height : 0) };
    const typing =
      markedWall.value !== undefined &&
      window.matchMedia("(pointer: coarse)").matches &&
      open.height - height > KEYBOARD_PX;
    area.value = typing ? { top: visible.offsetTop, height: visible.height } : undefined;
  }

  watch(markedWall, () => {
    clearTimeout(leaving);
    leaving = setTimeout(measure, markedWall.value === undefined ? BETWEEN_FIELDS_MS : 0);
  });

  // The plan is fitted once its own height has followed.
  watch(
    () => !!area.value,
    async (typing) => {
      if (!typing) return;
      before = { plan: plan.value, viewport: viewport.value };
      await nextTick();
      document.activeElement?.scrollIntoView({ block: "center" });
    },
  );
  watch([canvasSize, plan], () => {
    if (area.value) return editor.frameRoom(selectedRoom.value);
    if (!before) return;
    if (before.plan === plan.value) viewport.value = before.viewport;
    else editor.frameRoom(selectedRoom.value);
    before = undefined;
  });

  onMounted(() => {
    measure();
    window.visualViewport!.addEventListener("resize", measure);
    window.visualViewport!.addEventListener("scroll", measure);
  });
  onBeforeUnmount(() => {
    clearTimeout(leaving);
    window.visualViewport!.removeEventListener("resize", measure);
    window.visualViewport!.removeEventListener("scroll", measure);
  });
  return area;
}
