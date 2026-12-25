import type { CreatePalette, Palette, UpdatePalette } from "@zuhause/core";

/** The person's own colour palettes, shared by every project and loaded once per session. */
export function usePalettes() {
  const api = useApi();
  const palettes = useState<Palette[]>("palettes", () => []);
  const loaded = useState("palettes-loaded", () => false);

  /** False when they could not be loaded. */
  async function load(): Promise<boolean> {
    if (loaded.value) return true;
    try {
      palettes.value = await api.listPalettes();
      loaded.value = true;
      return true;
    } catch {
      return false;
    }
  }

  async function add(input: CreatePalette) {
    const palette = await api.addPalette(input);
    palettes.value = [...palettes.value, palette];
  }

  async function update(id: string, patch: UpdatePalette) {
    const palette = await api.updatePalette(id, patch);
    palettes.value = palettes.value.map((p) => (p.id === id ? palette : p));
  }

  async function remove(id: string) {
    await api.removePalette(id);
    palettes.value = palettes.value.filter((p) => p.id !== id);
  }

  return { palettes, load, add, update, remove };
}
