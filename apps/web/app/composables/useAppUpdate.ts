/** A downloaded new version, waiting for the person to switch to it. */
export function useAppUpdate() {
  const pwa = usePWA();
  /** "Später" only closes the notice; the account page keeps offering the update. */
  const postponed = useState("update-postponed", () => false);
  const updating = useState("updating", () => false);
  const available = computed(() => pwa?.needRefresh === true);

  /** Switches to the new version, which reloads the page. Unsaved changes are kept (offline.ts). */
  async function update() {
    updating.value = true;
    await pwa?.updateServiceWorker(true);
  }

  return { available, postponed, updating, update };
}
