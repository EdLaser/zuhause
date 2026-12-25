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

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Shortest distance between two segments; 0 where they cross or touch. */
export function segmentDistance(p: Segment, q: Segment): number {
  if (segmentsProperlyIntersect(p.a, p.b, q.a, q.b)) return 0;
  return Math.min(
    distanceToSegment(p.a, q.a, q.b),
    distanceToSegment(p.b, q.a, q.b),
    distanceToSegment(q.a, p.a, p.b),
    distanceToSegment(q.b, p.a, p.b),
  );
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

export interface WallStretch extends Segment {
  /** Index of the outline the stretch belongs to. */
  room: number;
  /** Index of the outline's edge it lies on. */
  edge: number;
  /** Another room has a wall on the same line here. */
  shared: boolean;
}

/**
 * Every room edge, split into the stretches another room shares and those it does not.
 * Edges count as shared where another room's edge lies on the same line (within `tolerance` mm)
 * and overlaps it.
 */
export function wallStretches(
  outlines: readonly (readonly Point[])[],
  tolerance = 1,
): WallStretch[] {
  const edges = outlines.map((outline) =>
    outline.map((a, i) => ({ a, b: outline[(i + 1) % outline.length]! })),
  );
  const result: WallStretch[] = [];
  edges.forEach((own, room) => {
    own.forEach(({ a, b }, edge) => {
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length <= tolerance) return;
      const u = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
      const along = (p: Point) => (p.x - a.x) * u.x + (p.y - a.y) * u.y;
      const off = (p: Point) => Math.abs((p.x - a.x) * u.y - (p.y - a.y) * u.x);

      const covered: Array<[number, number]> = [];
      edges.forEach((other, otherIndex) => {
        if (otherIndex === room) return;
        for (const e of other) {
          if (off(e.a) > tolerance || off(e.b) > tolerance) continue;
          const t0 = Math.max(0, Math.min(along(e.a), along(e.b)));
          const t1 = Math.min(length, Math.max(along(e.a), along(e.b)));
          if (t1 - t0 > tolerance) covered.push([t0, t1]);
        }
      });
      covered.sort((p, q) => p[0] - q[0]);

      let from = 0;
      const emit = (t0: number, t1: number, shared: boolean) => {
        if (t1 - t0 > tolerance)
          result.push({
            room,
            edge,
            shared,
            a: { x: a.x + u.x * t0, y: a.y + u.y * t0 },
            b: { x: a.x + u.x * t1, y: a.y + u.y * t1 },
          });
      };
      for (const [t0, t1] of covered) {
        emit(from, t0, false);
        emit(Math.max(from, t0), t1, true);
        from = Math.max(from, t1);
      }
      emit(from, length, false);
    });
  });
  return result;
}

/** The outer walls of a set of rooms: every stretch of a room edge that no other room shares. */
export const outerWalls = (outlines: readonly (readonly Point[])[], tolerance = 1): Segment[] =>
  wallStretches(outlines, tolerance).flatMap(({ a, b, shared }) => (shared ? [] : [{ a, b }]));

/** Thickness drawn for a wall with nothing behind it, in millimetres. Plans only hold inner faces. */
export const WALL_THICKNESS = 120;
const SHARED_WALL_THICKNESS = 20;

export interface WallPanel extends WallStretch {
  /** Unit normal of the wall face, pointing into its room. */
  inward: Point;
  /** How far the wall's body reaches out behind its face. */
  thickness: number;
  /** How far the body runs on past `a` and `b`, so that bodies close at outside corners. */
  extend: { a: number; b: number };
}

/** Distance from `p` along `dir` to the segment, or undefined when the ray misses it. */
export function rayDistance(p: Point, dir: Point, s: Segment): number | undefined {
  const e = { x: s.b.x - s.a.x, y: s.b.y - s.a.y };
  const det = e.x * dir.y - e.y * dir.x;
  if (Math.abs(det) < EPSILON) return undefined;
  const w = { x: s.a.x - p.x, y: s.a.y - p.y };
  const distance = (e.x * w.y - e.y * w.x) / det;
  const at = (dir.x * w.y - dir.y * w.x) / det;
  return distance > 0 && at >= 0 && at <= 1 ? distance : undefined;
}

/**
 * The walls of a set of rooms as solids for the 3D view. A wall stands behind its room's outline,
 * so measured floor area is never covered. Where another room follows closely (a scanned plan
 * keeps the gap between inner faces), both walls meet in the middle of the gap.
 */
export function wallPanels(outlines: readonly (readonly Point[])[]): WallPanel[] {
  const edges = outlines.flatMap((outline) =>
    outline.map((a, i) => ({ a, b: outline[(i + 1) % outline.length]! })),
  );
  return wallStretches(outlines).map((stretch) => {
    const { a, b, room, edge, shared } = stretch;
    const outline = outlines[room]!;
    const turn = signedArea(outline) > 0 ? 1 : -1;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const u = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
    const inward = { x: -u.y * turn, y: u.x * turn };
    if (shared)
      return Object.assign(stretch, {
        inward,
        thickness: SHARED_WALL_THICKNESS,
        extend: { a: 0, b: 0 },
      });

    const outward = { x: -inward.x, y: -inward.y };
    let thickness = WALL_THICKNESS;
    for (const t of [0.05, 0.5, 0.95]) {
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      for (const e of edges) {
        const gap = rayDistance(p, outward, e);
        if (gap !== undefined && gap > 1) thickness = Math.min(thickness, gap / 2);
      }
    }

    // Bodies only run on around outside corners, and never into another room.
    const n = outline.length;
    const extendAt = (end: Point, corner: number, sign: number) => {
      const c = outline[corner]!;
      if (Math.hypot(c.x - end.x, c.y - end.y) > 1) return 0;
      const before = outline[(corner + n - 1) % n]!;
      const after = outline[(corner + 1) % n]!;
      if (cross(before, c, after) * turn <= 0) return 0;
      const middle = {
        x: c.x + (u.x * sign + outward.x) * (thickness / 2),
        y: c.y + (u.y * sign + outward.y) * (thickness / 2),
      };
      return outlines.some((o) => containsPoint(o, middle)) ? 0 : thickness;
    };
    return Object.assign(stretch, {
      inward,
      thickness,
      extend: { a: extendAt(a, edge, -1), b: extendAt(b, (edge + 1) % n, 1) },
    });
  });
}
