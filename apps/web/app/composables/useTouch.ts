/** Whether the person works with a finger, so hints name no keys and targets grow. */
export function useTouch() {
  const touch = ref(false);
  let query: MediaQueryList | undefined;
  const update = () => (touch.value = query!.matches);
  onMounted(() => {
    query = window.matchMedia("(pointer: coarse)");
    update();
    query.addEventListener("change", update);
  });
  onBeforeUnmount(() => query?.removeEventListener("change", update));
  return touch;
}
