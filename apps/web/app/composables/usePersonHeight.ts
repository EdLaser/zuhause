const STORAGE_KEY = "zuhause:person-height";
const possible = (mm: number) => mm >= PERSON_HEIGHT.min && mm <= PERSON_HEIGHT.max;

/**
 * Body height in millimetres of the person walking through the room tour. It belongs to whoever
 * looks, not to the plan, so it is remembered on the device and works on shared plans too.
 */
export function usePersonHeight() {
  const height = useState("person-height", () => PERSON_HEIGHT.usual);
  onMounted(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    if (possible(saved)) height.value = saved;
  });
  function setHeight(mm: number) {
    if (!possible(mm)) return;
    height.value = mm;
    localStorage.setItem(STORAGE_KEY, String(mm));
  }
  return { height, setHeight };
}
