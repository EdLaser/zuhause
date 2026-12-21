import { describe, expect, test } from "bun:test";
import { FurnitureItem } from "./schema.ts";

describe("FurnitureItem", () => {
  const base = {
    id: "sofa",
    name: "Sofa",
    dimensions: { width: 2200, depth: 950, height: 850 },
    position: { x: 0, y: 0 },
    rotation: 0,
  };

  test("accepts manual and shop sources", () => {
    expect(FurnitureItem.safeParse({ ...base, source: { type: "manual" } }).success).toBe(true);
    expect(
      FurnitureItem.safeParse({
        ...base,
        source: { type: "shop", shop: "Example", url: "https://shop.example/sofa" },
      }).success,
    ).toBe(true);
  });

  test("rejects zero or fractional dimensions", () => {
    const bad = { ...base, source: { type: "manual" } };
    expect(
      FurnitureItem.safeParse({ ...bad, dimensions: { width: 0, depth: 1, height: 1 } }).success,
    ).toBe(false);
    expect(
      FurnitureItem.safeParse({ ...bad, dimensions: { width: 1.5, depth: 1, height: 1 } }).success,
    ).toBe(false);
  });
});
