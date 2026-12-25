import type { FurnitureCategory } from "./schema.ts";

/**
 * Keywords per category, German and English, checked in this order so that compound words
 * resolve sensibly: "Küchenschrank" is kitchen, "Schlafsofa" a bed, "Couchtisch" a table,
 * "Schreibtischstuhl" seating.
 */
const KEYWORDS: Array<[FurnitureCategory, string[]]> = [
  [
    "kitchen-bath",
    [
      "küche",
      "kitchen",
      "waschmaschine",
      "trockner",
      "spüle",
      "kühlschrank",
      "herd",
      "geschirrspüler",
      "waschbecken",
      "badezimmer",
      "bathroom",
      "washing machine",
      "fridge",
      "dishwasher",
    ],
  ],
  ["tables", ["couchtisch", "sofatisch", "couch table", "sofa table"]],
  ["beds", ["bett", "bed", "matratze", "mattress", "schlafsofa", "boxspring"]],
  [
    "seating",
    [
      "sofa",
      "couch",
      "sessel",
      "stuhl",
      "chair",
      "bank",
      "bench",
      "hocker",
      "stool",
      "armchair",
      "ottoman",
      "pouf",
      "sitzer",
      "sitzgruppe",
    ],
  ],
  ["tables", ["tisch", "table", "desk", "konsole"]],
  [
    "storage",
    [
      "schrank",
      "regal",
      "kommode",
      "sideboard",
      "lowboard",
      "highboard",
      "vitrine",
      "wardrobe",
      "shelf",
      "shelving",
      "cabinet",
      "dresser",
      "garderobe",
      "bookcase",
      "kleiderstange",
    ],
  ],
];

/**
 * Guesses a category from texts in order of trust (e.g. the shop's own category first, then the
 * product name); the first text that matches decides.
 */
export function guessCategory(...texts: Array<string | undefined>): FurnitureCategory {
  for (const text of texts) {
    const t = text?.toLowerCase();
    if (!t) continue;
    for (const [category, words] of KEYWORDS) if (words.some((w) => t.includes(w))) return category;
  }
  return "other";
}
