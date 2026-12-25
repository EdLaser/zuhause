import { containsPoint, footprint, segmentDistance, type Segment } from "./geometry.ts";
import { panelCutouts, placeOpening, roomEdge } from "./openings.ts";
import type { Plan, Point } from "./schema.ts";
import { RUG_HEIGHT } from "./tour.ts";

/** Half the width a person needs: gaps narrower than 40 cm are too tight to pass. */
export const BODY_RADIUS = 200;
/** Longer steps are split, so that nothing is ever stepped over. */
const MAX_STEP = 50;
/** Gaps between walls and lines that count as clear for a direct way. */
const LINE_CLEARANCE = 150;

/** Everything that stops someone walking through the rooms. */
export interface WalkSpace {
  /** Wall faces and door jambs. */
  walls: Segment[];
  /** Footprints of the furniture. */
  pieces: Point[][];
  /** The doors and doorways one can go through. */
  doorways: Doorway[];
}

interface Doorway {
  /** Middle of the opening, halfway through the wall. */
  middle: Point;
  /** Unit directions along the wall and through it. */
  along: Point;
  through: Point;
  /** Half the opening's width and half the wall's depth. */
  half: number;
  deep: number;
  /** Height of the opening's upper edge. */
  top: number;
}

/** How far beside a doorway one still counts as heading for it. */
const BESIDE_DOORWAY = 300;
/** Distance to the wall from which one is led into a doorway. */
const BEFORE_DOORWAY = 800;
/** Room left on both sides when led through. */
const DOORWAY_MARGIN = 50;

/**
 * What one bumps into on a plan. Doors and doorways between two rooms are open; windows and front
 * doors are not, because nothing lies behind them. Open door leaves do not count: one would push
 * them aside, and stopping at them makes it hard to get through a door at an angle.
 */
export function walkSpace(plan: Pick<Plan, "rooms" | "furniture" | "openings">): WalkSpace {
  const { rooms } = plan;
  const passages = (plan.openings ?? []).flatMap((opening) => {
    const placed = opening.kind === "window" ? undefined : placeOpening(rooms, opening);
    return placed?.between ? [{ opening, placed }] : [];
  });
  const openings = passages.map((p) => p.opening);

  const walls: Segment[] = rooms.flatMap((room) =>
    room.outline.flatMap((_, i) => {
      const edge = roomEdge(room, i);
      if (!edge) return [];
      const at = (d: number) => ({
        x: edge.a.x + edge.along.x * d,
        y: edge.a.y + edge.along.y * d,
      });
      const solid: Segment[] = [];
      let done = 0;
      for (const { from, to } of panelCutouts({ rooms, openings }, edge)) {
        if (from > done) solid.push({ a: at(done), b: at(from) });
        done = Math.max(done, to);
      }
      if (done < edge.length) solid.push({ a: at(done), b: edge.b });
      return solid;
    }),
  );
  // The sides of a doorway, so that nobody slips in between two walls.
  for (const { placed } of passages)
    if (placed.gap > 0)
      for (const a of [placed.a, placed.b])
        walls.push({
          a,
          b: { x: a.x - placed.inward.x * placed.gap, y: a.y - placed.inward.y * placed.gap },
        });
  return {
    walls,
    doorways: passages.map(({ opening, placed: { a, b, along, inward, gap: depth } }) => ({
      middle: {
        x: (a.x + b.x) / 2 - (inward.x * depth) / 2,
        y: (a.y + b.y) / 2 - (inward.y * depth) / 2,
      },
      along,
      through: inward,
      half: opening.width / 2,
      deep: depth / 2,
      top: opening.sill + opening.height,
    })),
    pieces: plan.furniture.filter((f) => f.dimensions.height > RUG_HEIGHT).map(footprint),
  };
}

const edgesOf = (shape: readonly Point[]): Segment[] =>
  shape.map((a, i) => ({ a, b: shape[(i + 1) % shape.length]! }));

function closestOn({ a, b }: Segment, p: Point): Point {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = dx * dx + dy * dy;
  const t = length && Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length));
  return { x: a.x + dx * t, y: a.y + dy * t };
}
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * One step from `from` by `by`, as far as walls and furniture allow. Whoever walks into something
 * at an angle slides along it. Standing closer to something than a body fits, as in a crowded
 * room, one can move away from it but not closer. Whoever heads for a doorway but would catch on
 * the wall beside it is led in.
 */
export function walkBy(space: WalkSpace, from: Point, wish: Point): Point {
  const by = intoDoorway(space, from, wish);
  const steps = Math.max(1, Math.ceil(Math.hypot(by.x, by.y) / MAX_STEP));
  let at = from;
  for (let i = 0; i < steps; i++) at = step(space, at, { x: by.x / steps, y: by.y / steps });
  return at;
}

/** A step turned so that it leads through the doorway it is heading for, if there is one. */
function intoDoorway(space: WalkSpace, from: Point, by: Point): Point {
  const length = Math.hypot(by.x, by.y);
  if (length === 0) return by;
  for (const { middle, along, through, half, deep } of space.doorways) {
    const at = placeAt({ middle, along, through }, from);
    const ahead = Math.abs(at.through) - deep;
    if (ahead <= 0 || ahead > BEFORE_DOORWAY || Math.abs(at.along) > half + BEFORE_DOORWAY)
      continue;
    const side = Math.sign(at.through);
    const inwards = -side * (by.x * through.x + by.y * through.y);
    // More along the wall than towards it is walking past.
    if (inwards < length / 2) continue;
    const sideways = by.x * along.x + by.y * along.y;
    const hits = at.along + (sideways / inwards) * ahead;
    const free = Math.max(0, half - BODY_RADIUS - DOORWAY_MARGIN);
    if (Math.abs(hits) <= free || Math.abs(hits) > half + BESIDE_DOORWAY) continue;
    const aside = Math.sign(hits) * free - at.along;
    const scale = length / Math.hypot(aside, ahead);
    return {
      x: (along.x * aside - through.x * side * ahead) * scale,
      y: (along.y * aside - through.y * side * ahead) * scale,
    };
  }
  return by;
}

/** A point as seen from a doorway: along the wall and through it, from the opening's middle. */
function placeAt(
  { middle, along, through }: Pick<Doorway, "middle" | "along" | "through">,
  p: Point,
) {
  const [x, y] = [p.x - middle.x, p.y - middle.y];
  return { along: x * along.x + y * along.y, through: x * through.x + y * through.y };
}

/** Within this distance of a doorway one ducks as deep as it takes. */
const DUCKED = 200;

/**
 * Height one has above the floor at a point, below the ceiling and the lintels of doorways. It
 * sinks gradually on the way to a low doorway, so whoever has to duck does so in time.
 */
export function headroom(space: WalkSpace, ceiling: number, p: Point): number {
  return space.doorways.reduce((lowest, doorway) => {
    const at = placeAt(doorway, p);
    const away = Math.hypot(
      Math.max(0, Math.abs(at.along) - doorway.half),
      Math.max(0, Math.abs(at.through) - doorway.deep),
    );
    return Math.min(lowest, doorway.top + Math.max(0, away - DUCKED) / 2);
  }, ceiling);
}

function step(space: WalkSpace, from: Point, by: Point): Point {
  const reach = BODY_RADIUS + 2 * MAX_STEP;
  const near = [
    ...space.walls,
    // Someone standing in a piece gets out of it in any direction.
    ...space.pieces.filter((shape) => !containsPoint(shape, from)).flatMap(edgesOf),
  ]
    .map((edge) => ({ edge, keep: gap(closestOn(edge, from), from) }))
    .filter(({ keep }) => keep <= reach)
    .map(({ edge, keep }) => ({ edge, keep: Math.min(BODY_RADIUS, keep) }));

  let to = { x: from.x + by.x, y: from.y + by.y };
  for (let i = 0; i < 6; i++) {
    let pushed = false;
    for (const { edge, keep } of near) {
      const wall = closestOn(edge, to);
      const distance = gap(wall, to);
      if (distance >= keep - 1e-3 || distance === 0) continue;
      const out = keep / distance;
      to = { x: wall.x + (to.x - wall.x) * out, y: wall.y + (to.y - wall.y) * out };
      pushed = true;
    }
    if (!pushed) break;
  }
  const free = near.every(
    ({ edge, keep }) =>
      gap(closestOn(edge, to), to) >= keep - 1e-3 &&
      (keep === 0 || segmentDistance({ a: from, b: to }, edge) > 0),
  );
  return free ? to : from;
}

/** Whether one can walk straight from one point to another without touching anything. */
export function clearLine(space: WalkSpace, a: Point, b: Point): boolean {
  const way = { a, b };
  return (
    space.walls.every((wall) => segmentDistance(way, wall) >= LINE_CLEARANCE) &&
    space.pieces.every(
      (shape) =>
        !containsPoint(shape, a) &&
        !containsPoint(shape, b) &&
        edgesOf(shape).every((edge) => segmentDistance(way, edge) >= LINE_CLEARANCE),
    )
  );
}
