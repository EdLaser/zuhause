import type { CatalogItem, CreateCatalogItem, UpdateCatalogItem } from "@zuhause/core";

/** The personal catalog, shared by every project and loaded once per session. */
export function useCatalog() {
  const api = useApi();
  const items = useState<CatalogItem[]>("catalog", () => []);
  const loaded = useState("catalog-loaded", () => false);

  /** Loads once per session; `force` reloads, e.g. when the catalog page opens. False on failure. */
  async function load(force = false): Promise<boolean> {
    if (loaded.value && !force) return true;
    try {
      items.value = await api.listCatalog();
      loaded.value = true;
      return true;
    } catch {
      // In the editor the catalog is an extra; callers decide whether to say so.
      return false;
    }
  }

  async function add(input: CreateCatalogItem) {
    const item = await api.addToCatalog(input);
    items.value = [item, ...items.value];
    return item;
  }

  async function update(id: string, patch: UpdateCatalogItem) {
    const item = await api.updateCatalogItem(id, patch);
    items.value = items.value.map((i) => (i.id === id ? item : i));
    return item;
  }

  async function remove(id: string) {
    const before = items.value;
    items.value = before.filter((i) => i.id !== id);
    try {
      await api.removeFromCatalog(id);
    } catch {
      items.value = before;
      throw new Error("remove failed");
    }
  }

  return { items, load, add, update, remove };
}
