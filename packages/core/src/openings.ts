import { rayDistance, signedArea, type WallPanel } from "./geometry.ts";
import type { Opening, Plan, Point, Room } from "./schema.ts";

/** The widest gap between two rooms' inner faces that still counts as one wall. */
const MAX_WALL_GAP = 500;
const TOLERANCE = 2;

interface Edge {
  a: Point;
  b: Point;
  length: number;
  /** Unit direction from `a` to `b`. */
  along: Point;
  /** Unit normal pointing into the room. */
  inward: Point;
}

/** One edge of a room's outline, or undefined when the outline has no such edge. */
export function roomEdge(room: Pick<Room, "outline">, index: number): Edge | undefined {
  const a = room.outline[index];
  const b = room.outline[(index + 1) % room.outline.length];
  if (!a || !b) return undefined;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length === 0) return undefined;
  const along = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  const turn = signedArea(room.outline) > 0 ? 1 : -1;
  return { a, b, length, along, inward: { x: -along.y * turn, y: along.x * turn } };
}

const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const move = (p: Point, dir: Point, by: number): Point => ({
  x: p.x + dir.x * by,
  y: p.y + dir.y * by,
});

/**
 * The wall faces of other rooms right behind one wall of a room, so close that both make up one
 * wall: on the same line, or across the gap a scanned plan keeps between inner faces.
 */
export function facingWalls(
  rooms: readonly Room[],
  roomId: string,
  index: number,
): { room: string; edge: number }[] {
  const room = rooms.find((r) => r.id === roomId);
  const wall = room && roomEdge(room, index);
  if (!wall) return [];
  return rooms.flatMap((other) =>
    other === room
      ? []
      : other.outline.flatMap((_, edge) => {
          const face = roomEdge(other, edge);
          if (!face || dot(face.inward, wall.inward) > -0.999) return [];
          const rel = (p: Point) => ({ x: p.x - wall.a.x, y: p.y - wall.a.y });
          const gap = -dot(rel(face.a), wall.inward);
          if (gap < -TOLERANCE || gap > MAX_WALL_GAP) return [];
          const ends = [dot(rel(face.a), wall.along), dot(rel(face.b), wall.along)];
          const common = Math.min(wall.length, Math.max(...ends)) - Math.max(0, Math.min(...ends));
          return common > TOLERANCE ? [{ room: other.id, edge }] : [];
        }),
  );
}

export interface PlacedOpening extends Pick<Edge, "along" | "inward"> {
  /** Ends of the opening on its room's wall face, in the edge's direction. */
  a: Point;
  b: Point;
  /** Another room lies behind the wall. */
  between: boolean;
  /** Distance to that room's wall face; 0 where both rooms share one line. */
  gap: number;
}

/** Where an opening lies on the plan, or undefined when its wall no longer exists. */
export function placeOpening(
  rooms: readonly Room[],
  opening: Pick<Opening, "room" | "edge" | "at" | "width">,
): PlacedOpening | undefined {
  const room = rooms.find((r) => r.id === opening.room);
  const edge = room && roomEdge(room, opening.edge);
  if (!edge) return undefined;
  const { along, inward } = edge;
  const a = move(edge.a, along, opening.at - opening.width / 2);
  const b = move(edge.a, along, opening.at + opening.width / 2);

  // Look through the wall from just inside the room for another room's wall face.
  const outward = { x: -inward.x, y: -inward.y };
  const eye = move(move(edge.a, along, opening.at), inward, TOLERANCE);
  let gap = Infinity;
  for (const other of rooms)
    other.outline.forEach((_, i) => {
      if (other === room && i === opening.edge) return;
      const facing = roomEdge(other, i);
      if (!facing || dot(facing.inward, inward) > -0.999) return;
      const distance = rayDistance(eye, outward, facing);
      if (distance !== undefined) gap = Math.min(gap, Math.max(0, distance - TOLERANCE));
    });
  const between = gap <= MAX_WALL_GAP;
  return { a, b, along, inward, between, gap: between ? gap : 0 };
}

/** The wall nearest to a point, with the point's distance along it, or undefined beyond `reach`. */
export function nearestWall(
  rooms: readonly Room[],
  p: Point,
  reach: number,
): { room: string; edge: number; at: number; distance: number } | undefined {
  let best: ReturnType<typeof nearestWall>;
  for (const room of rooms)
    room.outline.forEach((_, i) => {
      const edge = roomEdge(room, i);
      if (!edge) return;
      const rel = { x: p.x - edge.a.x, y: p.y - edge.a.y };
      const at = Math.min(edge.length, Math.max(0, dot(rel, edge.along)));
      const on = move(edge.a, edge.along, at);
      const distance = Math.hypot(p.x - on.x, p.y - on.y);
      if (distance <= reach && (!best || distance < best.distance))
        best = { room: room.id, edge: i, at: Math.round(at), distance };
    });
  return best;
}

/** Overlap of an opening with a stretch a–b of the same wall, seen from either side. */
function overlapOn(
  placed: PlacedOpening,
  wall: { a: Point; b: Point; inward: Point },
): { from: number; to: number } | undefined {
  const length = Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y);
  const u = { x: (wall.b.x - wall.a.x) / length, y: (wall.b.y - wall.a.y) / length };
  const rel = (p: Point) => ({ x: p.x - wall.a.x, y: p.y - wall.a.y });
  // Same face, or the face on the other side of the wall.
  const behind = dot(rel(placed.a), placed.inward);
  const sides = dot(wall.inward, placed.inward);
  const same = sides > 0.999 && Math.abs(behind) <= TOLERANCE;
  const opposite = sides < -0.999 && placed.between && Math.abs(behind - placed.gap) <= TOLERANCE;
  if (!same && !opposite) return undefined;
  const ends = [dot(rel(placed.a), u), dot(rel(placed.b), u)];
  const from = Math.max(0, Math.min(...ends));
  const to = Math.min(length, Math.max(...ends));
  return to - from > TOLERANCE ? { from, to } : undefined;
}

/**
 * Moves an opening along its wall so that it lies fully inside, or returns undefined when the
 * wall is too short for it or another opening is in the way.
 */
export function fitOpening(
  plan: Pick<Plan, "rooms" | "openings">,
  opening: Opening,
): Opening | undefined {
  const room = plan.rooms.find((r) => r.id === opening.room);
  const edge = room && roomEdge(room, opening.edge);
  if (!edge || opening.width > edge.length) return undefined;
  const half = opening.width / 2;
  const at = Math.round(Math.min(edge.length - half, Math.max(half, opening.at)));
  const fitted = { ...opening, at };
  const own = placeOpening(plan.rooms, fitted)!;
  for (const other of plan.openings ?? []) {
    if (other.id === opening.id) continue;
    const placed = placeOpening(plan.rooms, other);
    if (placed && overlapOn(placed, own)) return undefined;
  }
  return fitted;
}

const ARC_STEPS = 12;

/**
 * The floor area a door sweeps: a quarter circle around its hinge, starting at the hinge. The
 * second point is the free end of the open door, the last one that of the closed door.
 */
export function doorSwing(rooms: readonly Room[], opening: Opening): Point[] | undefined {
  if (opening.kind !== "door") return undefined;
  const placed = placeOpening(rooms, opening);
  if (!placed) return undefined;
  const out = opening.swing === "out";
  const atEnd = opening.hinge === "end";
  const face = out ? -placed.gap : 0;
  const hinge = move(atEnd ? placed.b : placed.a, placed.inward, face);
  const closed = atEnd ? { x: -placed.along.x, y: -placed.along.y } : placed.along;
  const open = out ? { x: -placed.inward.x, y: -placed.inward.y } : placed.inward;
  const arc = Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
    const angle = (i / ARC_STEPS) * (Math.PI / 2);
    return move(
      move(hinge, open, Math.cos(angle) * opening.width),
      closed,
      Math.sin(angle) * opening.width,
    );
  });
  return [hinge, ...arc];
}

export interface Cutout {
  /** Along the panel, from its point `a`. */
  from: number;
  to: number;
  sill: number;
  top: number;
}

/** The holes openings make in a wall panel, from its start to its end. */
export function panelCutouts(
  plan: Pick<Plan, "rooms" | "openings">,
  panel: Pick<WallPanel, "a" | "b" | "inward">,
): Cutout[] {
  return (plan.openings ?? [])
    .flatMap((o) => {
      const placed = placeOpening(plan.rooms, o);
      const overlap = placed && overlapOn(placed, panel);
      return overlap ? [{ ...overlap, sill: o.sill, top: o.sill + o.height }] : [];
    })
    .toSorted((p, q) => p.from - q.from);
}

export const addOpening = (plan: Plan, opening: Opening): Plan => ({
  ...plan,
  openings: [...(plan.openings ?? []), opening],
});

export const replaceOpening = (plan: Plan, opening: Opening): Plan => ({
  ...plan,
  openings: (plan.openings ?? []).map((o) => (o.id === opening.id ? opening : o)),
});

export const removeOpening = (plan: Plan, id: string): Plan => ({
  ...plan,
  openings: (plan.openings ?? []).filter((o) => o.id !== id),
});
