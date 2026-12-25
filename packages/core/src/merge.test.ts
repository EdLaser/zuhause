import { describe, expect, test } from "bun:test";
import { mergeProject, sameContent, type ProjectContent } from "./merge.ts";
import type { FurnitureItem, Opening, Room } from "./schema.ts";

const room = (id: string, extra: Partial<Room> = {}): Room => ({
  id,
  name: id,
  outline: [
    { x: 0, y: 0 },
    { x: 4000, y: 0 },
    { x: 4000, y: 3000 },
    { x: 0, y: 3000 },
  ],
  ...extra,
});
const piece = (id: string, extra: Partial<FurnitureItem> = {}): FurnitureItem => ({
  id,
  name: id,
  dimensions: { width: 1000, depth: 500, height: 800 },
  position: { x: 1000, y: 1000 },
  rotation: 0,
  source: { type: "manual" },
  ...extra,
});
const door: Opening = {
  id: "door",
  kind: "door",
  room: "living",
  edge: 0,
  at: 500,
  width: 900,
  height: 2000,
  sill: 0,
} as Opening;
const content = (furniture: FurnitureItem[], extra = {}, name = "Flat"): ProjectContent => ({
  name,
  plan: { rooms: [room("living"), room("bath")], furniture, ...extra },
});

describe("sameContent", () => {
  test("ignores key order and undefined, not values", () => {
    expect(sameContent({ a: 1, b: [2], c: undefined }, { b: [2], a: 1 })).toBe(true);
    expect(sameContent({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameContent([1, 2], [2, 1])).toBe(false);
    expect(sameContent([1], [1, 2])).toBe(false);
    expect(sameContent({ a: null }, {})).toBe(false);
  });
});

describe("mergeProject", () => {
  const base = content([piece("sofa"), piece("table")]);

  test("keeps additions, moves and removals of both sides", () => {
    const mine = content([
      piece("sofa", { position: { x: 1, y: 1 } }),
      piece("table"),
      piece("lamp"),
    ]);
    const theirs = content([piece("sofa"), piece("bed")], { style: "warm" }, "Home");
    const merged = mergeProject(base, mine, theirs)!;
    expect(merged.name).toBe("Home");
    expect(merged.plan.furniture.map((f) => f.id)).toEqual(["sofa", "bed", "lamp"]);
    expect(merged.plan.furniture[0]!.position).toEqual({ x: 1, y: 1 });
    expect(merged.plan.style as string).toBe("warm");
  });

  test("one moves a piece while the other renames it", () => {
    const merged = mergeProject(
      base,
      content([piece("sofa", { rotation: 90 }), piece("table")]),
      content([piece("sofa", { name: "Couch" }), piece("table")]),
    )!;
    expect(merged.plan.furniture[0]).toEqual(piece("sofa", { rotation: 90, name: "Couch" }));
  });

  test("the same thing changed in two ways needs a decision", () => {
    const at = (x: number) => content([piece("sofa", { position: { x, y: 0 } }), piece("table")]);
    expect(mergeProject(base, at(1), at(2))).toBeUndefined();
    expect(mergeProject(base, at(1), at(1))).toEqual(at(1));
    // Moved here, removed there.
    expect(mergeProject(base, at(1), content([piece("table")]))).toBeUndefined();
  });

  test("a door goes with the room the other person removed", () => {
    const mine = content(base.plan.furniture, { openings: [door] });
    const theirs = { ...base, plan: { ...base.plan, rooms: [room("bath")] } };
    expect(mergeProject(base, mine, base)!.plan.openings).toEqual([door]);
    expect(mergeProject(base, mine, theirs)!.plan.openings).toBeUndefined();
  });
});
