import type { Point } from "@zuhause/core";
import type { Vec3 } from "./camera.ts";

/** Eye height in metres when standing in a room. */
export const EYE_HEIGHT = 1.6;
/** Body height in millimetres unless set otherwise, and how far it can be set. */
export const PERSON_HEIGHT = { usual: 1700, min: 1000, max: 2200 };
/** Space kept between the eyes and what is above them, in millimetres. */
const ABOVE_EYES = 100;

/**
 * Eye height in millimetres of someone of a given body height, who ducks where there is less
 * headroom.
 */
export const eyeHeight = (person: number, headroom: number): number =>
  Math.min(person * 0.94, headroom - ABOVE_EYES);

/** Where someone standing on a spot looks, in radians. */
export interface Gaze {
  /** Clockwise on the plan; 0 looks to the plan's top edge. */
  yaw: number;
  /** Up is positive. */
  pitch: number;
}

/** Straight up or down is left out: there the sideways direction would flip. */
const MAX_PITCH = (75 * Math.PI) / 180;
export const MIN_FOV = 25;
const MAX_FOV = 95;

/** Heading from one point on the plan to another. */
export const headingTo = (from: Point, to: Point): number =>
  Math.atan2(to.x - from.x, from.y - to.y);

/** The gaze as a direction in the scene: x to the right, y up, z down the plan. */
export function gazeDirection({ yaw, pitch }: Gaze): Vec3 {
  const flat = Math.cos(pitch);
  return [Math.sin(yaw) * flat, Math.sin(pitch), -Math.cos(yaw) * flat];
}

/** Turns the head to the right and up by the given angles, as far as a neck goes. */
export const turnGaze = (gaze: Gaze, right: number, up: number): Gaze => ({
  yaw: wrapAngle(gaze.yaw + right),
  pitch: Math.min(MAX_PITCH, Math.max(-MAX_PITCH, gaze.pitch + up)),
});

/** An angle brought into the range from −π to π; of a difference, the shorter way round. */
export function wrapAngle(angle: number): number {
  const turn = 2 * Math.PI;
  return angle - turn * Math.round(angle / turn);
}

/**
 * Gaze after dragging the picture by some pixels: what was under the pointer follows it, as in
 * street panoramas.
 */
export function dragGaze(
  gaze: Gaze,
  dx: number,
  dy: number,
  view: { fov: number; height: number },
): Gaze {
  const perPixel = (view.fov * Math.PI) / 180 / view.height;
  return turnGaze(gaze, -dx * perPixel, dy * perPixel);
}

/** Vertical field of view for a stage: a narrow phone gets a taller one to still see sideways. */
export const naturalFov = (aspect: number): number => (aspect < 1 ? 80 : 65);

export const zoomFov = (fov: number, factor: number): number =>
  Math.min(MAX_FOV, Math.max(MIN_FOV, fov / factor));
