import { describe, expect, test } from "bun:test";
import { WALL_THICKNESS, wallPanels } from "./geometry.ts";

const rect = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

describe("wallPanels", () => {
  test("faces point into the room, whichever way it was drawn", () => {
    for (const outline of [rect(0, 0, 4000, 3000), rect(0, 0, 4000, 3000).toReversed()]) {
      const panels = wallPanels([outline]);
      expect(panels).toHaveLength(4);
      for (const { a, b, inward, thickness, extend } of panels) {
        const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        // The room's centre lies on the side the face points to.
        expect((2000 - middle.x) * inward.x + (1500 - middle.y) * inward.y).toBeGreaterThan(0);
        expect(thickness).toBe(WALL_THICKNESS);
        expect(extend).toEqual({ a: WALL_THICKNESS, b: WALL_THICKNESS });
      }
    }
  });

  test("a wall shared in part is split, each room keeping its own face", () => {
    const panels = wallPanels([rect(0, 0, 4000, 3000), rect(4000, 0, 3000, 2000)]);
    const onLine = panels.filter((p) => p.a.x === 4000 && p.b.x === 4000);
    expect(onLine.map((p) => [p.room, p.shared, Math.abs(p.b.y - p.a.y)])).toEqual([
      [0, true, 2000],
      [0, false, 1000],
      [1, true, 2000],
    ]);
    expect(onLine[0]!.inward.x).toBe(-onLine[2]!.inward.x);
  });

  test("walls either side of a scanned gap meet in its middle", () => {
    const panels = wallPanels([rect(0, 0, 4000, 3000), rect(4100, 0, 3000, 3000)]);
    const facing = panels.filter((p) => p.a.x === p.b.x && [4000, 4100].includes(p.a.x));
    expect(facing.map((p) => p.thickness)).toEqual([50, 50]);
  });

  test("bodies do not run on past an inside corner", () => {
    const l = [
      { x: 0, y: 0 },
      { x: 4000, y: 0 },
      { x: 4000, y: 2000 },
      { x: 2000, y: 2000 },
      { x: 2000, y: 4000 },
      { x: 0, y: 4000 },
    ];
    const inner = wallPanels([l]).find((p) => p.edge === 2)!;
    expect(inner.extend).toEqual({ a: WALL_THICKNESS, b: 0 });
  });
});
