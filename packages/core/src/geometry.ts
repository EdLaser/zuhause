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

/**
 * Minimum translation to separate two overlapping convex polygons (separating axis theorem).
 * Returns the overlap depth and the unit direction in which `a` must move, or undefined
 * when they do not overlap.
 */
export function overlapDepth(
  a: readonly Point[],
  b: readonly Point[],
): { depth: number; direction: Point } | undefined {
  let best: { depth: number; direction: Point } | undefined;
  for (const polygon of [a, b]) {
    for (let i = 0; i < polygon.length; i++) {
      const p1 = polygon[i]!;
      const p2 = polygon[(i + 1) % polygon.length]!;
      const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (len < EPSILON) continue;
      const axis = { x: (p1.y - p2.y) / len, y: (p2.x - p1.x) / len };
      const [minA, maxA] = project(a, axis);
      const [minB, maxB] = project(b, axis);
      const pushNegative = maxA - minB;
      const pushPositive = maxB - minA;
      if (pushNegative <= EPSILON || pushPositive <= EPSILON) return undefined;
      const depth = Math.min(pushNegative, pushPositive);
      if (!best || depth < best.depth) {
        const sign = pushNegative < pushPositive ? -1 : 1;
        best = { depth, direction: { x: axis.x * sign, y: axis.y * sign } };
      }
    }
  }
  return best;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** How far the shape sticks out of the outline: the largest distance of an outside corner to the outline. */
export function protrusion(outline: readonly Point[], shape: readonly Point[]): number {
  let max = 0;
  for (const p of shape) {
    if (containsPoint(outline, p)) continue;
    let nearest = Infinity;
    for (let i = 0; i < outline.length; i++) {
      nearest = Math.min(
        nearest,
        distanceToSegment(p, outline[i]!, outline[(i + 1) % outline.length]!),
      );
    }
    max = Math.max(max, nearest);
  }
  return max;
}

export interface Segment {
  a: Point;
  b: Point;
}

/**
 * The outer walls of a set of rooms: every stretch of a room edge that no other room shares.
 * Edges count as shared where another room's edge lies on the same line (within `tolerance` mm)
 * and overlaps it, so a wall shared only in part is split into its outer and inner stretches.
 */
export function outerWalls(outlines: readonly (readonly Point[])[], tolerance = 1): Segment[] {
  const edges = outlines.map((outline) =>
    outline.map((a, i) => ({ a, b: outline[(i + 1) % outline.length]! })),
  );
  const result: Segment[] = [];
  edges.forEach((own, roomIndex) => {
    for (const { a, b } of own) {
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length <= tolerance) continue;
      const u = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
      const along = (p: Point) => (p.x - a.x) * u.x + (p.y - a.y) * u.y;
      const off = (p: Point) => Math.abs((p.x - a.x) * u.y - (p.y - a.y) * u.x);

      const covered: Array<[number, number]> = [];
      edges.forEach((other, otherIndex) => {
        if (otherIndex === roomIndex) return;
        for (const e of other) {
          if (off(e.a) > tolerance || off(e.b) > tolerance) continue;
          const t0 = Math.max(0, Math.min(along(e.a), along(e.b)));
          const t1 = Math.min(length, Math.max(along(e.a), along(e.b)));
          if (t1 - t0 > tolerance) covered.push([t0, t1]);
        }
      });
      covered.sort((p, q) => p[0] - q[0]);

      let from = 0;
      const emit = (t0: number, t1: number) => {
        if (t1 - t0 > tolerance)
          result.push({
            a: { x: a.x + u.x * t0, y: a.y + u.y * t0 },
            b: { x: a.x + u.x * t1, y: a.y + u.y * t1 },
          });
      };
      for (const [t0, t1] of covered) {
        if (t0 > from) emit(from, t0);
        from = Math.max(from, t1);
      }
      emit(from, length);
    }
  });
  return result;
}
