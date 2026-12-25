import { describe, expect, test } from "bun:test";
import {
  dragGaze,
  eyeHeight,
  gazeDirection,
  headingTo,
  MIN_FOV,
  turnGaze,
  wrapAngle,
  zoomFov,
} from "./look-around.ts";

const DEG = Math.PI / 180;

describe("looking around", () => {
  test("a heading and its direction agree: right on the plan is right in the scene", () => {
    const yaw = headingTo({ x: 1000, y: 1000 }, { x: 3000, y: 1000 });
    const [x, y, z] = gazeDirection({ yaw, pitch: 0 });
    expect([x, y, z].map((v) => Math.round(v * 1000) / 1000 + 0)).toEqual([1, 0, 0]);
    // Down the plan is towards positive z.
    const down = gazeDirection({ yaw: headingTo({ x: 0, y: 0 }, { x: 0, y: 5 }), pitch: 0 });
    expect(down[2]).toBeCloseTo(1);
  });

  test("the picture follows the pointer", () => {
    const start = { yaw: 0, pitch: 0 };
    const view = { fov: 60, height: 600 };
    // Pulling the picture to the right shows more of what is on the left.
    expect(dragGaze(start, 100, 0, view).yaw).toBeCloseTo(-10 * DEG);
    expect(dragGaze(start, 0, 100, view).pitch).toBeCloseTo(10 * DEG);
  });

  test("one can turn all the way round, but not tip over", () => {
    let gaze = { yaw: 0, pitch: 0 };
    for (let i = 0; i < 8; i++) gaze = turnGaze(gaze, 45 * DEG, 30 * DEG);
    expect(gaze.yaw).toBeCloseTo(0);
    expect(gaze.pitch).toBeLessThan(90 * DEG);
  });

  test("angles take the short way round", () => {
    expect(wrapAngle(350 * DEG)).toBeCloseTo(-10 * DEG);
    expect(wrapAngle(-190 * DEG)).toBeCloseTo(170 * DEG);
  });

  test("eyes are a little below the top of the head, and lower where one has to duck", () => {
    expect(eyeHeight(1700, 2500)).toBeCloseTo(1598);
    expect(eyeHeight(1100, 2500)).toBeLessThan(1100);
    expect(eyeHeight(2000, 1000)).toBe(900);
  });

  test("zooming stays within limits", () => {
    expect(zoomFov(60, 1.25)).toBeCloseTo(48);
    expect(zoomFov(MIN_FOV, 2)).toBe(MIN_FOV);
  });
});
