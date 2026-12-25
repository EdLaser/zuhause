/**
 * Runs one save at a time and says when it failed. Buttons stay enabled meanwhile, because a
 * disabled one would lose the keyboard focus; a second press is ignored.
 */
export function useSaving(message = "Speichern hat nicht geklappt. Versuch es noch einmal.") {
  const saving = ref(false);
  const error = ref<string>();

  /** True when `task` went through. */
  async function run(task: () => unknown): Promise<boolean> {
    if (saving.value) return false;
    saving.value = true;
    error.value = undefined;
    try {
      await task();
      return true;
    } catch {
      error.value = message;
      return false;
    } finally {
      saving.value = false;
    }
  }
  return { saving, error, run };
}
