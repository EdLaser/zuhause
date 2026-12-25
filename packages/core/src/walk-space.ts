import { containsPoint, footprint, segmentDistance, type Segment } from "./geometry.ts";
import { doorSwing, panelCutouts, placeOpening, roomEdge } from "./openings.ts";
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
  /** Wall faces, door jambs and the leaves of open doors. */
  walls: Segment[];
  /** Footprints of the furniture. */
  pieces: Point[][];
}

/**
 * What one bumps into on a plan. Doors and doorways between two rooms are open; windows and front
 * doors are not, because nothing lies behind them.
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
  for (const opening of plan.openings ?? []) {
    const swing = doorSwing(rooms, opening);
    if (swing) walls.push({ a: swing[0]!, b: swing[1]! });
  }
  return {
    walls,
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
 * room, one can move away from it but not closer.
 */
export function walkBy(space: WalkSpace, from: Point, by: Point): Point {
  const steps = Math.max(1, Math.ceil(Math.hypot(by.x, by.y) / MAX_STEP));
  let at = from;
  for (let i = 0; i < steps; i++) at = step(space, at, { x: by.x / steps, y: by.y / steps });
  return at;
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
