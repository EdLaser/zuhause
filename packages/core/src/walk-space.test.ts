import { describe, expect, test } from "bun:test";
import { containsPoint, footprint } from "./geometry.ts";
import type { FurnitureItem, Opening, Plan, Point, Room } from "./schema.ts";
import { BODY_RADIUS, clearLine, walkBy, walkSpace } from "./walk-space.ts";

const room = (id: string, x: number, y: number, w: number, h: number): Room => ({
  id,
  name: id,
  outline: [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ],
});
/** In the left room's right-hand wall, from y = 1000 to y = 1900. */
const door: Opening = {
  id: "door",
  kind: "door",
  room: "left",
  edge: 1,
  at: 1450,
  width: 900,
  height: 2000,
  sill: 0,
};
const flat = (gap: number, openings: Opening[], furniture: FurnitureItem[] = []): Plan => ({
  rooms: [room("left", 0, 0, 4000, 3000), room("right", 4000 + gap, 0, 3000, 3000)],
  furniture,
  openings,
});
const piece = (x: number, y: number, size: number, height: number): FurnitureItem => ({
  id: "piece",
  name: "Kiste",
  dimensions: { width: size, depth: size, height },
  position: { x, y },
  rotation: 30,
  source: { type: "manual" },
});
/** Keeps walking in one direction for a while. */
function walk(plan: Plan, from: Point, by: Point, times = 200) {
  const space = walkSpace(plan);
  let at = from;
  for (let i = 0; i < times; i++) at = walkBy(space, at, by);
  return at;
}
const middle = { x: 2000, y: 1450 };

describe("walkBy", () => {
  test("walks freely in the open", () => {
    expect(walkBy(walkSpace(flat(0, [])), middle, { x: 120, y: -40 })).toEqual({
      x: expect.closeTo(2120),
      y: expect.closeTo(1410),
    });
  });

  test("walls stop a body's width away, and one slides along them into the corner", () => {
    const end = walk(flat(0, []), middle, { x: -40, y: -15 });
    expect(end.x).toBeCloseTo(BODY_RADIUS, 1);
    expect(end.y).toBeCloseTo(BODY_RADIUS, 1);
  });

  test.each([0, 150])("doors let one through (gap %d)", (gap) => {
    expect(walk(flat(gap, [door]), middle, { x: 40, y: 0 }).x).toBeGreaterThan(5000);
  });

  test("windows and front doors do not, nor do rooms without a door", () => {
    const front: Opening = { ...door, id: "front", edge: 3 };
    const window: Opening = { ...door, kind: "window", sill: 0 };
    expect(walk(flat(0, [window]), middle, { x: 40, y: 0 }).x).toBeLessThan(4000);
    expect(walk(flat(0, []), middle, { x: 40, y: 0 }).x).toBeLessThan(4000);
    expect(walk(flat(0, [front]), { x: 2000, y: 1550 }, { x: -40, y: 0 }).x).toBeGreaterThan(0);
  });

  test("furniture is walked around, rugs are walked over", () => {
    const round = walk(
      flat(0, [], [piece(1500, 1500, 800, 700)]),
      { x: 3000, y: 1300 },
      {
        x: -40,
        y: 0,
      },
    );
    expect(round.x).toBeCloseTo(BODY_RADIUS, 0);
    const over = walk(
      flat(0, [], [piece(1500, 1500, 800, 10)]),
      { x: 3000, y: 1500 },
      {
        x: -40,
        y: 0,
      },
    );
    expect(over).toEqual({ x: expect.closeTo(BODY_RADIUS, 1), y: 1500 });
  });

  test("one gets out of a piece that was put on top of one", () => {
    const plan = flat(0, [], [piece(2000, 1450, 800, 700)]);
    expect(walk(plan, middle, { x: 0, y: 40 }, 25).y).toBeGreaterThan(2000);
  });

  test("whatever one does, one stays inside the rooms and out of the furniture", () => {
    const box = piece(1500, 1500, 800, 700);
    const plan = flat(150, [{ ...door, swing: "in", hinge: "start" }], [box]);
    const space = walkSpace(plan);
    let seed = 1;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const visited = new Set<string>();
    let at: Point = { x: 3000, y: 2500 };
    let heading = 0;
    for (let i = 0; i < 20_000; i++) {
      if (i % 40 === 0) heading = random() * 2 * Math.PI;
      at = walkBy(space, at, { x: Math.cos(heading) * 60, y: Math.sin(heading) * 60 });
      const inside = plan.rooms.find((r) => containsPoint(r.outline, at));
      if (inside) visited.add(inside.id);
      const inDoorway = at.x >= 4000 && at.x <= 4150 && at.y > 1000 && at.y < 1900;
      if (!inside && !inDoorway) throw new Error(`outside at ${at.x}, ${at.y}`);
      if (containsPoint(footprint(box), at)) throw new Error("inside the box");
    }
    expect(visited).toEqual(new Set(["left", "right"]));
  });
});

test("a line is clear when neither walls nor furniture are in the way", () => {
  const open = walkSpace(flat(0, [door], [piece(1000, 1450, 600, 700)]));
  expect(clearLine(open, middle, { x: 5500, y: 1450 })).toBe(true);
  expect(clearLine(open, middle, { x: 5500, y: 2700 })).toBe(false);
  expect(clearLine(open, middle, { x: 300, y: 1450 })).toBe(false);
  expect(clearLine(open, middle, { x: 1000, y: 1450 })).toBe(false);
});
