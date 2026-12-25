import type { CatalogItem } from "@zuhause/core";
import { categoryLabel } from "./categories.ts";
import { formatCm, mmToCm } from "./units.ts";

export type CatalogSort = "newest" | "narrow" | "wide" | "name";
export const CATALOG_SORTS: ReadonlyArray<{ value: CatalogSort; label: string }> = [
  { value: "newest", label: "Neueste" },
  { value: "narrow", label: "Schmalste" },
  { value: "wide", label: "Breiteste" },
  { value: "name", label: "Name" },
];

/** The pieces that contain every word: in the name, shop, category or dimensions ("80x28"). */
export function searchCatalog(items: readonly CatalogItem[], query: string): CatalogItem[] {
  const words = query
    .toLocaleLowerCase("de")
    .replace(/(\d)\s*[x×]\s*(?=\d)/g, "$1x")
    .split(/\s+/)
    .filter(Boolean);
  return items.filter((item) => {
    const { width, depth, height } = item.dimensions;
    const text = [
      item.name,
      item.source.type === "shop" ? item.source.shop : "Eigene Maße",
      categoryLabel(item.category),
      [width, depth, height].map((mm) => formatCm(mmToCm(mm))).join("x"),
    ]
      .join(" ")
      .toLocaleLowerCase("de");
    return words.every((word) => text.includes(word));
  });
}

/** Items come newest first from the catalog. */
export function sortCatalog(items: readonly CatalogItem[], sort: CatalogSort): CatalogItem[] {
  const by: Record<CatalogSort, (a: CatalogItem, b: CatalogItem) => number> = {
    newest: () => 0,
    narrow: (a, b) => a.dimensions.width - b.dimensions.width,
    wide: (a, b) => b.dimensions.width - a.dimensions.width,
    name: (a, b) => a.name.localeCompare(b.name, "de", { numeric: true }),
  };
  return items.toSorted(by[sort]);
}
