import type { Point, Underlay } from "./schema.ts";

/**
 * Floor plan recognition on a scanned image. Everything works in image pixels on binary
 * rasters, without a DOM, so it runs in the browser today and on a server later.
 */

/** A binary image: 1 marks ink (a wall, line or letter), 0 paper. Row-major, a byte per pixel. */
export interface Raster {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Luminance (0 dark – 255 light) of RGBA pixels, e.g. a canvas's image data. */
export function luminance(rgba: Uint8Array | Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < out.length; i++) {
    const y = 0.2126 * rgba[i * 4]! + 0.7152 * rgba[i * 4 + 1]! + 0.0722 * rgba[i * 4 + 2]!;
    // Transparent pixels (PNG exports) count as paper.
    const alpha = rgba[i * 4 + 3]! / 255;
    out[i] = Math.round(255 - alpha * (255 - y));
  }
  return out;
}

/**
 * Separates ink from paper by comparing each pixel with the mean brightness around it
 * (Bradley–Roth), so a phone photo with a shadow across it still reads cleanly. The window is
 * an eighth of the image, far wider than any wall, so filled walls stay solid.
 */
export function inkMask(gray: Uint8Array, width: number, height: number): Raster {
  const stride = width + 1;
  const sums = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x]!;
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1]! + row;
    }
  }
  const r = Math.max(7, Math.round(Math.max(width, height) / 16));
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height, y + r + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width, x + r + 1);
      const sum = sums[y1 * stride + x1]! - sums[y0 * stride + x1]! - sums[y1 * stride + x0]!;
      const mean = (sum + sums[y0 * stride + x0]!) / ((x1 - x0) * (y1 - y0));
      // Ink is clearly darker than its surroundings, and never near-white paper.
      const g = gray[y * width + x]!;
      data[y * width + x] = g < mean * 0.85 && g < 215 ? 1 : 0;
    }
  }
  return { width, height, data };
}

/** One pass of a square min (erode) or max (dilate) filter along rows or columns. */
function pass(src: Raster, radius: number, vertical: boolean, keep: "all" | "any"): Raster {
  const { width, height } = src;
  const out = new Uint8Array(width * height);
  const lines = vertical ? width : height;
  const length = vertical ? height : width;
  const at = (line: number, i: number) => (vertical ? i * width + line : line * width + i);
  const size = 2 * radius + 1;
  for (let line = 0; line < lines; line++) {
    // Ones in the window [i - radius, i + radius]; outside the image counts as paper.
    let ones = 0;
    for (let i = 0; i < Math.min(radius, length); i++) ones += src.data[at(line, i)]!;
    for (let i = 0; i < length; i++) {
      const enter = i + radius;
      const leave = i - radius - 1;
      if (enter < length) ones += src.data[at(line, enter)]!;
      if (leave >= 0) ones -= src.data[at(line, leave)]!;
      out[at(line, i)] = (keep === "all" ? ones === size : ones > 0) ? 1 : 0;
    }
  }
  return { width, height, data: out };
}

export const erode = (r: Raster, radius: number) =>
  radius < 1 ? r : pass(pass(r, radius, false, "all"), radius, true, "all");
export const dilate = (r: Raster, radius: number) =>
  radius < 1 ? r : pass(pass(r, radius, false, "any"), radius, true, "any");

/**
 * Keeps only strokes at least `2 * radius + 1` pixels thick: the walls. Text, dimension lines,
 * door arcs and furniture symbols are thinner and drop out.
 */
export const wallMask = (ink: Raster, radius: number): Raster => dilate(erode(ink, radius), radius);

/**
 * Bridges door openings: a gap of up to `span` pixels inside a straight wall, where the wall runs
 * on for at least `minRun` pixels on both sides. Across a hallway the "runs" are only as long as
 * the side walls are thick, so the hallway stays open.
 */
export function closeDoorways(walls: Raster, span: number, minRun: number): Raster {
  const { width, height } = walls;
  const out = walls.data.slice();
  const bridge = (lines: number, length: number, at: (line: number, i: number) => number) => {
    for (let line = 0; line < lines; line++) {
      let runStart = -1;
      let prevStart = -1;
      let prevEnd = -1;
      for (let i = 0; i <= length; i++) {
        const ink = i < length && walls.data[at(line, i)] === 1;
        if (ink && runStart < 0) runStart = i;
        if (ink || runStart < 0) continue;
        // A run [runStart, i) just ended; bridge to the previous one if both are long walls.
        const gap = runStart - prevEnd;
        if (prevEnd >= 0 && gap <= span && prevEnd - prevStart >= minRun && i - runStart >= minRun)
          for (let j = prevEnd; j < runStart; j++) out[at(line, j)] = 1;
        prevStart = runStart;
        prevEnd = i;
        runStart = -1;
      }
    }
  };
  bridge(height, width, (line, i) => line * width + i);
  bridge(width, height, (line, i) => i * width + line);
  return { width, height, data: out };
}

/** The 4-connected paper region around `seed`, or why there is none. */
function fill(
  mask: Raster,
  seed: Point,
): { region: Uint8Array; area: number; open: boolean } | undefined {
  const { width, height, data } = mask;
  const sx = Math.floor(seed.x);
  const sy = Math.floor(seed.y);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height || data[sy * width + sx]) return undefined;
  const region = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  let top = 0;
  let area = 0;
  let open = false;
  stack[top++] = sy * width + sx;
  region[sy * width + sx] = 1;
  while (top > 0) {
    const i = stack[--top]!;
    area++;
    const x = i % width;
    const y = (i - x) / width;
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) open = true;
    const next = [
      x > 0 && i - 1,
      x < width - 1 && i + 1,
      y > 0 && i - width,
      y < height - 1 && i + width,
    ];
    for (const n of next)
      if (n !== false && !data[n] && !region[n]) {
        region[n] = 1;
        stack[top++] = n;
      }
  }
  return { region, area, open };
}

/**
 * Outer boundary of a 4-connected region, following pixel edges clockwise (y down) with the
 * region on the right. Holes (a table symbol, a label) are ignored. Returns corner vertices.
 */
export function traceOutline(region: Uint8Array, width: number, height: number): Point[] {
  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && region[y * width + x] === 1;
  const first = region.indexOf(1);
  if (first < 0) return [];
  const start = { x: first % width, y: Math.floor(first / width) };
  // Direction as (dx, dy); right of (dx, dy) is (-dy, dx) in y-down coordinates.
  let dx = 1;
  let dy = 0;
  let x = start.x;
  let y = start.y;
  const corners: Point[] = [];
  do {
    x += dx;
    y += dy;
    // The two pixels ahead of vertex (x, y), to the left and right of the direction.
    let rightPixel: Point;
    let leftPixel: Point;
    if (dx === 1) {
      rightPixel = { x, y };
      leftPixel = { x, y: y - 1 };
    } else if (dy === 1) {
      rightPixel = { x: x - 1, y };
      leftPixel = { x, y };
    } else if (dx === -1) {
      rightPixel = { x: x - 1, y: y - 1 };
      leftPixel = { x: x - 1, y };
    } else {
      rightPixel = { x, y: y - 1 };
      leftPixel = { x: x - 1, y: y - 1 };
    }
    let ndx = dx;
    let ndy = dy;
    if (!inside(rightPixel.x, rightPixel.y)) {
      ndx = -dy;
      ndy = dx;
    } else if (inside(leftPixel.x, leftPixel.y)) {
      ndx = dy;
      ndy = -dx;
    }
    if (ndx !== dx || ndy !== dy) corners.push({ x, y });
    dx = ndx;
    dy = ndy;
  } while (x !== start.x || y !== start.y || dx !== 1 || dy !== 0);
  return corners;
}

const distanceToLine = (p: Point, a: Point, b: Point) => {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len;
};

/** Douglas–Peucker on an open polyline. */
function simplifyLine(points: Point[], tolerance: number): Point[] {
  if (points.length <= 2) return points;
  const a = points[0]!;
  const b = points.at(-1)!;
  let worst = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = distanceToLine(points[i]!, a, b);
    if (d > worst) [worst, index] = [d, i];
  }
  if (worst <= tolerance) return [a, b];
  return [
    ...simplifyLine(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplifyLine(points.slice(index), tolerance),
  ];
}

/**
 * Straightens a traced outline: drops pixel steps smaller than `tolerance`, then squares edges
 * within 3° of horizontal or vertical, since most walls are.
 */
export function simplifyOutline(outline: Point[], tolerance: number): Point[] {
  if (outline.length < 4) return outline;
  // Split the ring at the vertex farthest from the first, then simplify both halves.
  const first = outline[0]!;
  let far = 0;
  for (let i = 1; i < outline.length; i++)
    if (
      Math.hypot(outline[i]!.x - first.x, outline[i]!.y - first.y) >
      Math.hypot(outline[far]!.x - first.x, outline[far]!.y - first.y)
    )
      far = i;
  const pts = [
    ...simplifyLine(outline.slice(0, far + 1), tolerance).slice(0, -1),
    ...simplifyLine([...outline.slice(far), first], tolerance).slice(0, -1),
  ].map((p) => ({ x: p.x, y: p.y }));

  const square = Math.tan((3 * Math.PI) / 180);
  for (const horizontal of [true, false])
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      const along = Math.abs(horizontal ? b.x - a.x : b.y - a.y);
      const across = Math.abs(horizontal ? b.y - a.y : b.x - a.x);
      if (along === 0 || across / along > square) continue;
      if (horizontal) a.y = b.y = (a.y + b.y) / 2;
      else a.x = b.x = (a.x + b.x) / 2;
    }
  // Squaring can make neighbours collinear; drop the middle vertex of any straight run.
  return pts.filter((p, i) => {
    const prev = pts[(i - 1 + pts.length) % pts.length]!;
    const next = pts[(i + 1) % pts.length]!;
    return distanceToLine(p, prev, next) > 0.5;
  });
}

/** A scan prepared for recognition, at the scale it was calibrated to. */
export interface ScanAnalysis {
  ink: Raster;
  walls: Raster;
  /** Millimetres per pixel of these rasters. */
  mmPerPx: number;
}

/** Thinnest wall kept, and the widest door opening bridged, in millimetres. */
const MIN_WALL_MM = 60;
const DOOR_SPAN_MM = 1150;
const DOOR_JAMB_MM = 300;

/** Finds ink and walls in a grey image whose scale (mm per pixel) is known. */
export function analyseScan(
  gray: Uint8Array,
  width: number,
  height: number,
  mmPerPx: number,
): ScanAnalysis {
  const ink = inkMask(gray, width, height);
  const radius = Math.max(1, Math.floor((MIN_WALL_MM / mmPerPx - 1) / 2));
  return { ink, walls: wallMask(ink, radius), mmPerPx };
}

export type Recognition =
  | { ok: true; outline: Point[]; from: "walls" | "lines" }
  /** on-wall: the click hit a wall; open: no closed room around it; too-small: under 1 m². */
  | { ok: false; reason: "on-wall" | "open" | "too-small" };

const MIN_ROOM_MM2 = 1_000_000;

/**
 * Recognises the room around `seed` (image pixels): the floor enclosed by walls, with door
 * openings bridged. Plans that draw walls as thin outlines fall back to all drawn lines.
 * The outline is in image pixels, along the walls' inner faces.
 */
export function recogniseRoom(scan: ScanAnalysis, seed: Point): Recognition {
  const px = (mm: number) => Math.max(1, Math.round(mm / scan.mmPerPx));
  const span = px(DOOR_SPAN_MM);
  const jamb = px(DOOR_JAMB_MM);
  const minArea = MIN_ROOM_MM2 / scan.mmPerPx ** 2;
  let reason: "on-wall" | "open" | "too-small" = "on-wall";

  const attempts: Array<[Raster, "walls" | "lines"]> = [
    [closeDoorways(scan.walls, span, jamb), "walls"],
    [closeDoorways(dilate(scan.ink, 1), span, jamb), "lines"],
  ];
  for (const [mask, from] of attempts) {
    const found = fill(mask, seed);
    if (!found) continue;
    if (found.open) {
      reason = "open";
      continue;
    }
    if (found.area < minArea) {
      if (reason !== "open") reason = "too-small";
      continue;
    }
    const traced = traceOutline(found.region, mask.width, mask.height);
    return { ok: true, outline: simplifyOutline(traced, 1.5), from };
  }
  return { ok: false, reason };
}

/** Plan position (mm) of an image pixel. */
export const underlayToPlan = (u: Underlay, p: Point): Point => ({
  x: u.origin.x + p.x * u.mmPerPx,
  y: u.origin.y + p.y * u.mmPerPx,
});

/** Image pixel under a plan position (mm). */
export const planToUnderlay = (u: Underlay, p: Point): Point => ({
  x: (p.x - u.origin.x) / u.mmPerPx,
  y: (p.y - u.origin.y) / u.mmPerPx,
});

/**
 * Sets the scale from one measured length: the pixels between `a` and `b` (image pixels) are
 * `lengthMm` long. Point `a` keeps its plan position (to the millimetre), so rooms drawn
 * there stay aligned.
 */
export function calibrateUnderlay(u: Underlay, a: Point, b: Point, lengthMm: number): Underlay {
  const pixels = Math.hypot(b.x - a.x, b.y - a.y);
  if (pixels === 0 || !(lengthMm > 0)) return u;
  const mmPerPx = lengthMm / pixels;
  const anchor = underlayToPlan(u, a);
  return {
    ...u,
    mmPerPx,
    calibrated: true,
    // Plan positions are whole millimetres; the scale itself stays exact.
    origin: { x: Math.round(anchor.x - a.x * mmPerPx), y: Math.round(anchor.y - a.y * mmPerPx) },
  };
}

/** Plan bounds (mm) covered by the image. */
export const underlayBounds = (u: Underlay) => ({
  min: u.origin,
  max: { x: u.origin.x + u.width * u.mmPerPx, y: u.origin.y + u.height * u.mmPerPx },
});
