import { describe, expect, test } from "bun:test";
import { containsPoint, footprint, segmentDistance } from "./geometry.ts";
import type { FurnitureItem, Opening, Plan, Point, Room } from "./schema.ts";
import { tourRoute, tourStops, type TourStop } from "./tour.ts";

const polygon = (id: string, ...points: [number, number][]): Room => ({
  id,
  name: id,
  outline: points.map(([x, y]) => ({ x, y })),
});
const room = (id: string, x: number, y: number, w: number, h: number) =>
  polygon(id, [x, y], [x + w, y], [x + w, y + h], [x, y + h]);

let count = 0;
const piece = (x: number, y: number, w: number, d: number, height: number): FurnitureItem => ({
  id: `piece-${count++}`,
  name: "Kiste",
  dimensions: { width: w, depth: d, height },
  position: { x, y },
  rotation: 0,
  source: { type: "manual" },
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
const roomsOf = (stops: TourStop[]) => new Set(stops.map((s) => s.room));
const between = (stops: TourStop[], a: string, b: string) =>
  tourRoute(stops, stops.find((s) => s.room === a)!.id, stops.find((s) => s.room === b)!.id);
const wall = (p: Point, r: Room) =>
  Math.min(
    ...r.outline.map((a, i) =>
      segmentDistance({ a: p, b: p }, { a, b: r.outline[(i + 1) % r.outline.length]! }),
    ),
  );

/** Both rooms with a door, and a piece of the given height right in front of it. */
const blocked = (height: number) => flat(0, [door], [piece(3700, 1450, 500, 1200, height)]);
const stop = (id: string, x: number, ...to: string[]): TourStop => ({
  id,
  room: "r",
  position: { x, y: 0 },
  links: to.map((t) => ({ to: t, via: [] })),
});

describe("tourStops", () => {
  test("a small empty room has one stop, in its middle", () => {
    const stops = tourStops({ rooms: [room("bath", 0, 0, 2000, 2400)], furniture: [] });
    expect(stops).toHaveLength(1);
    expect(stops[0]).toMatchObject({ position: { x: 1000, y: 1200 }, links: [] });
  });

  test("a large room has several stops, all linked, none next to each other", () => {
    const stops = tourStops({ rooms: [room("hall", 0, 0, 9000, 6000)], furniture: [] });
    expect(stops.length).toBeGreaterThan(3);
    for (const a of stops) {
      expect(tourRoute(stops, stops[0]!.id, a.id)).toBeDefined();
      for (const b of stops)
        if (a !== b)
          expect(
            Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y),
          ).toBeGreaterThanOrEqual(900);
    }
  });

  test("stops keep clear of walls and furniture, but may stand on a rug", () => {
    const home = room("living", 0, 0, 5000, 4000);
    const sofa = piece(2500, 2000, 2200, 950, 850);
    const rug = piece(2500, 2000, 5000, 4000, 10);
    const stops = tourStops({ rooms: [home], furniture: [sofa, rug] });
    for (const { position } of stops) {
      expect(containsPoint(footprint(sofa), position)).toBe(false);
      expect(wall(position, home)).toBeGreaterThanOrEqual(300);
    }
  });

  test("a room full of furniture and one as small as a cupboard still get a stop inside", () => {
    const rooms = [room("full", 0, 0, 3000, 3000), room("tiny", 5000, 0, 150, 150)];
    const stops = tourStops({ rooms, furniture: [piece(1500, 1500, 3000, 3000, 2000)] });
    expect(roomsOf(stops)).toEqual(new Set(["full", "tiny"]));
    for (const s of stops)
      expect(containsPoint(rooms.find((r) => r.id === s.room)!.outline, s.position)).toBe(true);
  });

  test.each([0, 150])("a door links both rooms, straight through the opening (gap %d)", (gap) => {
    const stops = tourStops(flat(gap, [door]));
    const link = stops
      .flatMap((s) => s.links.map((l) => ({ from: s, ...l })))
      .find((l) => l.opening === "door" && l.from.room === "left")!;
    expect(link.via).toEqual([
      { x: 3800, y: 1450 },
      { x: 4200 + gap, y: 1450 },
    ]);
    expect(stops.find((s) => s.id === link.to)!.room).toBe("right");
    expect(between(stops, "left", "right")).toBeDefined();
    expect(between(stops, "right", "left")).toBeDefined();
  });

  test("a doorway links rooms as well; windows and front doors do not", () => {
    expect(
      between(tourStops(flat(0, [{ ...door, kind: "passage" }])), "left", "right"),
    ).toBeDefined();
    const closed = tourStops(
      flat(0, [
        { ...door, kind: "window", sill: 900, height: 1200 },
        { ...door, id: "front", edge: 3 },
      ]),
    );
    expect(roomsOf(closed)).toEqual(new Set(["left", "right"]));
    expect(between(closed, "left", "right")).toBeUndefined();
  });

  test("a wardrobe in front of the door blocks the way, a low table does not", () => {
    expect(between(tourStops(blocked(2000)), "left", "right")).toBeUndefined();
    expect(between(tourStops(blocked(450)), "left", "right")).toBeDefined();
  });

  test("ways lead around the corner of an L-shaped room, never through its walls", () => {
    const corner = polygon(
      "l",
      [0, 0],
      [6000, 0],
      [6000, 1200],
      [1200, 1200],
      [1200, 6000],
      [0, 6000],
    );
    const stops = tourStops({ rooms: [corner], furniture: [] });
    for (const s of stops) expect(tourRoute(stops, stops[0]!.id, s.id)).toBeDefined();
    const byId = new Map(stops.map((s) => [s.id, s.position]));
    for (const s of stops)
      for (const l of s.links)
        corner.outline.forEach((a, i) =>
          expect(
            segmentDistance(
              { a: s.position, b: byId.get(l.to)! },
              { a, b: corner.outline[(i + 1) % corner.outline.length]! },
            ),
          ).toBeGreaterThan(0),
        );
  });

  test("ways lead around a tall shelf that divides a room", () => {
    const divider = piece(3000, 1500, 300, 3000, 2000);
    const stops = tourStops({ rooms: [room("studio", 0, 0, 6000, 4500)], furniture: [divider] });
    for (const s of stops) {
      const route = tourRoute(stops, stops[0]!.id, s.id)!;
      expect(route).toBeDefined();
      const shape = footprint(divider);
      route.path
        .slice(1)
        .forEach((b, i) =>
          shape.forEach((p, j) =>
            expect(
              segmentDistance({ a: route.path[i]!, b }, { a: p, b: shape[(j + 1) % 4]! }),
            ).toBeGreaterThan(0),
          ),
        );
    }
  });

  test("an empty plan has no stops", () => {
    expect(tourStops({ rooms: [], furniture: [] })).toEqual([]);
  });
});

describe("tourRoute", () => {
  test("takes the shorter of two ways and lists every point on it", () => {
    const stops = [
      stop("a", 0, "far", "b"),
      stop("b", 1000, "c"),
      stop("c", 2000),
      stop("far", 9000, "c"),
    ];
    expect(tourRoute(stops, "a", "c")).toEqual({
      stops: ["a", "b", "c"],
      path: [
        { x: 0, y: 0 },
        { x: 1000, y: 0 },
        { x: 2000, y: 0 },
      ],
    });
  });
  test("staying where one is needs no way, and unknown stops have none", () => {
    expect(tourRoute([stop("a", 0)], "a", "a")?.path).toHaveLength(1);
    expect(tourRoute([stop("a", 0)], "a", "x")).toBeUndefined();
  });
});
