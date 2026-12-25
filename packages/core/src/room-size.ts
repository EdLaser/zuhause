import { segmentDistance, signedArea } from "./geometry.ts";
import { facingWalls, fitOpening, roomEdge } from "./openings.ts";
import type { Opening, Plan, Point, Room } from "./schema.ts";

/** No wall gets shorter than this, so a room cannot be pushed together to nothing. */
const MIN_WALL = 100;
/** Sine of the angle up to which two walls count as running in one line. */
const STRAIGHT = 0.02;

/** Why a wall cannot go somewhere: the room would lose its shape, or a door or window its place. */
export type ResizeRefusal = "shape" | "opening";

type Outline = Point[];

const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const plus = (p: Point, dir: Point, by: number): Point => ({
  x: p.x + dir.x * by,
  y: p.y + dir.y * by,
});
const rounded = (p: Point): Point => ({ x: Math.round(p.x), y: Math.round(p.y) });
const wrap = (i: number, n: number) => ((i % n) + n) % n;

/** Where the line through `p` along `u` meets the line through `q` along `v`. */
const meet = (p: Point, u: Point, q: Point, v: Point) =>
  plus(p, u, cross(minus(q, p), v) / cross(u, v));

/** Edges that run on in one line with `edge`, in order: corners within a straight wall do not count. */
function straightRun(outline: Outline, edge: number): number[] {
  const n = outline.length;
  const along = (i: number) => roomEdge({ outline }, wrap(i, n))?.along;
  const own = along(edge);
  const inLine = (i: number) => {
    const other = along(i);
    return !own || !other || (Math.abs(cross(own, other)) < STRAIGHT && dot(own, other) > 0);
  };
  const run = [edge];
  while (run.length < n && inLine(run[0]! - 1)) run.unshift(run[0]! - 1);
  while (run.length < n && inLine(run.at(-1)! + 1)) run.push(run.at(-1)! + 1);
  return run.map((i) => wrap(i, n));
}

/** Every wall still runs the way it did, is long enough, and touches only its neighbours. */
function keepsShape(before: Outline, after: Outline): boolean {
  if (signedArea(before) > 0 !== signedArea(after) > 0) return false;
  const n = after.length;
  const edges = after.map((a, i) => ({ a, b: after[(i + 1) % n]! }));
  return edges.every((e, i) => {
    const old = minus(before[(i + 1) % n]!, before[i]!);
    const now = minus(e.b, e.a);
    const length = Math.hypot(now.x, now.y);
    // A wall that was shorter to begin with may stay, but not shrink.
    if (dot(old, now) <= 0 || length < Math.min(MIN_WALL, Math.hypot(old.x, old.y) - 1))
      return false;
    return edges.every(
      (other, j) => j <= i + 1 || (i === 0 && j === n - 1) || segmentDistance(e, other) > 0,
    );
  });
}

/** The outline with one wall moved out of the room by `by`; the walls next to it get longer or shorter. */
function moveEdge(outline: Outline, edge: number, by: number): Point[] | undefined {
  const n = outline.length;
  const run = straightRun(outline, edge);
  const own = roomEdge({ outline }, edge);
  const before = roomEdge({ outline }, wrap(run[0]! - 1, n));
  const after = roomEdge({ outline }, wrap(run.at(-1)! + 1, n));
  if (!own || !before || !after) return undefined;
  const moved = outline.map((p) => ({ ...p }));
  // Corners within the wall go straight out, those at its ends slide along the walls next to it.
  for (const i of run) moved[i] = rounded(plus(outline[i]!, own.inward, -by));
  const first = moved[run[0]!]!;
  const end = wrap(run.at(-1)! + 1, n);
  const last = plus(outline[end]!, own.inward, -by);
  moved[run[0]!] = rounded(meet(first, own.along, before.a, before.along));
  moved[end] = rounded(meet(last, own.along, after.b, after.along));
  return moved;
}

/** Puts changed outlines into the plan. Doors and windows keep their place in the apartment. */
function withOutlines(plan: Plan, outlines: ReadonlyMap<string, Point[]>): Plan | ResizeRefusal {
  for (const room of plan.rooms) {
    const next = outlines.get(room.id);
    if (next && !keepsShape(room.outline, next)) return "shape";
  }
  const next: Plan = {
    ...plan,
    rooms: plan.rooms.map((r) => ({ ...r, outline: outlines.get(r.id) ?? r.outline })),
  };
  if (!plan.openings) return next;

  const shifted = plan.openings.map((o): Opening => {
    const was = outlines.has(o.room) && edgeOf(plan.rooms, o);
    const now = was && edgeOf(next.rooms, o);
    if (!was || !now) return o;
    const at = Math.max(0, Math.round(dot(minus(plus(was.a, was.along, o.at), now.a), now.along)));
    return at === o.at ? o : { ...o, at };
  });
  next.openings = shifted;
  for (const [i, opening] of shifted.entries()) {
    if (!outlines.has(opening.room)) continue;
    const fitted = fitOpening(next, opening);
    // What did not fit before the change is no reason to refuse it.
    if (!fitted && fitOpening(plan, plan.openings[i]!)) return "opening";
    if (fitted && fitted.at !== opening.at)
      next.openings = next.openings.map((o) => (o.id === fitted.id ? fitted : o));
  }
  return next;
}

const edgeOf = (rooms: readonly Room[], { room, edge }: Pick<Opening, "room" | "edge">) => {
  const found = rooms.find((r) => r.id === room);
  return found && roomEdge(found, edge);
};

interface Move {
  room: string;
  edge: number;
  by: number;
}

/** The move of one wall plus those of the wall faces behind it, in every room along that wall. */
function withNeighbours(rooms: readonly Room[], start: Move): Move[] {
  const moves: Move[] = [];
  const seen = new Set<string>();
  const queue = [start];
  for (let move = queue.shift(); move; move = queue.shift()) {
    const { room, edge, by } = move;
    if (seen.has(`${room}:${edge}`)) continue;
    moves.push(move);
    const outline = rooms.find((r) => r.id === room)!.outline;
    for (const i of straightRun(outline, edge)) {
      seen.add(`${room}:${i}`);
      // What leaves one room goes into the other.
      for (const wall of facingWalls(rooms, room, i)) queue.push({ ...wall, by: -by });
    }
  }
  return moves;
}

/** Whether another room lies behind one of the room's walls. */
export const sharesWalls = (plan: Pick<Plan, "rooms">, room: Room): boolean =>
  room.outline.some((_, i) => facingWalls(plan.rooms, room.id, i).length > 0);

/**
 * Moves one wall of a room by `by` millimetres, outwards when positive. The walls next to it keep
 * their direction and get longer or shorter. With `shared`, rooms behind the wall move theirs along,
 * so the wall stays one wall; otherwise only this room changes. Furniture stays where it is.
 */
export function moveWall(
  plan: Plan,
  roomId: string,
  edge: number,
  by: number,
  { shared = true } = {},
): Plan | ResizeRefusal {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || !roomEdge(room, edge)) return "shape";
  if (by === 0) return plan;
  const start = { room: roomId, edge, by };
  const outlines = new Map<string, Point[]>();
  for (const move of shared ? withNeighbours(plan.rooms, start) : [start]) {
    const outline = outlines.get(move.room) ?? plan.rooms.find((r) => r.id === move.room)!.outline;
    const moved = moveEdge(outline, move.edge, move.by);
    if (!moved) return "shape";
    outlines.set(move.room, moved);
  }
  return withOutlines(plan, outlines);
}

/** The wall that moves when `edge` changes its length: the one at its right or, if upright, lower end. */
function wallAtFarEnd(
  outline: Outline,
  edge: number,
): { edge: number; atEnd: boolean } | undefined {
  const own = roomEdge({ outline }, edge);
  if (!own) return undefined;
  const { x, y } = own.along;
  const atEnd = Math.abs(x) >= Math.abs(y) ? x > 0 : y > 0;
  return { edge: wrap(edge + (atEnd ? 1 : -1), outline.length), atEnd };
}

/** The wall that moves when the wall `edge` gets a new length, unless only a corner in it does. */
export function movedWall({ outline }: Pick<Room, "outline">, edge: number): number | undefined {
  const far = wallAtFarEnd(outline, edge);
  return far && !straightRun(outline, edge).includes(far.edge) ? far.edge : undefined;
}

/**
 * Gives one wall of a room a new length by moving the wall at its right or lower end, so the
 * room's left and upper side stay in place.
 */
export function setWallLength(
  plan: Plan,
  roomId: string,
  edge: number,
  length: number,
  options?: { shared?: boolean },
): Plan | ResizeRefusal {
  const room = plan.rooms.find((r) => r.id === roomId);
  const own = room && roomEdge(room, edge);
  const far = room && wallAtFarEnd(room.outline, edge);
  if (!room || !own || !far) return "shape";
  const longer = length - own.length;
  const next = roomEdge(room, far.edge);
  if (!next) return "shape";
  const slant = Math.abs(cross(own.along, next.along));
  if (slant >= STRAIGHT) return moveWall(plan, roomId, far.edge, longer * slant, options);
  // The wall runs on in the same line: only the corner between the two parts moves.
  const corner = far.atEnd ? wrap(edge + 1, room.outline.length) : edge;
  const outline = room.outline.map((p, i) =>
    i === corner ? rounded(plus(p, own.along, far.atEnd ? longer : -longer)) : p,
  );
  return withOutlines(plan, new Map([[roomId, outline]]));
}

/** The edges that give a rectangular room's width and depth, or undefined for any other shape. */
export function rectangleSides(outline: Outline): { width: number; depth: number } | undefined {
  if (outline.length !== 4) return undefined;
  const level = (i: number) => outline[i]!.y === outline[(i + 1) % 4]!.y;
  const upright = (i: number) => outline[i]!.x === outline[(i + 1) % 4]!.x;
  if (level(0) && upright(1) && level(2) && upright(3)) return { width: 0, depth: 1 };
  if (upright(0) && level(1) && upright(2) && level(3)) return { width: 1, depth: 0 };
  return undefined;
}
