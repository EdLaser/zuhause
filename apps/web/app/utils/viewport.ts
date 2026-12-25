import type { Point } from "@zuhause/core";

/** Maps plan coordinates (mm) to screen pixels: screen = world * scale + offset. */
export interface Viewport {
  offset: Point;
  /** Pixels per millimetre. */
  scale: number;
}

export const MIN_SCALE = 0.01;
export const MAX_SCALE = 2;

export function toScreen(v: Viewport, p: Point): Point {
  return { x: p.x * v.scale + v.offset.x, y: p.y * v.scale + v.offset.y };
}

export function toWorld(v: Viewport, p: Point): Point {
  return { x: (p.x - v.offset.x) / v.scale, y: (p.y - v.offset.y) / v.scale };
}

/** Zooms by `factor` while keeping the world point under `anchor` (screen) fixed. */
export function zoomAt(v: Viewport, anchor: Point, factor: number): Viewport {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
  const world = toWorld(v, anchor);
  return { scale, offset: { x: anchor.x - world.x * scale, y: anchor.y - world.y * scale } };
}

const middle = ([a, b]: [Point, Point]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
// Fingers almost on top of each other tell no distance.
const spread = ([a, b]: [Point, Point]) => Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));

/**
 * Follows two fingers from one pair of screen points to the next: the plan stays under them while
 * they move together, apart or towards each other.
 */
export function pinch(v: Viewport, before: [Point, Point], now: [Point, Point]): Viewport {
  const [from, to] = [middle(before), middle(now)];
  const moved = {
    ...v,
    offset: { x: v.offset.x + to.x - from.x, y: v.offset.y + to.y - from.y },
  };
  return zoomAt(moved, to, spread(now) / spread(before));
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Viewport that fits the world box into a screen of `size`, keeping `padding` pixels clear on
 * each side (a number for all four sides, or per-side insets, e.g. to keep overlays clear).
 */
export function fitBounds(
  bounds: { min: Point; max: Point },
  size: { width: number; height: number },
  padding: number | Insets = 40,
): Viewport {
  const pad =
    typeof padding === "number"
      ? { top: padding, right: padding, bottom: padding, left: padding }
      : padding;
  const availW = size.width - pad.left - pad.right;
  const availH = size.height - pad.top - pad.bottom;
  const w = Math.max(bounds.max.x - bounds.min.x, 1000);
  const h = Math.max(bounds.max.y - bounds.min.y, 1000);
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.min(availW / w, availH / h)));
  const cx = (bounds.min.x + bounds.max.x) / 2;
  const cy = (bounds.min.y + bounds.max.y) / 2;
  return {
    scale,
    offset: { x: pad.left + availW / 2 - cx * scale, y: pad.top + availH / 2 - cy * scale },
  };
}

/** Grid step (mm) that keeps grid lines at least `minPixels` apart. */
export function gridStep(scale: number, minPixels = 12): number {
  for (const step of [100, 500, 1000, 5000, 10_000]) if (step * scale >= minPixels) return step;
  return 10_000;
}
