import type { FurnitureCategory } from "@zuhause/core";

/** Display order and German names of the furniture categories. */
export const CATEGORIES: ReadonlyArray<{ value: FurnitureCategory; label: string }> = [
  { value: "seating", label: "Sitzmöbel" },
  { value: "beds", label: "Betten" },
  { value: "tables", label: "Tische" },
  { value: "storage", label: "Stauraum" },
  { value: "kitchen-bath", label: "Küche & Bad" },
  { value: "other", label: "Sonstiges" },
];

export const categoryLabel = (c: FurnitureCategory) =>
  CATEGORIES.find((x) => x.value === c)?.label ?? "Sonstiges";
