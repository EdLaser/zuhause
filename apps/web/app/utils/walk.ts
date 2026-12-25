import type { Point, TourStop } from "@zuhause/core";
import { headingTo, wrapAngle } from "./look-around.ts";

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export const pathLength = (path: readonly Point[]): number =>
  path.slice(1).reduce((sum, p, i) => sum + distance(path[i]!, p), 0);

/** The point `along` millimetres down a path; its ends beyond either end. */
export function pointOnPath(path: readonly Point[], along: number): Point {
  let left = Math.max(0, along);
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!];
    const length = distance(a, b);
    if (left < length) {
      const t = left / length;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    left -= length;
  }
  return path.at(-1)!;
}

/** What is left of a path after `along` millimetres, from there to its end. */
export function restOfPath(path: readonly Point[], along: number): Point[] {
  let passed = 0;
  const ahead = path.filter((p, i) => {
    if (i) passed += distance(path[i - 1]!, p);
    return passed > along;
  });
  return [pointOnPath(path, along), ...ahead];
}

/** Millimetres per second: brisk, because the way itself is not what people come to see. */
const SPEED = 2400;

/** How long a walk takes in seconds: never abrupt, and never a long wait. */
export const walkSeconds = (length: number): number => Math.min(5, Math.max(0.5, length / SPEED));

/** Starts and stops gently: progress from 0 to 1. */
export const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

/** Widest angle at which a stop still counts as lying in a direction. */
const SIDEWAYS = (50 * Math.PI) / 180;

/** The linked stop that lies in a direction, if any: where one step that way leads. */
export function stopTowards(
  stops: readonly TourStop[],
  from: TourStop,
  yaw: number,
): TourStop | undefined {
  let best: { stop: TourStop; off: number } | undefined;
  for (const link of from.links) {
    const stop = stops.find((s) => s.id === link.to);
    if (!stop) continue;
    // Through a door, one heads for the door first.
    const off = Math.abs(wrapAngle(headingTo(from.position, link.via[0] ?? stop.position) - yaw));
    if (off <= SIDEWAYS && (!best || off < best.off)) best = { stop, off };
  }
  return best?.stop;
}

/** The stop nearest to a point, among those of one room if given. */
export function nearestStop(
  stops: readonly TourStop[],
  p: Point,
  room?: string,
): TourStop | undefined {
  return stops
    .filter((s) => !room || s.room === room)
    .toSorted((a, b) => distance(a.position, p) - distance(b.position, p))[0];
}

const farthestFrom = (p: Point) => (a: Point, b: Point) => distance(b, p) - distance(a, p);

/** The stop of a room from which one sees most of it: the one farthest from its middle. */
export const overlook = (
  stops: readonly TourStop[],
  room: { id: string },
  middle: Point,
): TourStop | undefined =>
  stops
    .filter((s) => s.room === room.id)
    .toSorted((a, b) => farthestFrom(middle)(a.position, b.position))[0];

/** What to look at to see most of a room: its middle or, when standing there, the far corner. */
export const viewFrom = (from: Point, outline: readonly Point[], middle: Point): Point =>
  distance(from, middle) > 700 ? middle : outline.toSorted(farthestFrom(from))[0]!;
