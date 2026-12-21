import type { FurnitureItem, Point } from "./schema.ts";

const EPSILON = 1e-9;

/** Signed area (shoelace formula); positive when points run clockwise in y-down coordinates. */
export function signedArea(polygon: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function area(polygon: readonly Point[]): number {
  return Math.abs(signedArea(polygon));
}

/** Ray-casting test. Points exactly on the edge count as inside. */
export function containsPoint(polygon: readonly Point[], p: Point): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (onSegment(a, b, p)) return true;
    const crosses =
      a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function onSegment(a: Point, b: Point, p: Point): boolean {
  return (
    Math.abs(cross(a, b, p)) < EPSILON &&
    p.x >= Math.min(a.x, b.x) - EPSILON &&
    p.x <= Math.max(a.x, b.x) + EPSILON &&
    p.y >= Math.min(a.y, b.y) - EPSILON &&
    p.y <= Math.max(a.y, b.y) + EPSILON
  );
}

/** True when the segments cross at a single interior point (touching ends do not count). */
function segmentsProperlyIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return (
    ((d1 > EPSILON && d2 < -EPSILON) || (d1 < -EPSILON && d2 > EPSILON)) &&
    ((d3 > EPSILON && d4 < -EPSILON) || (d3 < -EPSILON && d4 > EPSILON))
  );
}

/** Corners of a furniture item's footprint, rotated around its centre. */
export function footprint(
  item: Pick<FurnitureItem, "position" | "rotation" | "dimensions">,
): Point[] {
  const { width, depth } = item.dimensions;
  const rad = (item.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = width / 2;
  const hd = depth / 2;
  const corners: Point[] = [
    { x: -hw, y: -hd },
    { x: hw, y: -hd },
    { x: hw, y: hd },
    { x: -hw, y: hd },
  ];
  return corners.map(({ x, y }) => ({
    x: item.position.x + x * cos - y * sin,
    y: item.position.y + x * sin + y * cos,
  }));
}

/** Separating-axis test for two convex polygons. Polygons that only touch do not overlap. */
export function convexPolygonsOverlap(a: readonly Point[], b: readonly Point[]): boolean {
  for (const polygon of [a, b]) {
    for (let i = 0; i < polygon.length; i++) {
      const p1 = polygon[i]!;
      const p2 = polygon[(i + 1) % polygon.length]!;
      const axis = { x: p1.y - p2.y, y: p2.x - p1.x };
      const [minA, maxA] = project(a, axis);
      const [minB, maxB] = project(b, axis);
      if (maxA <= minB + EPSILON || maxB <= minA + EPSILON) return false;
    }
  }
  return true;
}

function project(polygon: readonly Point[], axis: Point): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of polygon) {
    const v = p.x * axis.x + p.y * axis.y;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

/**
 * True when the convex shape lies fully inside the (possibly concave) room outline:
 * every corner is inside and no edge of the shape crosses a wall.
 */
export function fitsInside(outline: readonly Point[], shape: readonly Point[]): boolean {
  if (!shape.every((p) => containsPoint(outline, p))) return false;
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i]!;
    const b = shape[(i + 1) % shape.length]!;
    for (let j = 0; j < outline.length; j++) {
      const c = outline[j]!;
      const d = outline[(j + 1) % outline.length]!;
      if (segmentsProperlyIntersect(a, b, c, d)) return false;
    }
  }
  return true;
}

/** Pairs of furniture ids whose footprints overlap. */
export function findCollisions(items: readonly FurnitureItem[]): Array<[string, string]> {
  const shapes = items.map((item) => ({ id: item.id, shape: footprint(item) }));
  const collisions: Array<[string, string]> = [];
  for (let i = 0; i < shapes.length; i++) {
    for (let j = i + 1; j < shapes.length; j++) {
      if (convexPolygonsOverlap(shapes[i]!.shape, shapes[j]!.shape)) {
        collisions.push([shapes[i]!.id, shapes[j]!.id]);
      }
    }
  }
  return collisions;
}
