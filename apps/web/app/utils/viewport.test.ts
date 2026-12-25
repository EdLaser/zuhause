import type { Point } from "@zuhause/core";
import { describe, expect, test } from "bun:test";
import {
  fitBounds,
  gridStep,
  pinch,
  toScreen,
  toWorld,
  zoomAt,
  type Viewport,
} from "./viewport.ts";

const v: Viewport = { offset: { x: 50, y: 20 }, scale: 0.1 };

describe("viewport", () => {
  test("toWorld inverts toScreen", () => {
    const p = { x: 1234, y: -567 };
    const back = toWorld(v, toScreen(v, p));
    expect(back.x).toBeCloseTo(p.x);
    expect(back.y).toBeCloseTo(p.y);
  });

  test("zoomAt keeps the anchor fixed", () => {
    const anchor = { x: 300, y: 200 };
    const before = toWorld(v, anchor);
    const after = toWorld(zoomAt(v, anchor, 2), anchor);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  test("fitBounds centres the box", () => {
    const fitted = fitBounds(
      { min: { x: 0, y: 0 }, max: { x: 4000, y: 2000 } },
      { width: 800, height: 600 },
    );
    const centre = toScreen(fitted, { x: 2000, y: 1000 });
    expect(centre.x).toBeCloseTo(400);
    expect(centre.y).toBeCloseTo(300);
  });

  test("two fingers keep the plan under them", () => {
    const before: [Point, Point] = [
      { x: 100, y: 200 },
      { x: 200, y: 200 },
    ];
    const now: [Point, Point] = [
      { x: 80, y: 260 },
      { x: 280, y: 260 },
    ];
    const pinched = pinch(v, before, now);
    expect(pinched.scale).toBeCloseTo(0.2);
    for (const i of [0, 1] as const) {
      const onPlan = toWorld(v, before[i]);
      expect(toScreen(pinched, onPlan).x).toBeCloseTo(now[i].x);
      expect(toScreen(pinched, onPlan).y).toBeCloseTo(now[i].y);
    }
  });

  test("fitBounds keeps per-side insets clear", () => {
    const fitted = fitBounds(
      { min: { x: 0, y: 0 }, max: { x: 4000, y: 4000 } },
      { width: 800, height: 600 },
      { top: 20, right: 20, bottom: 100, left: 20 },
    );
    expect(toScreen(fitted, { x: 0, y: 0 }).y).toBeCloseTo(20);
    expect(toScreen(fitted, { x: 0, y: 4000 }).y).toBeCloseTo(500);
  });

  test("gridStep grows when zoomed out", () => {
    expect(gridStep(0.2)).toBe(100);
    expect(gridStep(0.01)).toBe(5000);
  });
});

import { formatLength } from "./units.ts";
test("formatLength uses a German decimal comma", () => {
  expect(formatLength(1800)).toBe("1,80 m");
  expect(formatLength(950)).toBe("95 cm");
});
