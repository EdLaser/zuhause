import { containsPoint, footprint, type FurnitureItem, type Point } from "@zuhause/core";

export type Vec3 = [x: number, y: number, z: number];

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * How far from `target` a camera looking along −`direction` must stand to see every point.
 * `fov` is the vertical angle in degrees; `margin` is the share of the view left empty.
 */
export function fitDistance(
  points: readonly Vec3[],
  target: Vec3,
  direction: Vec3,
  fov: number,
  aspect: number,
  margin = 0.12,
): number {
  const back = unit(direction);
  // Straight down has no sideways of its own; any will do, so take the plan's x axis.
  const right = Math.abs(back[1]) > 0.9999 ? ([1, 0, 0] as Vec3) : unit(cross([0, 1, 0], back));
  const up = cross(back, right);
  const tanV = Math.tan((fov * Math.PI) / 360) * (1 - margin);
  const tanH = tanV * aspect;
  let distance = 0;
  for (const p of points) {
    const rel: Vec3 = [p[0] - target[0], p[1] - target[1], p[2] - target[2]];
    const near = dot(rel, back);
    distance = Math.max(
      distance,
      near + Math.abs(dot(rel, right)) / tanH,
      near + Math.abs(dot(rel, up)) / tanV,
    );
  }
  return distance;
}

const CORNER_INSET = 450;
const EYE_BLOCKING_HEIGHT = 1300;

/**
 * Where to stand to take in a room: the corner farthest from its middle, a step in from the
 * walls and not inside a tall piece. Also returns the middle to look at.
 */
export function standpoint(
  outline: readonly Point[],
  furniture: readonly FurnitureItem[],
): { from: Point; to: Point } {
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const mean = {
    x: outline.reduce((s, p) => s + p.x, 0) / outline.length,
    y: outline.reduce((s, p) => s + p.y, 0) / outline.length,
  };
  const box = {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
  const to = containsPoint(outline, box) ? box : mean;
  const tall = furniture.filter((f) => f.dimensions.height > EYE_BLOCKING_HEIGHT).map(footprint);
  const distance = (p: Point) => Math.hypot(p.x - to.x, p.y - to.y);
  const free = outline
    .map((corner) => {
      const l = distance(corner) || 1;
      // Diagonally in from the corner, but never past the middle.
      const t = Math.min(1, (CORNER_INSET * Math.SQRT2) / l);
      return { x: corner.x + (to.x - corner.x) * t, y: corner.y + (to.y - corner.y) * t };
    })
    .filter((p) => containsPoint(outline, p) && !tall.some((shape) => containsPoint(shape, p)))
    .toSorted((a, b) => distance(b) - distance(a));
  const from = free[0];
  // Standing on the very spot we look at has no direction: step back a little.
  return from && distance(from) > 1 ? { from, to } : { from: { x: to.x, y: to.y + 1 }, to };
}
