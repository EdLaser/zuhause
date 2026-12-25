import { describe, expect, test } from "bun:test";
import type { TourStop } from "@zuhause/core";
import {
  ease,
  nearestStop,
  overlook,
  pathLength,
  pointOnPath,
  restOfPath,
  stopTowards,
  viewFrom,
} from "./walk.ts";

const path = [
  { x: 0, y: 0 },
  { x: 1000, y: 0 },
  { x: 1000, y: 500 },
];
const stop = (id: string, x: number, y: number, ...links: TourStop["links"]): TourStop => ({
  id,
  room: "r",
  position: { x, y },
  links,
});

test("a path is walked at even steps around its corners", () => {
  expect(pathLength(path)).toBe(1500);
  expect(pointOnPath(path, 400)).toEqual({ x: 400, y: 0 });
  expect(pointOnPath(path, 1250)).toEqual({ x: 1000, y: 250 });
  expect(pointOnPath(path, 9999)).toEqual({ x: 1000, y: 500 });
  expect(restOfPath(path, 400)).toEqual([{ x: 400, y: 0 }, ...path.slice(1)]);
  expect(restOfPath(path, 1500)).toEqual([{ x: 1000, y: 500 }]);
  expect([ease(0), ease(0.5), ease(1)]).toEqual([0, 0.5, 1]);
});

describe("stopTowards", () => {
  const here = stop("here", 0, 0, { to: "up", via: [] }, { to: "door", via: [{ x: 900, y: 0 }] });
  // Behind the door the way turns off to the top.
  const stops = [here, stop("up", 0, -2000), stop("door", 1500, -2500)];
  test("goes where one looks", () => {
    expect(stopTowards(stops, here, 0.3)?.id).toBe("up");
  });
  test("heads for the door, not for the spot behind it", () => {
    expect(stopTowards(stops, here, Math.PI / 2)?.id).toBe("door");
  });
  test("stays put when nothing lies that way", () => {
    expect(stopTowards(stops, here, Math.PI)).toBeUndefined();
  });
});

test("the nearest stop can be limited to a room", () => {
  const stops = [stop("a", 0, 0), { ...stop("b", 100, 0), room: "other" }];
  expect(nearestStop(stops, { x: 90, y: 0 })?.id).toBe("b");
  expect(nearestStop(stops, { x: 90, y: 0 }, "r")?.id).toBe("a");
  expect(nearestStop(stops, { x: 0, y: 0 }, "none")).toBeUndefined();
});

test("a room is seen from the stop farthest from its middle, or towards its far corner", () => {
  const outline = [
    { x: 0, y: 0 },
    { x: 4000, y: 0 },
    { x: 4000, y: 3000 },
  ];
  const middle = { x: 2000, y: 1500 };
  const stops = [stop("mid", 2100, 1500), stop("edge", 500, 400)];
  expect(overlook(stops, { id: "r" }, middle)?.id).toBe("edge");
  expect(viewFrom({ x: 500, y: 400 }, outline, middle)).toEqual(middle);
  expect(viewFrom({ x: 2100, y: 1500 }, outline, middle)).toEqual({ x: 0, y: 0 });
});
