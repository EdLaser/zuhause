import {
  area,
  containsPoint,
  distanceToSegment,
  footprint,
  segmentDistance,
  type Segment,
} from "./geometry.ts";
import { doorSwing, placeOpening } from "./openings.ts";
import type { Plan, Point, Room } from "./schema.ts";

/** A way from one stop to the next. */
export interface TourLink {
  to: string;
  /** Points passed on the way, in order; empty for a straight line. */
  via: Point[];
  /** The door or doorway the way leads through. */
  opening?: string;
}

/** A spot to stand on and look around in the room tour. */
export interface TourStop {
  id: string;
  room: string;
  position: Point;
  links: TourLink[];
}

/** Flatter pieces, such as rugs, are walked over. */
export const RUG_HEIGHT = 50;
/** Taller pieces block the view at eye level. */
export const EYE_BLOCKING_HEIGHT = 1300;

/** Distance kept from walls and pieces when standing; looser in rooms that leave no such spot. */
const STANDING = [
  { wall: 300, piece: 250 },
  { wall: 200, piece: 100 },
  { wall: 100, piece: 1 },
] as const;
/** Clearance beyond which a spot does not get any better. */
const ROOMY = 1000;
/** Every part of a room lies within this distance of a stop. */
const REACH = 1800;
/** Two stops in one room keep at least this distance. */
const APART = 900;
/** An uncovered corner smaller than this (mm²) gets no stop of its own. */
const WORTH_A_STOP = 1_000_000;
const MAX_STOPS_PER_ROOM = 12;
const GRID = 200;
const MAX_GRID_POINTS = 900;
/** Distance from a door where one stands before going through. */
const BEFORE_DOOR = 700;
/** Ways through a door run straight over this distance on both sides of the wall. */
const DOOR_RUN_UP = 200;

const gapBetween = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const nearestTo = (p: Point) => (a: Point, b: Point) => gapBetween(a, p) - gapBetween(b, p);
const edgesOf = (outline: readonly Point[]): Segment[] =>
  outline.map((a, i) => ({ a, b: outline[(i + 1) % outline.length]! }));

interface Obstacle {
  outline: Point[];
  tall: boolean;
}

const distanceToOutline = (p: Point, outline: readonly Point[]) =>
  Math.min(...edgesOf(outline).map((e) => distanceToSegment(p, e.a, e.b)));
const distanceToShape = (p: Point, shape: readonly Point[]) =>
  containsPoint(shape, p) ? 0 : distanceToOutline(p, shape);
const wayToShape = (way: Segment, shape: readonly Point[]) =>
  containsPoint(shape, way.a) || containsPoint(shape, way.b)
    ? 0
    : Math.min(...edgesOf(shape).map((e) => segmentDistance(way, e)));

/**
 * Where one can stand in each room and how one gets from spot to spot. Stops keep clear of walls
 * and furniture, stand on both sides of every door and doorway between two rooms, and are spread
 * so that all of a room is near one. Every room has at least one stop. Rooms are only linked
 * through openings, so a room without a door has no links to the others.
 */
export function tourStops(plan: Pick<Plan, "rooms" | "furniture" | "openings">): TourStop[] {
  const obstacles: Obstacle[] = plan.furniture
    .filter((f) => f.dimensions.height > RUG_HEIGHT)
    .map((f) => ({ outline: footprint(f), tall: f.dimensions.height > EYE_BLOCKING_HEIGHT }));
  // Doors stand open in 3D: their leaves are in the way like a wall.
  const leaves: Segment[] = (plan.openings ?? []).flatMap((o) => {
    const swing = doorSwing(plan.rooms, o);
    return swing ? [{ a: swing[0]!, b: swing[1]! }] : [];
  });

  /**
   * Whether nothing stands between two points. Where furniture leaves no way around, `over` allows
   * passing over low pieces: better than being stuck behind a coffee table.
   */
  const free = (a: Point, b: Point, over: boolean) => {
    const way = { a, b };
    return (
      leaves.every((leaf) => segmentDistance(way, leaf) >= (over ? 50 : 150)) &&
      obstacles.every((o) => (over && !o.tall) || wayToShape(way, o.outline) >= (over ? 50 : 200))
    );
  };
  const clearWay = (room: Room, a: Point, b: Point, over = false) =>
    edgesOf(room.outline).every((e) => segmentDistance({ a, b }, e) >= 90) && free(a, b, over);

  const all: TourStop[] = [];
  const spotsOf = new Map(plan.rooms.map((r) => [r.id, standingSpots(r, obstacles, leaves)]));
  const stopsIn = (room: Room) => all.filter((s) => s.room === room.id);
  const add = (room: Room, position: Point) => {
    const stop: TourStop = {
      id: `${room.id}:${stopsIn(room).length}`,
      room: room.id,
      position,
      links: [],
    };
    all.push(stop);
    return stop;
  };
  const link = (a: TourStop, b: TourStop, via: Point[] = [], opening?: string) => {
    a.links.push({ to: b.id, via, ...(opening && { opening }) });
    b.links.push({ to: a.id, via: via.toReversed(), ...(opening && { opening }) });
  };

  // --- through doors ---
  for (const opening of plan.openings ?? []) {
    const room = plan.rooms.find((r) => r.id === opening.room);
    const placed = opening.kind !== "window" && placeOpening(plan.rooms, opening);
    if (!room || !placed || !placed.between) continue;
    const { a, b, inward, gap } = placed;
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const at = (distance: number): Point => ({
      x: middle.x + inward.x * distance,
      y: middle.y + inward.y * distance,
    });
    const behind = plan.rooms.find((r) => r !== room && containsPoint(r.outline, at(-gap - 50)));
    if (!behind) continue;
    const [near, far] = [at(DOOR_RUN_UP), at(-gap - DOOR_RUN_UP)];

    for (const over of [false, true]) {
      if (!free(near, far, over)) continue;
      const spotBefore = (r: Room, door: Point, ideal: Point) => {
        const reaches = (p: Point) => clearWay(r, p, door, over);
        const known = stopsIn(r)
          .filter((s) => gapBetween(s.position, ideal) <= APART && reaches(s.position))
          .toSorted((p, q) => nearestTo(ideal)(p.position, q.position))[0];
        return (
          known ??
          spotsOf
            .get(r.id)!
            .filter((p) => gapBetween(p, ideal) <= REACH)
            .toSorted(nearestTo(ideal))
            .find(reaches)
        );
      };
      const from = spotBefore(room, near, at(BEFORE_DOOR));
      const to = spotBefore(behind, far, at(-gap - BEFORE_DOOR));
      if (!from || !to) continue;
      link(
        "id" in from ? from : add(room, from),
        "id" in to ? to : add(behind, to),
        [near, far],
        opening.id,
      );
      break;
    }
  }

  // --- in each room ---
  for (const room of plan.rooms) {
    const spots = spotsOf.get(room.id)!;
    const sees = (a: Point, b: Point) => clearWay(room, a, b, true);

    // The room's best spot: roomy, and near the middle.
    if (stopsIn(room).every((s) => gapBetween(s.position, spots[0]!) >= APART))
      add(room, spots[0]!);

    // Spread over the room.
    const cell = cellSize(room) ** 2;
    let uncovered = spots;
    const cover = (p: Point) =>
      (uncovered = uncovered.filter((q) => gapBetween(p, q) > REACH || !sees(p, q)));
    for (const s of stopsIn(room)) cover(s.position);
    while (stopsIn(room).length < MAX_STOPS_PER_ROOM && uncovered.length * cell >= WORTH_A_STOP) {
      let best: { p: Point; count: number } | undefined;
      const taken = stopsIn(room);
      for (const p of uncovered) {
        if (taken.some((s) => gapBetween(s.position, p) < APART)) continue;
        const count = uncovered.filter((q) => gapBetween(p, q) <= REACH).length;
        if (!best || count > best.count) best = { p, count };
      }
      if (!best || best.count * cell < WORTH_A_STOP) break;
      add(room, best.p);
      cover(best.p);
    }

    // Links inside the room.
    const stops = stopsIn(room);
    const pairs = (among: TourStop[]) =>
      among
        .flatMap((a, i) =>
          among.slice(i + 1).map((b) => ({ a, b, length: gapBetween(a.position, b.position) })),
        )
        .toSorted((p, q) => p.length - q.length);
    const open = pairs(stops).filter(({ a, b }) => clearWay(room, a.position, b.position));
    const isOpen = (a: TourStop, b: TourStop) =>
      open.some((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
    for (const { a, b, length } of open) {
      // No direct way past a stop that lies in between.
      const between = stops.some(
        (c) =>
          c !== a &&
          c !== b &&
          Math.max(gapBetween(a.position, c.position), gapBetween(c.position, b.position)) <
            length * 0.95 &&
          isOpen(a, c) &&
          isOpen(c, b),
      );
      if (!between) link(a, b);
    }

    // Parts still cut off from each other: around a corner or a piece, if one more stop does it.
    const inside = (from: TourStop) => connected(from, stopsIn(room));
    for (const first = stops[0]!; ;) {
      const part = [...inside(first)];
      const rest = stopsIn(room).filter((s) => !part.includes(s));
      let best: { p: Point; a: TourStop; b: TourStop; length: number } | undefined;
      for (const p of rest.length ? spots : []) {
        if (stopsIn(room).some((s) => gapBetween(s.position, p) < APART / 2)) continue;
        const reached = (among: TourStop[]) =>
          among
            .filter((s) => clearWay(room, s.position, p))
            .toSorted((q, t) => nearestTo(p)(q.position, t.position))[0];
        const a = reached(part);
        const b = a && reached(rest);
        if (!b) continue;
        const length = gapBetween(a.position, p) + gapBetween(p, b.position);
        if (!best || length < best.length) best = { p, a, b, length };
      }
      if (!best || stopsIn(room).length >= 2 * MAX_STOPS_PER_ROOM) break;
      const corner = add(room, best.p);
      link(best.a, corner);
      link(corner, best.b);
    }

    // Otherwise pass over low pieces, step by step.
    const join = () => {
      for (const { a, b } of pairs(stopsIn(room)))
        if (!inside(a).has(b) && sees(a.position, b.position)) link(a, b);
    };
    join();
    for (let i = 0; i < MAX_STOPS_PER_ROOM; i++) {
      const part = inside(stopsIn(room)[0]!);
      const cutOff = stopsIn(room).find((s) => !part.has(s));
      if (!cutOff) break;
      const corner = spots
        .filter(
          (p) =>
            [...part].every((s) => gapBetween(s.position, p) > APART / 2) &&
            [...part].some((s) => sees(s.position, p)),
        )
        .toSorted(
          (p, q) =>
            Number(sees(q, cutOff.position)) - Number(sees(p, cutOff.position)) ||
            nearestTo(cutOff.position)(p, q),
        )[0];
      if (!corner) break;
      add(room, corner);
      join();
    }
  }
  return all;
}

/** Stops reachable from `from` without leaving `among`. */
function connected(from: TourStop, among: readonly TourStop[]): Set<TourStop> {
  const found = new Set([from]);
  for (const stop of found)
    for (const { to } of stop.links) {
      const next = among.find((s) => s.id === to);
      if (next) found.add(next);
    }
  return found;
}

function cellSize(room: Room): number {
  return Math.max(GRID, Math.sqrt(area(room.outline) / MAX_GRID_POINTS));
}

/** Points of a room one can stand on, the best first; never empty. */
function standingSpots(
  room: Room,
  obstacles: readonly Obstacle[],
  leaves: readonly Segment[],
): Point[] {
  const { outline } = room;
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const centre = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  const cell = cellSize(room);
  // Laid out from the middle, so that narrow rooms have a row of points along their centre line.
  const steps = (from: number, to: number) => {
    const n = Math.floor((to - from) / 2 / cell);
    return Array.from({ length: 2 * n + 1 }, (_, i) => (from + to) / 2 + (i - n) * cell);
  };
  const points = steps(x0, x1)
    .flatMap((x) => steps(y0, y1).map((y) => ({ x: Math.round(x), y: Math.round(y) })))
    .filter((p) => containsPoint(outline, p))
    .map((p) => ({
      p,
      wall: distanceToOutline(p, outline),
      piece: Math.min(
        Infinity,
        ...obstacles.map((o) => distanceToShape(p, o.outline)),
        ...leaves.map((l) => distanceToSegment(p, l.a, l.b)),
      ),
    }));
  const best = (from: typeof points) =>
    from
      .toSorted(
        (a, b) =>
          Math.min(ROOMY, b.wall, b.piece) - Math.min(ROOMY, a.wall, a.piece) ||
          nearestTo(centre)(a.p, b.p),
      )
      .map(({ p }) => p);
  for (const { wall, piece } of STANDING) {
    const free = points.filter((s) => s.wall >= wall && s.piece >= piece);
    if (free.length) return best(free);
  }
  // Furniture everywhere, or a room too small for the grid.
  const roomiest = points.toSorted((a, b) => b.wall - a.wall)[0]?.p;
  return [roomiest ?? outline[0]!];
}

export interface TourRoute {
  /** Stops passed, the first and last included. */
  stops: string[];
  /** The way as a line on the plan. */
  path: Point[];
}

/** The shortest way between two stops, or undefined when no doors connect them. */
export function tourRoute(
  stops: readonly TourStop[],
  from: string,
  to: string,
): TourRoute | undefined {
  const byId = new Map(stops.map((s) => [s.id, s]));
  const start = byId.get(from);
  if (!start || !byId.has(to)) return undefined;
  const best = new Map<string, TourRoute & { length: number }>([
    [from, { stops: [from], path: [start.position], length: 0 }],
  ]);
  const open = new Set([from]);
  while (open.size) {
    const id = [...open].reduce((a, b) => (best.get(b)!.length < best.get(a)!.length ? b : a));
    const here = best.get(id)!;
    if (id === to) return { stops: here.stops, path: here.path };
    open.delete(id);
    for (const next of byId.get(id)!.links) {
      const target = byId.get(next.to);
      if (!target) continue;
      const leg = [byId.get(id)!.position, ...next.via, target.position];
      const length =
        here.length + leg.slice(1).reduce((sum, p, i) => sum + gapBetween(leg[i]!, p), 0);
      if (length >= (best.get(next.to)?.length ?? Infinity)) continue;
      best.set(next.to, {
        stops: [...here.stops, next.to],
        path: [...here.path, ...leg.slice(1)],
        length,
      });
      open.add(next.to);
    }
  }
  return undefined;
}
