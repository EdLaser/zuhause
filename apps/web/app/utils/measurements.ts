import type { Dimensions, FurnitureItem } from "@zuhause/core";

/** Text size of measurements on the plan, in pixels; widths are estimates for the body font. */
const CHAR_WIDTH = 8;
const LINE_HEIGHT = 17;
/** Space kept between a measurement and the edge of the piece it stands on. */
const PADDING = 4;

export interface Box {
  /** Centre. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export const boxesOverlap = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;

const cm = (mm: number) => String(mm / 10).replace(".", ",");

/** Width × depth × height in centimetres, as everywhere in the app. */
export const formatSize = (d: Dimensions) => `${cm(d.width)} × ${cm(d.depth)} × ${cm(d.height)} cm`;
const formatFootprint = (d: Dimensions) => `${cm(d.width)} × ${cm(d.depth)}`;

/** The ways to write down a piece's size, from the most to the least complete. */
export const sizeTexts = (d: Dimensions): string[][] => [
  [formatSize(d)],
  [formatFootprint(d), `${cm(d.height)} hoch`],
  [formatFootprint(d)],
];

export const textSize = (lines: readonly string[]) => ({
  w: Math.max(...lines.map((l) => l.length)) * CHAR_WIDTH,
  h: lines.length * LINE_HEIGHT,
});

/** The same line direction in degrees, turned so that text along it is never upside down. */
export function uprightAngle(degrees: number): number {
  const half = ((degrees % 180) + 180) % 180;
  return half >= 90 ? half - 180 : half;
}

/** Width and height of the upright box around a `w` × `h` box turned by `degrees`. */
export function turnedSize({ w, h }: { w: number; h: number }, degrees: number) {
  const rad = (degrees * Math.PI) / 180;
  const [c, s] = [Math.abs(Math.cos(rad)), Math.abs(Math.sin(rad))];
  return { w: w * c + h * s, h: w * s + h * c };
}

export interface SizeOnPiece {
  lines: string[];
  /** Along the piece's width, so the first number is the side the text runs along. */
  angle: number;
  /** Size of the text before turning. */
  w: number;
  h: number;
  /** Where on the piece it can stand, in pixels from the middle of its top; best first. */
  spots: { x: number; y: number }[];
}

/** Every way a piece's size fits onto the piece itself at `scale` pixels per millimetre. */
export function sizesOnPiece(item: FurnitureItem, scale: number): SizeOnPiece[] {
  const { width, depth } = item.dimensions;
  const angle = uprightAngle(item.rotation);
  const rad = (angle * Math.PI) / 180;
  return sizeTexts(item.dimensions).flatMap((lines) => {
    const { w, h } = textSize(lines);
    const spare = { x: width * scale - w - 2 * PADDING, y: depth * scale - h - 2 * PADDING };
    if (spare.x < 0 || spare.y < 0) return [];
    const spots = [0, -0.5, 0.5].flatMap((fy) =>
      [0, -0.5, 0.5].map((fx) => {
        const [x, y] = [fx * spare.x, fy * spare.y];
        return {
          x: x * Math.cos(rad) - y * Math.sin(rad),
          y: x * Math.sin(rad) + y * Math.cos(rad),
        };
      }),
    );
    return { lines, angle, w, h, spots };
  });
}

/**
 * Gives each label the first of its spots that is inside `area` and clear of the labels before
 * it. Labels without such a spot are left out.
 */
export function placeLabels<T extends { w: number; h: number; spots: { x: number; y: number }[] }>(
  labels: readonly T[],
  area: { x: number; y: number; width: number; height: number },
): (T & { at: Box })[] {
  const placed: (T & { at: Box })[] = [];
  for (const label of labels) {
    const { w, h } = label;
    const at = label.spots
      .map((s) => ({ ...s, w, h }))
      .find(
        (b) =>
          b.x - w / 2 >= area.x &&
          b.x + w / 2 <= area.x + area.width &&
          b.y - h / 2 >= area.y &&
          b.y + h / 2 <= area.y + area.height &&
          placed.every((p) => !boxesOverlap(p.at, b)),
      );
    if (at) placed.push({ ...label, at });
  }
  return placed;
}

/** Says that some sizes are left out, or nothing. */
export const missingSizesNote = (count: number) =>
  count > 0
    ? `${count === 1 ? "1 Möbelmaß passt" : `${count} Möbelmaße passen`} nicht hin. Zoom heran.`
    : undefined;
