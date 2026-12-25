import { describe, expect, test } from "bun:test";
import { createSteering, stride } from "./steering.ts";

describe("steering", () => {
  test("keys count while they are held, together with others", () => {
    const steering = createSteering();
    expect(steering.read(0)).toBeUndefined();
    steering.press("KeyW", 0);
    steering.press("ArrowLeft", 0);
    expect(steering.read(5000)).toEqual({ forward: 1, sideways: 0, turn: -1, fast: false });
    steering.release("KeyW");
    expect(steering.read(5000)).toMatchObject({ forward: 0, turn: -1 });
    steering.release("ArrowLeft");
    expect(steering.read(5000)).toBeUndefined();
  });

  test("a short tap still moves a little", () => {
    const steering = createSteering();
    steering.press("KeyD", 0);
    steering.release("KeyD");
    expect(steering.read(50)?.sideways).toBe(1);
    expect(steering.read(200)).toBeUndefined();
  });

  test("the joystick sets the pace and has a quiet middle", () => {
    const steering = createSteering();
    steering.push({ x: 0.05, y: 0.05 });
    expect(steering.read(0)).toBeUndefined();
    steering.push({ x: 0, y: 1 });
    expect(steering.read(0)?.forward).toBe(1);
    steering.push({ x: 0, y: 0.5 });
    expect(steering.read(0)?.forward).toBeLessThan(0.5);
    steering.letGo();
    expect(steering.read(0)).toBeUndefined();
  });
});

const still = { forward: 0, sideways: 0, turn: 0, fast: false };
const length = (wish: Partial<typeof still>) => {
  const { by } = stride({ ...still, ...wish }, 0.4, 1);
  return Math.hypot(by.x, by.y);
};

describe("stride", () => {
  test("goes where one looks, and sideways to the right of it", () => {
    // Looking to the plan's right edge.
    const ahead = stride({ ...still, forward: 1 }, Math.PI / 2, 1).by;
    expect(ahead.x).toBeGreaterThan(1000);
    expect(ahead.y).toBeCloseTo(0);
    const right = stride({ ...still, sideways: 1 }, Math.PI / 2, 1).by;
    expect(right.x).toBeCloseTo(0);
    expect(right.y).toBeGreaterThan(1000);
  });
  test("is no longer diagonally, but in a hurry", () => {
    expect(length({ forward: 1, sideways: 1 })).toBeCloseTo(length({ forward: 1 }));
    expect(length({ forward: 1, fast: true })).toBeGreaterThan(length({ forward: 1 }));
  });
});
