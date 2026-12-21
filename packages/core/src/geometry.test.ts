import { describe, expect, test } from "bun:test";
import {
  area,
  containsPoint,
  convexPolygonsOverlap,
  outerWalls,
  findCollisions,
  fitsInside,
  footprint,
} from "./geometry.ts";
import type { FurnitureItem, Point } from "./schema.ts";

const square = (size: number, x = 0, y = 0): Point[] => [
  { x, y },
  { x: x + size, y },
  { x: x + size, y: y + size },
  { x, y: y + size },
];

// L-shaped room: 4m x 4m with the top-right 2m x 2m quadrant cut out.
const lRoom: Point[] = [
  { x: 0, y: 0 },
  { x: 2000, y: 0 },
  { x: 2000, y: 2000 },
  { x: 4000, y: 2000 },
  { x: 4000, y: 4000 },
  { x: 0, y: 4000 },
];

const item = (id: string, x: number, y: number, rotation = 0): FurnitureItem => ({
  id,
  name: id,
  dimensions: { width: 1000, depth: 500, height: 800 },
  position: { x, y },
  rotation,
  source: { type: "manual" },
});

describe("area", () => {
  test("square", () => expect(area(square(3000))).toBe(9_000_000));
  test("L-shaped room", () => expect(area(lRoom)).toBe(12_000_000));
});

describe("containsPoint", () => {
  test("inside, outside and on the edge", () => {
    expect(containsPoint(lRoom, { x: 1000, y: 1000 })).toBe(true);
    expect(containsPoint(lRoom, { x: 3000, y: 1000 })).toBe(false);
    expect(containsPoint(lRoom, { x: 0, y: 2000 })).toBe(true);
  });
});

describe("footprint", () => {
  test("rotating by 90 degrees swaps width and depth", () => {
    const corners = footprint(item("a", 0, 0, 90));
    const xs = corners.map((p) => p.x);
    const ys = corners.map((p) => p.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(500);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(1000);
  });
});

describe("convexPolygonsOverlap", () => {
  test("overlapping, touching and separate", () => {
    expect(convexPolygonsOverlap(square(10), square(10, 5, 5))).toBe(true);
    expect(convexPolygonsOverlap(square(10), square(10, 10, 0))).toBe(false);
    expect(convexPolygonsOverlap(square(10), square(10, 20, 20))).toBe(false);
  });
});

describe("fitsInside", () => {
  test("piece in the solid part of an L-shaped room fits", () => {
    expect(fitsInside(lRoom, footprint(item("a", 1000, 1000)))).toBe(true);
  });
  test("piece reaching into the cut-out does not fit", () => {
    expect(fitsInside(lRoom, footprint(item("a", 2200, 1900)))).toBe(false);
  });
  test("piece spanning the inner corner does not fit even with all corners inside", () => {
    // Every corner is inside the room, but the top-right edge cuts through the cut-out.
    const diamond: Point[] = [
      { x: 1900, y: 1500 },
      { x: 2600, y: 2200 },
      { x: 1900, y: 2900 },
      { x: 1200, y: 2200 },
    ];
    expect(diamond.every((p) => containsPoint(lRoom, p))).toBe(true);
    expect(fitsInside(lRoom, diamond)).toBe(false);
  });
});

describe("findCollisions", () => {
  test("reports overlapping pairs only", () => {
    const items = [item("a", 0, 0), item("b", 800, 0), item("c", 5000, 5000)];
    expect(findCollisions(items)).toEqual([["a", "b"]]);
  });
});

const rect = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
const total = (segments: { a: { x: number; y: number }; b: { x: number; y: number } }[]) =>
  segments.reduce((sum, s) => sum + Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), 0);

describe("outerWalls", () => {
  test("a single room is all outer wall", () => {
    expect(total(outerWalls([rect(0, 0, 4000, 3000)]))).toBeCloseTo(14_000);
  });

  test("a fully shared wall is inner on both sides", () => {
    const walls = outerWalls([rect(0, 0, 4000, 3000), rect(4000, 0, 2000, 3000)]);
    expect(total(walls)).toBeCloseTo(2 * 6000 + 2 * 3000);
    expect(walls.some((s) => s.a.x === 4000 && s.b.x === 4000)).toBe(false);
  });

  test("a partly shared wall keeps its unshared stretch", () => {
    // The small room covers only the lower 1000 mm of the big room's right wall.
    const walls = outerWalls([rect(0, 0, 4000, 3000), rect(4000, 2000, 2000, 1000)]);
    const right = walls.filter((s) => s.a.x === 4000 && s.b.x === 4000);
    expect(right).toHaveLength(1);
    expect(Math.abs(right[0]!.b.y - right[0]!.a.y)).toBeCloseTo(2000);
  });
});
