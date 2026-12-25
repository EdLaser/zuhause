import type { CatalogItem } from "@zuhause/core";

export type Grouping = "shop" | "category";
export const OWN_MEASUREMENTS = "Eigene Maße";
const STORAGE_KEY = "zuhause:catalog-grouping";

/**
 * Groups catalog items by shop (pieces measured by hand last, as "Eigene Maße") or by category,
 * remembering the choice across pages and visits.
 */
export function useCatalogGrouping(items: Ref<readonly CatalogItem[]>) {
  const grouping = useState<Grouping>("catalog-grouping", () => "shop");
  onMounted(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "shop" || saved === "category") grouping.value = saved;
  });
  watch(grouping, (g) => localStorage.setItem(STORAGE_KEY, g));

  const options = [
    { value: "shop", label: "Nach Shop" },
    { value: "category", label: "Nach Kategorie" },
  ];
  /** v-model for akaza's ToggleGroup, which may emit an array, or nothing for the pressed half. */
  const model = computed({
    get: () => grouping.value,
    set: (v: unknown) =>
      (grouping.value = ((Array.isArray(v) ? v[0] : v) as Grouping) || grouping.value),
  });

  const groups = computed(() => {
    const byKey = new Map<string, CatalogItem[]>();
    const keyOf = (item: CatalogItem) =>
      grouping.value === "category"
        ? categoryLabel(item.category)
        : item.source.type === "shop"
          ? item.source.shop
          : OWN_MEASUREMENTS;
    for (const item of items.value) {
      const key = keyOf(item);
      byKey.set(key, [...(byKey.get(key) ?? []), item]);
    }
    const order =
      grouping.value === "category"
        ? CATEGORIES.map((c) => c.label)
        : [...byKey.keys()]
            .filter((k) => k !== OWN_MEASUREMENTS)
            .toSorted((a, b) => a.localeCompare(b, "de"))
            .concat(OWN_MEASUREMENTS);
    return order.filter((k) => byKey.has(k)).map((name) => ({ name, items: byKey.get(name)! }));
  });

  return { grouping, options, model, groups };
}
