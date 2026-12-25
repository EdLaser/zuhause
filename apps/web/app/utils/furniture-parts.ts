import { guessCategory, type FurnitureItem } from "@zuhause/core";

/** A box of a piece in millimetres: x across, y up from the floor, z from back (−) to front (+). */
export interface Part {
  role: "main" | "accent";
  min: [x: number, y: number, z: number];
  size: [width: number, height: number, depth: number];
}

/**
 * A piece as a few boxes that read as a sofa, table, bed or shelf. The kind is guessed from the
 * name; whatever it is, the parts fill the measured width, depth and height exactly and never
 * reach beyond them. The back is the top edge of the unrotated footprint on the plan.
 */
export function furnitureParts(item: Pick<FurnitureItem, "name" | "dimensions">): Part[] {
  const { width: w, depth: d, height: h } = item.dimensions;
  const name = item.name.toLowerCase();
  const parts: Part[] = [];
  /** Adds a box given from the left, floor and back edges. */
  const box = (
    role: Part["role"],
    left: number,
    bottom: number,
    back: number,
    width: number,
    height: number,
    depth: number,
  ) =>
    parts.push({
      role,
      min: [left - w / 2, bottom, back - d / 2],
      size: [width, height, depth],
    });
  const legs = (height: number, thick: number) => {
    for (const x of [0, w - thick])
      for (const z of [0, d - thick]) box("accent", x, 0, z, thick, height, thick);
  };
  const slim = Math.min(w, d);

  switch (guessCategory(item.name)) {
    case "tables": {
      const top = Math.min(40, h / 4);
      legs(h - top, Math.min(60, slim / 6));
      box("main", 0, h - top, 0, w, top, d);
      return parts;
    }
    case "seating": {
      const backless = /hocker|stool|pouf|ottoman|bench|(^|[^a-z])bank|sitzbank/.test(name);
      if (backless) {
        const seat = Math.min(80, h / 3);
        legs(h - seat, Math.min(50, slim / 6));
        box("main", 0, h - seat, 0, w, seat, d);
        return parts;
      }
      if (/stuhl|chair/.test(name) && !/armchair/.test(name)) {
        const seatTop = h * 0.52;
        const seat = Math.min(60, h / 8);
        const back = Math.min(50, d / 6);
        legs(seatTop - seat, Math.min(40, slim / 8));
        box("main", 0, seatTop - seat, 0, w, seat, d);
        box("main", 0, seatTop, 0, w, h - seatTop, back);
        return parts;
      }
      // Sofas and armchairs: feet, base, back, arms, and one cushion per seat.
      const foot = h * 0.1;
      const seatTop = h * 0.52;
      const base = h * 0.32;
      const back = d * 0.24;
      const arm = Math.min(w * 0.14, 200);
      legs(foot, Math.min(60, slim / 8));
      box("main", 0, foot, 0, w, base - foot, d);
      box("main", 0, base, 0, w, h - base, back);
      for (const x of [0, w - arm]) box("main", x, base, back, arm, h * 0.68 - base, d - back);
      const inner = w - 2 * arm;
      const seats = Math.max(1, Math.round(inner / 750));
      for (let i = 0; i < seats; i++)
        box("main", arm + (inner / seats) * i, base, back, inner / seats, seatTop - base, d - back);
      return parts;
    }
    case "beds": {
      const head = Math.min(60, d / 10);
      const frame = h * 0.5;
      const inset = Math.min(40, w / 12);
      const mattress = h * 0.88;
      box("main", 0, 0, 0, w, h, head);
      box("main", 0, 0, head, w, frame, d - head);
      box("accent", inset, frame, head, w - 2 * inset, mattress - frame, d - head - inset);
      const pillows = w > 1300 ? 2 : 1;
      const each = (w - 2 * inset) / pillows;
      const gap = each * 0.08;
      for (let i = 0; i < pillows; i++)
        box(
          "accent",
          inset + each * i + gap,
          mattress,
          head + gap,
          each - 2 * gap,
          h - mattress,
          Math.min(450, d / 4),
        );
      return parts;
    }
    case "storage": {
      const board = Math.min(25, w / 10, h / 10);
      if (/regal|shelf|shelving|bookcase/.test(name)) {
        box("main", 0, 0, 0, board, h, d);
        box("main", w - board, 0, 0, board, h, d);
        box("main", board, 0, 0, w - 2 * board, h, Math.min(10, d / 10));
        const rows = Math.max(1, Math.round(h / 380));
        for (let i = 0; i <= rows; i++)
          box("main", board, ((h - board) / rows) * i, 0, w - 2 * board, board, d);
        return parts;
      }
      // Closed storage: a carcass with fronts set off by a shadow gap.
      const front = Math.min(20, d / 10);
      const gap = Math.min(6, w / 100);
      box("main", 0, 0, 0, w, h, d - front);
      const drawers = /kommode|dresser/.test(name);
      const cols = drawers ? 1 : Math.max(1, Math.round(w / 550));
      const rows = drawers ? Math.max(2, Math.round(h / 230)) : 1;
      const cw = w / cols;
      const rh = h / rows;
      for (let c = 0; c < cols; c++)
        for (let r = 0; r < rows; r++)
          box(
            "main",
            cw * c + (c ? gap / 2 : 0),
            rh * r + (r ? gap / 2 : 0),
            d - front,
            cw - (c ? gap / 2 : 0) - (c < cols - 1 ? gap / 2 : 0),
            rh - (r ? gap / 2 : 0) - (r < rows - 1 ? gap / 2 : 0),
            front,
          );
      return parts;
    }
    default:
      box("main", 0, 0, 0, w, h, d);
      return parts;
  }
}
