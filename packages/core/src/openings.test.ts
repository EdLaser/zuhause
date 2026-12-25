import { describe, expect, test } from "bun:test";
import { wallPanels } from "./geometry.ts";
import { doorSwing, fitOpening, nearestWall, panelCutouts, placeOpening } from "./openings.ts";
import { placementIssues, removeRoom } from "./plan.ts";
import type { FurnitureItem, Opening, Plan, Room } from "./schema.ts";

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
/** Two rooms side by side; `gap` is the wall between their inner faces. */
const flat = (gap: number, ...openings: Opening[]): Plan => ({
  rooms: [room("left", 0, 0, 4000, 3000), room("right", 4000 + gap, 0, 3000, 3000)],
  furniture: [],
  openings,
});
/** A door in the left room's right-hand wall, from y = 1000 to y = 1900. */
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

const box = (x: number, y: number): FurnitureItem => ({
  id: "box",
  name: "Kommode",
  dimensions: { width: 400, depth: 400, height: 800 },
  position: { x, y },
  rotation: 0,
  source: { type: "manual" },
});

describe("placeOpening", () => {
  test.each([0, 120])("sees the room behind a %d mm wall", (gap) => {
    const placed = placeOpening(flat(gap).rooms, door)!;
    expect(placed).toMatchObject({
      between: true,
      a: { x: 4000, y: 1000 },
      b: { x: 4000, y: 1900 },
    });
    expect(placed.gap).toBeCloseTo(gap);
  });

  test("an outer wall has nothing behind it", () => {
    expect(placeOpening(flat(0).rooms, { ...door, edge: 3 })).toMatchObject({ between: false });
  });

  test("is gone with its wall", () => {
    expect(placeOpening([], door)).toBeUndefined();
    expect(removeRoom(flat(0, door), "left").openings).toEqual([]);
  });
});

describe("nearestWall", () => {
  test("finds the wall and the place on it, within reach", () => {
    const { rooms } = flat(0);
    expect(nearestWall(rooms, { x: 1500, y: 80 }, 200)).toMatchObject({
      room: "left",
      edge: 0,
      at: 1500,
    });
    expect(nearestWall(rooms, { x: 1500, y: 1500 }, 200)).toBeUndefined();
  });
});

describe("fitOpening", () => {
  test("slides into the wall at its ends", () => {
    expect(fitOpening(flat(0), { ...door, at: 0 })!.at).toBe(450);
    expect(fitOpening(flat(0), { ...door, at: 9999 })!.at).toBe(2550);
  });

  test("refuses walls that are too short and places already taken", () => {
    expect(fitOpening(flat(0), { ...door, width: 3001 })).toBeUndefined();
    expect(fitOpening(flat(0, door), { ...door, id: "b", at: 2000 })).toBeUndefined();
    expect(fitOpening(flat(0, door), { ...door, id: "b", at: 2400 })).toBeDefined();
    // Moving an opening does not collide with itself.
    expect(fitOpening(flat(0, door), { ...door, at: 1500 })).toBeDefined();
  });

  test.each([0, 120])("a place is also taken from the other side of a %d mm wall", (gap) => {
    // The right room's left wall is its edge 3 and runs upwards.
    const other = { ...door, id: "b", room: "right", edge: 3 };
    expect(fitOpening(flat(gap, door), { ...other, at: 1550 })).toBeUndefined();
    expect(fitOpening(flat(gap, door), { ...other, at: 450 })).toBeDefined();
  });
});

describe("panelCutouts", () => {
  test.each([0, 120])("a door opens the walls of both rooms (%d mm)", (gap) => {
    const plan = flat(gap, door);
    const cut = wallPanels(plan.rooms.map((r) => r.outline)).flatMap((panel) =>
      panelCutouts(plan, panel).map((c) => [panel.room, c.from, c.to, c.sill, c.top]),
    );
    expect(cut).toEqual([
      [0, 1000, 1900, 0, 2000],
      [1, 1100, 2000, 0, 2000],
    ]);
  });
});

describe("doors and furniture", () => {
  test("the swing starts at the hinge and turns to the chosen side", () => {
    const { rooms } = flat(0);
    const inward = doorSwing(rooms, door)!;
    expect(inward[0]).toEqual({ x: 4000, y: 1000 });
    expect(inward[1]!.x).toBeCloseTo(3100);
    expect(inward.at(-1)!.y).toBeCloseTo(1900);
    const outward = doorSwing(rooms, { ...door, swing: "out", hinge: "end" })!;
    expect(outward[0]).toEqual({ x: 4000, y: 1900 });
    expect(outward[1]!.x).toBeCloseTo(4900);
    expect(doorSwing(rooms, { ...door, kind: "window" })).toBeUndefined();
  });

  test("a piece in the swing is reported with how far it is in the way", () => {
    const plan = { ...flat(0, door), furniture: [box(3300, 1100)] };
    const [issue] = placementIssues(plan).get("box")!;
    expect(issue).toMatchObject({ kind: "door", opening: "door" });
    expect(issue!.depth).toBeGreaterThan(0);
    expect(issue!.depth).toBeLessThan(400);
    // On the other side of the wall, or next to the door, it is fine.
    for (const [x, y] of [
      [4300, 1100],
      [3800, 800],
    ] as const)
      expect(placementIssues({ ...plan, furniture: [box(x, y)] }).size).toBe(0);
  });
});
