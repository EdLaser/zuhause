import { describe, expect, test } from "bun:test";
import {
  addFurniture,
  addRoom,
  normalizeAngle,
  placementIssues,
  planBounds,
  removeFurniture,
  snap,
  snapAngle,
  updateFurniture,
} from "./plan.ts";
import { emptyPlan, type FurnitureItem, type Room } from "./schema.ts";

const room: Room = {
  id: "living",
  name: "Living room",
  outline: [
    { x: 0, y: 0 },
    { x: 4000, y: 0 },
    { x: 4000, y: 3000 },
    { x: 0, y: 3000 },
  ],
};

const piece = (id: string, x: number, y: number): FurnitureItem => ({
  id,
  name: id,
  dimensions: { width: 1000, depth: 600, height: 700 },
  position: { x, y },
  rotation: 0,
  source: { type: "manual" },
});

describe("snap", () => {
  test("rounds to the grid", () => {
    expect(snap(149, 100)).toBe(100);
    expect(snap(151, 100)).toBe(200);
    expect(snap(151, 0)).toBe(151);
  });
});

describe("snapAngle", () => {
  test("snaps to the nearest 45 degrees and keeps the length", () => {
    expect(snapAngle({ x: 0, y: 0 }, { x: 1000, y: 80 })).toEqual({ x: 1003, y: 0 });
    const diagonal = snapAngle({ x: 0, y: 0 }, { x: 1000, y: 900 });
    expect(diagonal.x).toBe(diagonal.y);
  });
});

describe("normalizeAngle", () => {
  test("wraps into [0, 360)", () => {
    expect(normalizeAngle(-90)).toBe(270);
    expect(normalizeAngle(450)).toBe(90);
  });
});

describe("plan updates", () => {
  test("are immutable", () => {
    const before = emptyPlan();
    const after = addFurniture(before, piece("a", 0, 0));
    expect(before.furniture).toHaveLength(0);
    expect(after.furniture).toHaveLength(1);
  });

  test("updateFurniture normalises rotation", () => {
    const plan = updateFurniture(addFurniture(emptyPlan(), piece("a", 0, 0)), "a", {
      rotation: -15,
    });
    expect(plan.furniture[0]!.rotation).toBe(345);
  });

  test("removeFurniture", () => {
    expect(removeFurniture(addFurniture(emptyPlan(), piece("a", 0, 0)), "a").furniture).toEqual([]);
  });
});

describe("placementIssues", () => {
  test("no rooms means no outside warnings", () => {
    const plan = addFurniture(emptyPlan(), piece("a", 10_000, 10_000));
    expect(placementIssues(plan).size).toBe(0);
  });

  test("reports collisions and pieces outside every room", () => {
    let plan = addRoom(emptyPlan(), room);
    plan = addFurniture(plan, piece("fine", 1000, 1000));
    plan = addFurniture(plan, piece("overlap", 1500, 1000));
    plan = addFurniture(plan, piece("out", 3900, 2000));
    const issues = placementIssues(plan);
    const kinds = (id: string) => issues.get(id)!.map((i) => i.kind);
    expect(kinds("fine")).toEqual(["collision"]);
    expect(kinds("overlap")).toEqual(["collision"]);
    expect(kinds("out")).toEqual(["outside"]);
  });

  test("collisions carry the overlap and the way out", () => {
    // a spans x 500..1500, b spans x 1300..2300: 200 mm overlap.
    const plan = addFurniture(
      addFurniture(emptyPlan(), piece("a", 1000, 1000)),
      piece("b", 1800, 1000),
    );
    const [issue] = placementIssues(plan).get("a")!;
    expect(issue).toMatchObject({ kind: "collision", with: "b" });
    if (issue?.kind !== "collision") throw new Error("expected collision");
    expect(issue.depth).toBeCloseTo(200);
    expect(issue.direction.x).toBeCloseTo(-1);
  });

  test("outside issues carry how far the piece sticks out", () => {
    // Room ends at x = 4000; the piece spans x 3400..4400.
    const plan = addFurniture(addRoom(emptyPlan(), room), piece("p", 3900, 1500));
    const [issue] = placementIssues(plan).get("p")!;
    expect(issue).toMatchObject({ kind: "outside", room: "living" });
    expect(issue!.depth).toBeCloseTo(400);
  });
});

describe("planBounds", () => {
  test("empty plan has no bounds", () => expect(planBounds(emptyPlan())).toBeUndefined());
  test("covers rooms and furniture", () => {
    const plan = addFurniture(addRoom(emptyPlan(), room), piece("a", 5000, 1000));
    expect(planBounds(plan)).toEqual({ min: { x: 0, y: 0 }, max: { x: 5500, y: 3000 } });
  });
});
