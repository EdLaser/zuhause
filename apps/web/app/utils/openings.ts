import type { Opening, OpeningKind } from "@zuhause/core";

export interface OpeningPreset {
  label: string;
  /** Millimetres; the clear size of common German doors and windows. */
  opening: Pick<Opening, "kind" | "width" | "height" | "sill">;
}

/** Common sizes to start from; every opening can be measured and corrected afterwards. */
export const OPENING_PRESETS: readonly OpeningPreset[] = [
  { label: "Zimmertür", opening: { kind: "door", width: 860, height: 1985, sill: 0 } },
  { label: "Schmale Tür", opening: { kind: "door", width: 735, height: 1985, sill: 0 } },
  { label: "Breite Tür", opening: { kind: "door", width: 985, height: 1985, sill: 0 } },
  { label: "Durchgang", opening: { kind: "passage", width: 1000, height: 2100, sill: 0 } },
  { label: "Fenster", opening: { kind: "window", width: 1200, height: 1300, sill: 900 } },
  { label: "Kleines Fenster", opening: { kind: "window", width: 600, height: 900, sill: 1200 } },
  { label: "Fenstertür", opening: { kind: "window", width: 900, height: 2100, sill: 0 } },
];

const KIND_LABELS: Record<OpeningKind, string> = {
  door: "Tür",
  window: "Fenster",
  passage: "Durchgang",
};

export const openingLabel = (o: Pick<Opening, "kind" | "sill">) =>
  o.kind === "window" && o.sill === 0 ? "Fenstertür" : KIND_LABELS[o.kind];
