/** Phones, upright and on their side. */
export const PHONE_QUERY = "(max-width: 760px), (max-height: 500px) and (pointer: coarse)";

/** Whether the editor runs on a phone, where the plan has the screen and a bar holds the rest. */
export function usePhone() {
  const query = window.matchMedia(PHONE_QUERY);
  const phone = ref(query.matches);
  const update = () => (phone.value = query.matches);
  onMounted(() => query.addEventListener("change", update));
  onBeforeUnmount(() => query.removeEventListener("change", update));
  return phone;
}
