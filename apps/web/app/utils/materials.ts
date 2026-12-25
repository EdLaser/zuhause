import type { FloorFinish, FurnitureFinish, StyleId, WallFinish } from "@zuhause/core";

/** Surface patterns drawn at real size; see `patternTexture` in plan-scene.ts. */
export type Pattern = "planks" | "herringbone" | "tiles" | "grain" | "speckle" | "weave";

export interface Finish {
  label: string;
  /** Custom property in main.css; swatches and the 3D view read the same one. A dyed piece has a hex code. */
  color: string;
  pattern?: Pattern;
  /** 0 mirror-smooth, 1 fully matt. */
  roughness: number;
}

/** `plane` takes the room's own colour from `roomPlane` instead of `color`. */
export const FLOORS: Record<FloorFinish, Finish> = {
  plane: { label: "Raumfarbe", color: "--paper", roughness: 1 },
  oak: { label: "Eiche, Dielen", color: "--mat-oak", pattern: "planks", roughness: 0.7 },
  herringbone: {
    label: "Eiche, Fischgrät",
    color: "--mat-oak",
    pattern: "herringbone",
    roughness: 0.65,
  },
  walnut: { label: "Nussbaum, Dielen", color: "--mat-walnut", pattern: "planks", roughness: 0.6 },
  tiles: { label: "Fliesen, hell", color: "--mat-tiles", pattern: "tiles", roughness: 0.35 },
  concrete: { label: "Beton", color: "--mat-concrete", pattern: "speckle", roughness: 0.85 },
  carpet: { label: "Teppich", color: "--mat-carpet", pattern: "weave", roughness: 1 },
};

export const WALLS: Record<WallFinish, Finish> = {
  white: { label: "Weiß", color: "--mat-white", roughness: 1 },
  cream: { label: "Creme", color: "--mat-wall-cream", roughness: 1 },
  grey: { label: "Grau", color: "--mat-wall-grey", roughness: 1 },
  sage: { label: "Salbei", color: "--mat-wall-sage", roughness: 1 },
  clay: { label: "Ton", color: "--mat-wall-clay", roughness: 1 },
  navy: { label: "Nachtblau", color: "--mat-wall-navy", roughness: 1 },
};

export const FURNITURE_FINISHES: Record<FurnitureFinish, Finish> = {
  white: { label: "Weiß", color: "--mat-white", roughness: 0.6 },
  oak: { label: "Eiche", color: "--mat-oak", pattern: "grain", roughness: 0.7 },
  walnut: { label: "Nussbaum", color: "--mat-walnut", pattern: "grain", roughness: 0.6 },
  black: { label: "Schwarz", color: "--mat-black", roughness: 0.5 },
  linen: { label: "Leinen", color: "--mat-linen", pattern: "weave", roughness: 1 },
  "grey-fabric": {
    label: "Stoff, grau",
    color: "--mat-grey-fabric",
    pattern: "weave",
    roughness: 1,
  },
  "green-velvet": { label: "Samt, grün", color: "--mat-green-velvet", roughness: 0.85 },
  "cognac-leather": { label: "Leder, cognac", color: "--mat-cognac-leather", roughness: 0.5 },
};

export const STYLE_LABELS: Record<StyleId, string> = {
  drawing: "Zeichnung",
  nordic: "Nordisch",
  natural: "Natur",
  classic: "Klassisch",
  industrial: "Industrie",
};
