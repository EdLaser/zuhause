import type { CatalogItem, CreateCatalogItem, UpdateCatalogItem } from "@zuhause/core";

/** The personal catalog, shared by every project and loaded once per session. */
export function useCatalog() {
  const api = useApi();
  const items = useState<CatalogItem[]>("catalog", () => []);
  const loaded = useState("catalog-loaded", () => false);
  /** The piece removed last and where it stood, until it is taken back or the page is left. */
  const removed = useState<{ item: CatalogItem; index: number } | undefined>(
    "catalog-removed",
    () => undefined,
  );
  /** The catalog with the removed piece still in its place, to offer taking it back there. */
  const listed = computed(() =>
    removed.value ? items.value.toSpliced(removed.value.index, 0, removed.value.item) : items.value,
  );
  const isRemoved = (id: string) => removed.value?.item.id === id;

  /** Loads once per session; `force` reloads, e.g. when the catalog page opens. False on failure. */
  async function load(force = false): Promise<boolean> {
    if (loaded.value && !force) return true;
    try {
      items.value = await api.listCatalog();
      removed.value = undefined;
      loaded.value = true;
      return true;
    } catch {
      // In the editor the catalog is an extra; callers decide whether to say so.
      return false;
    }
  }

  async function add(input: CreateCatalogItem) {
    const item = await api.addToCatalog(input);
    if (removed.value) removed.value = { ...removed.value, index: removed.value.index + 1 };
    items.value = [item, ...items.value];
    return item;
  }

  async function update(id: string, patch: UpdateCatalogItem) {
    const item = await api.updateCatalogItem(id, patch);
    items.value = items.value.map((i) => (i.id === id ? item : i));
    return item;
  }

  async function remove(id: string) {
    await api.removeFromCatalog(id);
    const index = items.value.findIndex((i) => i.id === id);
    const item = items.value[index];
    if (!item) return;
    items.value = items.value.toSpliced(index, 1);
    removed.value = { item, index };
  }

  /** Takes the last removal back: the piece is stored anew and stands where it stood. */
  async function restore() {
    if (!removed.value) return undefined;
    const { id: _id, createdAt: _createdAt, ...input } = removed.value.item;
    const item = await api.addToCatalog(input);
    items.value = items.value.toSpliced(removed.value?.index ?? 0, 0, item);
    removed.value = undefined;
    return item;
  }
  const forgetRemoved = () => (removed.value = undefined);

  return {
    items,
    listed,
    loaded: readonly(loaded),
    isRemoved,
    load,
    add,
    update,
    remove,
    restore,
    forgetRemoved,
  };
}
