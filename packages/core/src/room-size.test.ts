import { describe, expect, test } from "bun:test";
import { placeOpening } from "./openings.ts";
import { movedWall, moveWall, rectangleSides, setWallLength, sharesWalls } from "./room-size.ts";
import type { Opening, Plan, Point, Room } from "./schema.ts";

const points = (...xy: [number, number][]): Point[] => xy.map(([x, y]) => ({ x, y }));
const box = (id: string, x: number, y: number, w: number, d: number): Room => ({
  id,
  name: id,
  outline: points([x, y], [x + w, y], [x + w, y + d], [x, y + d]),
});
const door = (room: string, edge: number, at: number, id = "door"): Opening => ({
  id,
  room,
  edge,
  at,
  kind: "door",
  width: 900,
  height: 2010,
  sill: 0,
});
const plan = (rooms: Room[], openings?: Opening[]): Plan => ({
  rooms,
  furniture: [],
  ...(openings && { openings }),
});
const changed = (result: ReturnType<typeof moveWall>): Plan => {
  if (typeof result === "string") throw new Error(`refused: ${result}`);
  return result;
};
const outline = (result: ReturnType<typeof moveWall>, id: string) =>
  changed(result).rooms.find((r) => r.id === id)!.outline;

describe("setWallLength", () => {
  const room = box("a", 0, 0, 4000, 3000);

  test("moves the right and the lower wall, whichever side is changed", () => {
    const wider = box("a", 0, 0, 4250, 3000).outline;
    expect(outline(setWallLength(plan([room]), "a", 0, 4250), "a")).toEqual(wider);
    expect(outline(setWallLength(plan([room]), "a", 2, 4250), "a")).toEqual(wider);
    const shallower = box("a", 0, 0, 4000, 2505).outline;
    expect(outline(setWallLength(plan([room]), "a", 1, 2505), "a")).toEqual(shallower);
    expect(outline(setWallLength(plan([room]), "a", 3, 2505), "a")).toEqual(shallower);
  });

  test("works for rooms drawn the other way round", () => {
    const reversed = { ...room, outline: room.outline.toReversed() };
    expect(outline(setWallLength(plan([reversed]), "a", 0, 4250), "a")).toEqual(
      box("a", 0, 0, 4250, 3000).outline.toReversed(),
    );
  });

  test("changes one part of an L-shaped room", () => {
    const l = {
      ...room,
      outline: points([0, 0], [4000, 0], [4000, 2000], [2000, 2000], [2000, 3000], [0, 3000]),
    };
    expect(outline(setWallLength(plan([l]), "a", 1, 2300), "a")).toEqual(
      points([0, 0], [4000, 0], [4000, 2300], [2000, 2300], [2000, 3000], [0, 3000]),
    );
  });

  test("keeps the direction of slanted walls", () => {
    const slanted = { ...room, outline: points([0, 0], [4000, 0], [5000, 3000], [0, 3000]) };
    expect(outline(setWallLength(plan([slanted]), "a", 0, 4500), "a")).toEqual(
      points([0, 0], [4500, 0], [5500, 3000], [0, 3000]),
    );
  });

  test("moves only the corner between two walls in one line", () => {
    const split = {
      ...room,
      outline: points([0, 0], [1000, 0], [4000, 0], [4000, 3000], [0, 3000]),
    };
    expect(outline(setWallLength(plan([split]), "a", 0, 1500), "a")).toEqual(
      points([0, 0], [1500, 0], [4000, 0], [4000, 3000], [0, 3000]),
    );
  });
});

describe("moveWall", () => {
  test("moves a wall outwards or inwards, and leaves the plan it got alone", () => {
    const before = plan([box("a", 0, 0, 4000, 3000)]);
    expect(outline(moveWall(before, "a", 3, 500), "a")).toEqual(
      box("a", -500, 0, 4500, 3000).outline,
    );
    expect(outline(moveWall(before, "a", 0, -500), "a")).toEqual(
      box("a", 0, 500, 4000, 2500).outline,
    );
    expect(before.rooms[0]).toEqual(box("a", 0, 0, 4000, 3000));
  });

  test("moves a wall as a whole when it has corners within it", () => {
    const split = {
      ...box("a", 0, 0, 4000, 3000),
      outline: points([0, 0], [1000, 0], [4000, 0], [4000, 3000], [0, 3000]),
    };
    for (const edge of [0, 1])
      expect(outline(moveWall(plan([split]), "a", edge, 200), "a")).toEqual(
        points([0, -200], [1000, -200], [4000, -200], [4000, 3000], [0, 3000]),
      );
  });

  test("refuses to push a wall through the room or into another of its walls", () => {
    const room = box("a", 0, 0, 4000, 3000);
    expect(moveWall(plan([room]), "a", 1, -4000)).toBe("shape");
    expect(moveWall(plan([room]), "a", 1, -3950)).toBe("shape");
    // A U-shaped room: the bottom of its notch must not reach the wall below.
    const u = {
      ...room,
      outline: points(
        [0, 0],
        [1000, 0],
        [1000, 2000],
        [3000, 2000],
        [3000, 0],
        [4000, 0],
        [4000, 3000],
        [0, 3000],
      ),
    };
    expect(moveWall(plan([u]), "a", 2, -500)).not.toBe("shape");
    expect(moveWall(plan([u]), "a", 2, -1200)).toBe("shape");
  });

  test("takes the neighbour's side of a shared wall along, or leaves it", () => {
    const before = plan([box("a", 0, 0, 4000, 3000), box("b", 4000, 0, 3000, 3000)]);
    const together = moveWall(before, "a", 1, 300);
    expect(outline(together, "a")).toEqual(box("a", 0, 0, 4300, 3000).outline);
    expect(outline(together, "b")).toEqual(box("b", 4300, 0, 2700, 3000).outline);
    const alone = moveWall(before, "a", 1, 300, { shared: false });
    expect(outline(alone, "a")).toEqual(box("a", 0, 0, 4300, 3000).outline);
    expect(outline(alone, "b")).toEqual(before.rooms[1]!.outline);
  });

  test("keeps the wall's thickness on a scanned plan", () => {
    const before = plan([box("a", 0, 0, 4000, 3000), box("b", 4115, 0, 3000, 3000)]);
    expect(outline(moveWall(before, "a", 1, -300), "b")).toEqual(
      box("b", 3815, 0, 3300, 3000).outline,
    );
  });

  test("moves every room along the wall, and none that only touches a corner", () => {
    const before = plan([
      box("a", 0, 0, 4000, 3000),
      box("b", 4000, 0, 3000, 3000),
      box("hall", 0, 3000, 7000, 1500),
      box("corner", 7000, 4500, 1000, 1000),
    ]);
    const after = moveWall(before, "a", 2, 200);
    expect(outline(after, "a")).toEqual(box("a", 0, 0, 4000, 3200).outline);
    expect(outline(after, "b")).toEqual(box("b", 4000, 0, 3000, 3200).outline);
    expect(outline(after, "hall")).toEqual(box("hall", 0, 3200, 7000, 1300).outline);
    expect(outline(after, "corner")).toEqual(before.rooms[3]!.outline);
  });

  test("refuses when the neighbour has no room left", () => {
    const before = plan([box("a", 0, 0, 4000, 3000), box("b", 4000, 0, 1000, 3000)]);
    expect(moveWall(before, "a", 1, 1000)).toBe("shape");
    expect(moveWall(before, "a", 1, 1000, { shared: false })).not.toBe("shape");
  });
});

const centre = (p: Plan, id = "door") => {
  const { a, b } = placeOpening(
    p.rooms,
    p.openings!.find((o) => o.id === id)!,
  )!;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
};

describe("doors and windows", () => {
  const room = box("a", 0, 0, 4000, 3000);
  test("stay where they are when the wall gets longer at its start", () => {
    const before = plan([room], [door("a", 0, 2000)]);
    const after = changed(moveWall(before, "a", 3, 500));
    expect(after.openings![0]!.at).toBe(2500);
    expect(centre(after)).toEqual(centre(before));
  });

  test("go along with their own wall", () => {
    const after = changed(moveWall(plan([room], [door("a", 1, 1000)]), "a", 1, 500));
    expect(centre(after)).toEqual({ x: 4500, y: 1000 });
  });

  test("slide back into a wall that gets shorter", () => {
    const after = changed(moveWall(plan([room], [door("a", 0, 3400)]), "a", 1, -1000));
    expect(after.openings![0]!.at).toBe(2550);
  });

  test("refuse a wall that gets too short for them", () => {
    expect(moveWall(plan([room], [door("a", 0, 2000)]), "a", 1, -3200)).toBe("opening");
    const two = [door("a", 0, 600, "one"), door("a", 0, 3400, "two")];
    expect(moveWall(plan([room], two), "a", 1, -2000)).not.toBe("opening");
    expect(moveWall(plan([room], two), "a", 1, -2400)).toBe("opening");
  });
});

test("rectangleSides tells which sides are width and depth", () => {
  const room = box("a", 0, 0, 4000, 3000).outline;
  expect(rectangleSides(room)).toEqual({ width: 0, depth: 1 });
  expect(rectangleSides([...room.slice(1), room[0]!])).toEqual({ width: 1, depth: 0 });
  expect(rectangleSides(points([0, 0], [4000, 0], [5000, 3000], [0, 3000]))).toBeUndefined();
  expect(rectangleSides(points([0, 0], [4000, 0], [0, 3000]))).toBeUndefined();
});

test("sharesWalls sees rooms behind a wall", () => {
  const [a, b, far] = [
    box("a", 0, 0, 4000, 3000),
    box("b", 4100, 1000, 3000, 3000),
    box("far", 0, 5000, 1000, 1000),
  ];
  expect(sharesWalls({ rooms: [a, b, far] }, a)).toBe(true);
  expect(sharesWalls({ rooms: [a, b, far] }, far)).toBe(false);
});

describe("movedWall", () => {
  test("is the one at the right or lower end", () => {
    const room = box("a", 0, 0, 4000, 3000);
    expect([0, 1, 2, 3].map((edge) => movedWall(room, edge))).toEqual([1, 2, 1, 2]);
  });
  test("is none where the wall runs on in the same line", () => {
    const room = { outline: points([0, 0], [2000, 0], [4000, 0], [4000, 3000], [0, 3000]) };
    expect(movedWall(room, 0)).toBeUndefined();
  });
});
