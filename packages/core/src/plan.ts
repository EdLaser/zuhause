import { containsPoint, fitsInside, footprint, overlapDepth, protrusion } from "./geometry.ts";
import { doorSwing } from "./openings.ts";
import type { FurnitureItem, Plan, Point, Room } from "./schema.ts";

/** Rounds a value to the nearest multiple of `step` (millimetres). */
export function snap(value: number, step: number): number {
  return step > 0 ? Math.round(value / step) * step : value;
}

export function snapPoint(p: Point, step: number): Point {
  return { x: snap(p.x, step), y: snap(p.y, step) };
}

/** Constrains `to` so the segment from `from` runs at a multiple of `stepDegrees`, keeping its length. */
export function snapAngle(from: Point, to: Point, stepDegrees = 45): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length === 0) return to;
  const step = (stepDegrees * Math.PI) / 180;
  const angle = Math.round(Math.atan2(to.y - from.y, to.x - from.x) / step) * step;
  return {
    x: Math.round(from.x + Math.cos(angle) * length),
    y: Math.round(from.y + Math.sin(angle) * length),
  };
}

/** Normalises an angle to the range [0, 360). */
export function normalizeAngle(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/** How many colours the sequence of room colours has before it starts over. */
export const ROOM_PLANE_COUNT = 5;

/** The place in the sequence of room colours that the room at `index` has. */
export const planeOf = (rooms: readonly Pick<Room, "plane">[], index: number): number =>
  (rooms[index]?.plane ?? index) % ROOM_PLANE_COUNT;

/** Adds a room. Once a removed room has left a gap in the colours, it takes the one used least. */
export function addRoom(plan: Plan, room: Room): Plan {
  const { rooms } = plan;
  if (room.plane !== undefined || rooms.every((r) => r.plane === undefined))
    return { ...plan, rooms: [...rooms, room] };
  const uses = Array.from({ length: ROOM_PLANE_COUNT }, () => 0);
  for (const i of rooms.keys()) uses[planeOf(rooms, i)]! += 1;
  return { ...plan, rooms: [...rooms, { ...room, plane: uses.indexOf(Math.min(...uses)) }] };
}

export const updateRoom = (plan: Plan, id: string, patch: Partial<Omit<Room, "id">>): Plan => ({
  ...plan,
  rooms: plan.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)),
});

export const removeRoom = (plan: Plan, id: string): Plan => ({
  ...plan,
  // Rooms that move up in the list keep the colour they have.
  rooms: plan.rooms.flatMap((r, i) => {
    if (r.id === id) return [];
    const movesUp = plan.rooms.slice(0, i).some((other) => other.id === id);
    return movesUp && r.plane === undefined ? { ...r, plane: planeOf(plan.rooms, i) } : r;
  }),
  // Doors and windows go with the wall they are in.
  ...(plan.openings && { openings: plan.openings.filter((o) => o.room !== id) }),
});

export const addFurniture = (plan: Plan, item: FurnitureItem): Plan => ({
  ...plan,
  furniture: [...plan.furniture, item],
});

export const updateFurniture = (
  plan: Plan,
  id: string,
  patch: Partial<Omit<FurnitureItem, "id">>,
): Plan => ({
  ...plan,
  furniture: plan.furniture.map((f) =>
    f.id === id ? { ...f, ...patch, rotation: normalizeAngle(patch.rotation ?? f.rotation) } : f,
  ),
});

export const removeFurniture = (plan: Plan, id: string): Plan => ({
  ...plan,
  furniture: plan.furniture.filter((f) => f.id !== id),
});

export type PlacementIssue =
  | {
      kind: "collision";
      /** The other piece. */
      with: string;
      /** Overlap in millimetres. */
      depth: number;
      /** Unit direction that moves this piece out of the overlap. */
      direction: Point;
    }
  | {
      kind: "outside";
      /** How far the piece sticks out of its room, in millimetres. */
      depth: number;
      /** Room that contains the piece's centre, if any. */
      room?: string;
    }
  | {
      kind: "door";
      /** The door whose swing the piece stands in. */
      opening: string;
      /** How far it stands in the swing, in millimetres. */
      depth: number;
      /** Unit direction that moves the piece out of the way. */
      direction: Point;
    };

/**
 * Checks every piece of furniture: does it overlap another piece, does it stand in the
 * way of a door, and does it sit fully inside one room? Each issue carries the measurement that proves it.
 * Pieces without issues are left out. With no rooms yet, "outside" is not reported.
 */
export function placementIssues(plan: Plan): Map<string, PlacementIssue[]> {
  const issues = new Map<string, PlacementIssue[]>();
  const add = (id: string, issue: PlacementIssue) =>
    issues.set(id, [...(issues.get(id) ?? []), issue]);
  const shapes = plan.furniture.map((item) => ({ item, shape: footprint(item) }));

  for (let i = 0; i < shapes.length; i++) {
    for (let j = i + 1; j < shapes.length; j++) {
      const a = shapes[i]!;
      const b = shapes[j]!;
      const overlap = overlapDepth(a.shape, b.shape);
      if (!overlap) continue;
      add(a.item.id, { kind: "collision", with: b.item.id, ...overlap });
      add(b.item.id, {
        kind: "collision",
        with: a.item.id,
        depth: overlap.depth,
        direction: { x: -overlap.direction.x, y: -overlap.direction.y },
      });
    }
  }

  for (const opening of plan.openings ?? []) {
    const swing = doorSwing(plan.rooms, opening);
    if (!swing) continue;
    for (const { item, shape } of shapes) {
      const overlap = overlapDepth(shape, swing);
      if (overlap) add(item.id, { kind: "door", opening: opening.id, ...overlap });
    }
  }

  if (plan.rooms.length > 0) {
    for (const { item, shape } of shapes) {
      if (plan.rooms.some((room) => fitsInside(room.outline, shape))) continue;
      const home = plan.rooms.find((room) => containsPoint(room.outline, item.position));
      const depth = home
        ? protrusion(home.outline, shape)
        : Math.max(item.dimensions.width, item.dimensions.depth);
      add(item.id, { kind: "outside", depth, ...(home && { room: home.id }) });
    }
  }
  return issues;
}

/** Axis-aligned bounding box of all rooms and furniture, or undefined for an empty plan. */
export function planBounds(plan: Plan): { min: Point; max: Point } | undefined {
  const points = [...plan.rooms.flatMap((r) => r.outline), ...plan.furniture.flatMap(footprint)];
  if (points.length === 0) return undefined;
  return {
    min: { x: Math.min(...points.map((p) => p.x)), y: Math.min(...points.map((p) => p.y)) },
    max: { x: Math.max(...points.map((p) => p.x)), y: Math.max(...points.map((p) => p.y)) },
  };
}
