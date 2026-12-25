import { describe, expect, test } from "bun:test";
import {
  addFurniture,
  addRoom,
  emptyPlan,
  placementIssues,
  type FurnitureItem,
} from "@zuhause/core";
import { ceilCm, describePlacement, statusLabel } from "./verdict.ts";

const piece = (id: string, name: string, x: number, width: number): FurnitureItem => ({
  id,
  name,
  dimensions: { width, depth: 900, height: 840 },
  position: { x, y: 1000 },
  rotation: 0,
  source: { type: "manual" },
});

const room = {
  id: "r",
  name: "Wohnzimmer",
  outline: [
    { x: 0, y: 0 },
    { x: 5200, y: 0 },
    { x: 5200, y: 4200 },
    { x: 0, y: 4200 },
  ],
};

describe("describePlacement", () => {
  test("fits names the room", () => {
    const sofa = piece("s", "Sofa", 2000, 2280);
    const plan = addFurniture(addRoom(emptyPlan(), room), sofa);
    const v = describePlacement(sofa, placementIssues(plan).get("s") ?? [], plan);
    expect(v).toEqual({ fits: true, headline: "Passt", findings: ["Steht frei in „Wohnzimmer“."] });
  });

  test("collision states the overlap and a way out", () => {
    const sofa = piece("s", "Sofa", 1740, 2280); // x 600..2880
    const chair = piece("c", "Sessel", 3010, 800); // x 2610..3410: 270 mm overlap
    const plan = addFurniture(addFurniture(addRoom(emptyPlan(), room), sofa), chair);
    const v = describePlacement(sofa, placementIssues(plan).get("s")!, plan);
    expect(v.fits).toBe(false);
    expect(v.findings).toEqual(["Überlappt 27 cm mit „Sessel“."]);
    expect(v.suggestion).toBe("Rück „Sofa“ 27 cm nach links.");
  });

  test("outside states how far it sticks out", () => {
    const shelf = piece("b", "Regal", 5000, 1000); // x 4500..5500, wall at 5200
    const plan = addFurniture(addRoom(emptyPlan(), room), shelf);
    const v = describePlacement(shelf, placementIssues(plan).get("b")!, plan);
    expect(v.findings).toEqual(["Ragt 30 cm über die Wand von „Wohnzimmer“ hinaus."]);
  });
});

test("ceilCm rounds partial centimetres up", () => {
  expect(ceilCm(180)).toBe(18);
  expect(ceilCm(181)).toBe(19);
  expect(ceilCm(2)).toBe(1);
});

test("statusLabel", () => {
  expect(statusLabel(undefined)).toBe("Passt");
  expect(statusLabel([{ kind: "outside", depth: 10 }])).toBe("Ragt raus");
});

test("a piece in a door's swing says how far, and where to move it", () => {
  const item = {
    id: "k",
    name: "Kommode",
    dimensions: { width: 1000, depth: 400, height: 800 },
    position: { x: 0, y: 0 },
    rotation: 0,
    source: { type: "manual" as const },
  };
  const issues = [{ kind: "door" as const, opening: "t", depth: 123, direction: { x: 1, y: 0 } }];
  const verdict = describePlacement(item, issues, { rooms: [], furniture: [item] });
  expect(verdict.findings).toEqual(["Steht 13 cm im Schwenkbereich einer Tür."]);
  expect(verdict.suggestion).toBe("Rück „Kommode“ 13 cm nach rechts.");
  expect(statusLabel(issues)).toBe("Vor der Tür");
});
