import { describe, expect, test } from "bun:test";
import {
  analyseScan,
  calibrateUnderlay,
  closeDoorways,
  inkMask,
  luminance,
  planToUnderlay,
  recogniseRoom,
  simplifyOutline,
  traceOutline,
  underlayToPlan,
  type Raster,
} from "./scan.ts";
import type { Point, Underlay } from "./schema.ts";

const W = 220;
const H = 160;
/** 20 mm per pixel: the test plan is 4.4 m × 3.2 m. */
const MM_PER_PX = 20;

/** A white sheet to draw a plan on. */
const sheet = (width = W, height = H) => ({
  width,
  height,
  gray: new Uint8Array(width * height).fill(250),
});
type Sheet = ReturnType<typeof sheet>;

/** Fills [x0, x1) × [y0, y1) with a grey value. */
function paint(s: Sheet, x0: number, y0: number, x1: number, y1: number, value = 20) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s.gray[y * s.width + x] = value;
}

/**
 * Two rooms in a frame of walls `t` px thick: a dividing wall at x = 110 with a door
 * opening between y = 60 and 100. The left room's floor is x 18–110, y 18–142 for t = 8.
 */
function twoRooms(t = 8) {
  const s = sheet();
  paint(s, 10, 10, 210, 10 + t);
  paint(s, 10, 150 - t, 210, 150);
  paint(s, 10, 10, 10 + t, 150);
  paint(s, 210 - t, 10, 210, 150);
  paint(s, 110, 10, 110 + t, 60);
  paint(s, 110, 100, 110 + t, 150);
  return s;
}

const analyse = (s: Sheet) => analyseScan(s.gray, s.width, s.height, MM_PER_PX);
const box = (outline: Point[]) => ({
  minX: Math.min(...outline.map((p) => p.x)),
  minY: Math.min(...outline.map((p) => p.y)),
  maxX: Math.max(...outline.map((p) => p.x)),
  maxY: Math.max(...outline.map((p) => p.y)),
});

describe("luminance", () => {
  test("reads transparent pixels as paper", () => {
    expect([...luminance(new Uint8Array([0, 0, 0, 255, 0, 0, 0, 0, 255, 255, 255, 255]))]).toEqual([
      0, 255, 255,
    ]);
  });
});

describe("inkMask", () => {
  test("finds lines on unevenly lit paper", () => {
    // Paper fades from 150 to 250 across the sheet, as in a photo with a shadow.
    const s = sheet(200, 40);
    for (let x = 0; x < 200; x++) paint(s, x, 0, x + 1, 40, 150 + x / 2);
    paint(s, 20, 0, 24, 40, 30);
    paint(s, 180, 0, 184, 40, 60);
    const ink = inkMask(s.gray, s.width, s.height);
    const at = (x: number, y: number) => ink.data[y * s.width + x];
    expect([at(22, 20), at(182, 20)]).toEqual([1, 1]);
    expect([at(5, 20), at(100, 20), at(195, 20)]).toEqual([0, 0, 0]);
  });
});

describe("traceOutline", () => {
  test("follows an L-shaped region clockwise", () => {
    const width = 5;
    const region = new Uint8Array(width * 5);
    // L: a column x 1–2, y 1–4, and a foot x 1–4, y 3–4.
    for (const [x, y] of [
      [1, 1],
      [1, 2],
      [1, 3],
      [2, 3],
      [3, 3],
    ] as const)
      region[y * width + x] = 1;
    expect(traceOutline(region, width, 5)).toEqual([
      { x: 2, y: 1 },
      { x: 2, y: 3 },
      { x: 4, y: 3 },
      { x: 4, y: 4 },
      { x: 1, y: 4 },
      { x: 1, y: 1 },
    ]);
  });
});

describe("simplifyOutline", () => {
  test("drops pixel steps and squares nearly straight walls", () => {
    const stairs: Point[] = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 1 },
      { x: 100, y: 1 },
      { x: 100, y: 60 },
      { x: 0, y: 60 },
    ];
    expect(simplifyOutline(stairs, 1.5)).toEqual([
      { x: 0, y: 0.5 },
      { x: 100, y: 0.5 },
      { x: 100, y: 60 },
      { x: 0, y: 60 },
    ]);
  });
});

/** A raster from rows of text: "#" is ink. */
const raster = (rows: string[]): Raster => ({
  width: rows[0]!.length,
  height: rows.length,
  data: Uint8Array.from(rows.join("").split(""), (c) => (c === "#" ? 1 : 0)),
});

describe("closeDoorways", () => {
  test("bridges a gap inside a long wall but not across a hallway", () => {
    const wall = raster(["#####...#####"]);
    expect([...closeDoorways(wall, 3, 4).data].every((v) => v === 1)).toBe(true);
    const hallway = raster(["##...##"]);
    expect([...closeDoorways(hallway, 3, 4).data].join("")).toBe("1100011");
  });
});

describe("recogniseRoom", () => {
  test("finds a room along the walls' inner faces, with the door closed", () => {
    const result = recogniseRoom(analyse(twoRooms()), { x: 50, y: 80 });
    expect(result).toEqual({
      ok: true,
      from: "walls",
      outline: [
        { x: 110, y: 18 },
        { x: 110, y: 142 },
        { x: 18, y: 142 },
        { x: 18, y: 18 },
      ],
    });
  });

  test("ignores labels and dimension lines inside the room", () => {
    const s = twoRooms();
    paint(s, 18, 120, 110, 121);
    paint(s, 40, 40, 70, 42);
    paint(s, 40, 40, 42, 55);
    const result = recogniseRoom(analyse(s), { x: 50, y: 80 });
    expect(result.ok && result.from).toBe("walls");
    expect(result.ok && box(result.outline)).toEqual({ minX: 18, minY: 18, maxX: 110, maxY: 142 });
  });

  test("falls back to drawn lines when walls are thin outlines", () => {
    const result = recogniseRoom(analyse(twoRooms(2)), { x: 50, y: 80 });
    expect(result.ok && result.from).toBe("lines");
    // The lines are thickened by a pixel to close hairline gaps, so the faces move in by one.
    expect(result.ok && box(result.outline)).toEqual({ minX: 13, minY: 13, maxX: 109, maxY: 147 });
  });

  test("explains why nothing was found", () => {
    const plan = analyse(twoRooms());
    expect(recogniseRoom(plan, { x: 12, y: 80 })).toEqual({ ok: false, reason: "on-wall" });
    expect(recogniseRoom(plan, { x: 3, y: 3 })).toEqual({ ok: false, reason: "open" });

    const broken = twoRooms();
    paint(broken, 10, 30, 18, 130, 250);
    expect(recogniseRoom(analyse(broken), { x: 50, y: 80 })).toEqual({ ok: false, reason: "open" });

    const closet = twoRooms();
    paint(closet, 18, 60, 60, 66);
    paint(closet, 54, 18, 60, 66);
    expect(recogniseRoom(analyse(closet), { x: 30, y: 30 })).toEqual({
      ok: false,
      reason: "too-small",
    });
  });
});

describe("underlay calibration", () => {
  const underlay: Underlay = {
    imageId: "00000000-0000-4000-8000-000000000000",
    width: 1000,
    height: 800,
    origin: { x: 500, y: -200 },
    mmPerPx: 10,
    calibrated: false,
  };

  test("maps image pixels to the plan and back", () => {
    expect(underlayToPlan(underlay, { x: 100, y: 50 })).toEqual({ x: 1500, y: 300 });
    expect(planToUnderlay(underlay, { x: 1500, y: 300 })).toEqual({ x: 100, y: 50 });
  });

  test("sets the scale from one length and keeps the first point in place", () => {
    const a = { x: 100, y: 50 };
    const b = { x: 400, y: 450 };
    const calibrated = calibrateUnderlay(underlay, a, b, 2500);
    expect(calibrated.mmPerPx).toBe(5);
    expect(calibrated.calibrated).toBe(true);
    expect(underlayToPlan(calibrated, a)).toEqual(underlayToPlan(underlay, a));
    expect(calibrateUnderlay(underlay, a, a, 2500)).toBe(underlay);
  });
});
