import type { Point } from "@zuhause/core";

/** What the person at the controls wants right now; each from −1 to 1. */
export interface Steering {
  forward: number;
  /** To the right is positive. */
  sideways: number;
  /** Turning to the right is positive. */
  turn: number;
  fast: boolean;
}

/** Walking keys by their place on the keyboard, so they lie the same on every layout. */
const KEYS: Record<string, Partial<Steering>> = {
  KeyW: { forward: 1 },
  KeyS: { forward: -1 },
  KeyA: { sideways: -1 },
  KeyD: { sideways: 1 },
  ArrowUp: { forward: 1 },
  ArrowDown: { forward: -1 },
  ArrowLeft: { turn: -1 },
  ArrowRight: { turn: 1 },
};
export const isWalkingKey = (code: string): boolean => code in KEYS;

/** Even a short tap on a key counts for this long, in ms. */
const TAP = 120;
/** The middle of the joystick where nothing happens yet. */
const DEAD_ZONE = 0.12;

const eased = (v: number) =>
  Math.abs(v) < DEAD_ZONE ? 0 : (Math.sign(v) * (Math.abs(v) - DEAD_ZONE)) / (1 - DEAD_ZONE);
const limit = (v: number) => Math.max(-1, Math.min(1, v));

/** Collects held keys and the joystick into one wish. Times are in ms. */
export function createSteering() {
  const keys = new Map<string, { since: number; released: boolean }>();
  let stick = { x: 0, y: 0 };
  let fast = false;

  return {
    press(code: string, now: number, shift = false) {
      fast = shift;
      const held = keys.get(code);
      if (!held || held.released) keys.set(code, { since: now, released: false });
    },
    release(code: string) {
      const held = keys.get(code);
      if (held) held.released = true;
    },
    setFast: (on: boolean) => (fast = on),
    /** Joystick position: x to the right, y forward, each from −1 to 1. */
    push: (to: { x: number; y: number }) => (stick = to),
    letGo() {
      keys.clear();
      stick = { x: 0, y: 0 };
      fast = false;
    },
    /** The wish at a time, or undefined when all controls are at rest. */
    read(now: number): Steering | undefined {
      const wish = { forward: eased(stick.y), sideways: 0, turn: eased(stick.x) };
      for (const [code, held] of keys) {
        if (held.released && now - held.since >= TAP) {
          keys.delete(code);
          continue;
        }
        const { forward = 0, sideways = 0, turn = 0 } = KEYS[code] ?? {};
        wish.forward += forward;
        wish.sideways += sideways;
        wish.turn += turn;
      }
      const any = keys.size || wish.forward || wish.turn;
      if (!any) return undefined;
      return {
        forward: limit(wish.forward),
        sideways: limit(wish.sideways),
        turn: limit(wish.turn),
        fast,
      };
    },
  };
}

/** Millimetres per second on foot, and in a hurry. */
const PACE = 1700;
const FAST_PACE = 3400;
/** Radians per second at full turn. */
const TURN_PACE = 1.6;

/** How far one gets in `seconds`: the step on the plan, and the turn in radians. */
export function stride(wish: Steering, yaw: number, seconds: number): { by: Point; turn: number } {
  // Diagonally one is no faster than straight on.
  const pace =
    (wish.fast ? FAST_PACE : PACE) / Math.max(1, Math.hypot(wish.forward, wish.sideways));
  const [ahead, aside] = [wish.forward * pace * seconds, wish.sideways * pace * seconds];
  return {
    by: {
      x: Math.sin(yaw) * ahead + Math.cos(yaw) * aside,
      y: -Math.cos(yaw) * ahead + Math.sin(yaw) * aside,
    },
    turn: wish.turn * TURN_PACE * seconds,
  };
}
