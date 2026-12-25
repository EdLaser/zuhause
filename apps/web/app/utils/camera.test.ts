import { describe, expect, test } from "bun:test";
import type { FurnitureItem } from "@zuhause/core";
import { fitDistance, standpoint } from "./camera.ts";

const wardrobe = (x: number, y: number): FurnitureItem => ({
  id: `${x}-${y}`,
  name: "Schrank",
  dimensions: { width: 1500, depth: 1500, height: 2200 },
  position: { x, y },
  rotation: 0,
  source: { type: "manual" },
});

describe("fitDistance", () => {
  test("straight down, the wider side decides", () => {
    const points = [
      [-2, 0, -1],
      [2, 0, 1],
    ] as [number, number, number][];
    // 90° up and down sees as far to the side as the camera is high.
    expect(fitDistance(points, [0, 0, 0], [0, 1, 0], 90, 1, 0)).toBeCloseTo(2);
    expect(fitDistance(points, [0, 0, 0], [0, 1, 0], 90, 4, 0)).toBeCloseTo(1);
  });

  test("points nearer to the camera push it back", () => {
    expect(fitDistance([[0, 1, 1]], [0, 0, 0], [0, 0, 1], 90, 1, 0)).toBeCloseTo(2);
  });
});

describe("standpoint", () => {
  const outline = [
    { x: 0, y: 0 },
    { x: 4000, y: 0 },
    { x: 4000, y: 3000 },
    { x: 0, y: 3000 },
  ];
  test("stands in a corner and looks at the middle", () => {
    const { from, to } = standpoint(outline, []);
    expect(to).toEqual({ x: 2000, y: 1500 });
    expect(Math.hypot(from.x - to.x, from.y - to.y)).toBeGreaterThan(1500);
  });

  test("never stands inside a wardrobe", () => {
    const pieces = [wardrobe(750, 750), wardrobe(3250, 750), wardrobe(750, 2250)];
    const { from } = standpoint(outline, pieces);
    expect(from.x).toBeGreaterThan(2000);
    expect(from.y).toBeGreaterThan(1500);
  });
});
