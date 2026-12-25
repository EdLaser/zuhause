import type { Ref } from "vue";
import type { usePlanEditor } from "./usePlanEditor";

/** On-screen keyboards are taller than this; browser bars that come and go are not. */
const KEYBOARD_PX = 120;
/** From one length to the next no field has the focus for a moment. */
const BETWEEN_FIELDS_MS = 150;

/**
 * While something is typed on a touch screen, the keyboard leaves about half of the screen. `area`
 * is that part; the editor then shows only the plan and the fields in it. `typing` tells whether
 * one of those fields has the focus.
 */
export function useKeyboardStrip(
  editor: ReturnType<typeof usePlanEditor>,
  typing: Readonly<Ref<boolean>>,
) {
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
    const covered =
      typing.value &&
      window.matchMedia("(pointer: coarse)").matches &&
      open.height - height > KEYBOARD_PX;
    area.value = covered ? { top: visible.offsetTop, height: visible.height } : undefined;
  }

  watch(typing, () => {
    clearTimeout(leaving);
    leaving = setTimeout(measure, typing.value ? 0 : BETWEEN_FIELDS_MS);
  });

  // The plan is fitted once its own height has followed.
  watch(
    () => !!area.value,
    async (covered) => {
      if (!covered) return;
      before = { plan: plan.value, viewport: viewport.value };
      await nextTick();
      document.activeElement?.scrollIntoView({ block: "center" });
    },
  );
  watch([canvasSize, plan], () => {
    if (area.value) {
      if (markedWall.value !== undefined) editor.frameRoom(selectedRoom.value);
      return;
    }
    if (!before) return;
    if (before.plan === plan.value) viewport.value = before.viewport;
    else if (selectedRoom.value) editor.showRoom(selectedRoom.value);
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
