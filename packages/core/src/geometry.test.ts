import { describe, expect, test } from "bun:test";
import {
  area,
  containsPoint,
  convexPolygonsOverlap,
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
