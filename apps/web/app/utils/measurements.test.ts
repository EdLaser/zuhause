import { describe, expect, test } from "bun:test";
import type { FurnitureItem } from "@zuhause/core";
import {
  boxesOverlap,
  formatSize,
  missingSizesNote,
  placeLabels,
  sizesOnPiece,
  turnedSize,
  uprightAngle,
} from "./measurements.ts";

const sofa: FurnitureItem = {
  id: "sofa",
  name: "Sofa",
  dimensions: { width: 2200, depth: 955, height: 850 },
  position: { x: 0, y: 0 },
  rotation: 0,
  source: { type: "manual" },
};

const label = (id: string, ...spots: { x: number; y: number }[]) => ({ id, w: 40, h: 10, spots });

describe("measurements", () => {
  test("sizes are written in centimetres with a decimal comma", () => {
    expect(formatSize(sofa.dimensions)).toBe("220 × 95,5 × 85 cm");
  });

  test("text runs along the piece's width and is never upside down", () => {
    expect([0, 45, 90, 135, 180, 270, -90].map(uprightAngle)).toEqual([
      0, 45, -90, -45, 0, -90, -90,
    ]);
    const size = turnedSize({ w: 100, h: 20 }, -90);
    expect(size.w).toBeCloseTo(20);
    expect(size.h).toBeCloseTo(100);
  });

  test("the less space on a piece, the shorter the text", () => {
    const first = (scale: number) => sizesOnPiece(sofa, scale)[0]?.lines;
    expect(first(0.2)).toEqual(["220 × 95,5 × 85 cm"]);
    expect(first(0.04)).toEqual(["220 × 95,5"]);
    expect(first(0.01)).toBeUndefined();
    const armchair = { ...sofa, dimensions: { width: 800, depth: 850, height: 800 } };
    expect(sizesOnPiece(armchair, 0.1)[0]?.lines).toEqual(["80 × 85", "80 hoch"]);
  });

  test("every spot keeps the text on the piece, also when it is turned", () => {
    for (const rotation of [0, 30, 90, 200])
      for (const { w, h, angle, spots } of sizesOnPiece({ ...sofa, rotation }, 0.15))
        for (const s of spots) {
          const rad = (-angle * Math.PI) / 180;
          const x = s.x * Math.cos(rad) - s.y * Math.sin(rad);
          const y = s.x * Math.sin(rad) + s.y * Math.cos(rad);
          expect(Math.abs(x) + w / 2).toBeLessThanOrEqual(1100 * 0.15);
          expect(Math.abs(y) + h / 2).toBeLessThanOrEqual(477.5 * 0.15);
        }
  });

  test("labels take the next free spot or are left out", () => {
    const placed = placeLabels(
      [
        label("first", { x: 50, y: 50 }),
        label("moves", { x: 60, y: 50 }, { x: 60, y: 65 }),
        label("covered", { x: 50, y: 55 }),
        label("outside", { x: 5, y: 80 }),
      ],
      { x: 0, y: 0, width: 100, height: 100 },
    );
    expect(placed.map((p) => [p.id, p.at.y])).toEqual([
      ["first", 50],
      ["moves", 65],
    ]);
    expect(boxesOverlap(placed[0]!.at, placed[1]!.at)).toBe(false);
  });

  test("says how many sizes are missing", () => {
    expect(missingSizesNote(0)).toBeUndefined();
    expect(missingSizesNote(1)).toStartWith("1 Möbelmaß passt nicht");
    expect(missingSizesNote(3)).toStartWith("3 Möbelmaße passen nicht");
  });
});
