import type { Dimensions } from "@zuhause/core";

export interface LibraryPiece {
  name: string;
  /** Millimetres. */
  dimensions: Dimensions;
}

/** Common pieces in typical German retail sizes, as a quick start before measuring your own. */
export const LIBRARY: readonly LibraryPiece[] = [
  { name: "Sofa, 3-Sitzer", dimensions: { width: 2200, depth: 950, height: 850 } },
  { name: "Sofa, 2-Sitzer", dimensions: { width: 1700, depth: 900, height: 850 } },
  { name: "Sessel", dimensions: { width: 800, depth: 850, height: 800 } },
  { name: "Couchtisch", dimensions: { width: 1100, depth: 600, height: 450 } },
  { name: "TV-Lowboard", dimensions: { width: 1800, depth: 400, height: 500 } },
  { name: "Bücherregal", dimensions: { width: 800, depth: 300, height: 2000 } },
  { name: "Esstisch", dimensions: { width: 1400, depth: 800, height: 750 } },
  { name: "Stuhl", dimensions: { width: 450, depth: 520, height: 900 } },
  { name: "Schreibtisch", dimensions: { width: 1400, depth: 700, height: 750 } },
  { name: "Doppelbett 160", dimensions: { width: 1650, depth: 2100, height: 450 } },
  { name: "Einzelbett 90", dimensions: { width: 950, depth: 2050, height: 450 } },
  { name: "Nachttisch", dimensions: { width: 450, depth: 400, height: 550 } },
  { name: "Kleiderschrank", dimensions: { width: 2000, depth: 600, height: 2200 } },
  { name: "Kommode", dimensions: { width: 1200, depth: 450, height: 800 } },
  { name: "Waschmaschine", dimensions: { width: 600, depth: 600, height: 850 } },
];

/** Cell size in millimetres that fits every given piece at one scale, with a margin. */
export const libraryScale = (pieces: readonly LibraryPiece[]) =>
  Math.max(...pieces.flatMap((p) => [p.dimensions.width, p.dimensions.depth])) * 1.15;
