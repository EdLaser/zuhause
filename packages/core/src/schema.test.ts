import { describe, expect, test } from "bun:test";
import { CreateCatalogItem, FurnitureItem, ImportRequest } from "./schema.ts";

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

describe("import and catalog schemas", () => {
  test("ImportRequest accepts only web addresses", () => {
    expect(ImportRequest.safeParse({ url: "https://moebel.example/sofa" }).success).toBe(true);
    expect(ImportRequest.safeParse({ url: "file:///etc/passwd" }).success).toBe(false);
    expect(ImportRequest.safeParse({ url: "ftp://moebel.example/x" }).success).toBe(false);
  });

  test("CreateCatalogItem needs complete dimensions", () => {
    const item = {
      name: "Sofa",
      dimensions: { width: 2280, depth: 950, height: 840 },
      source: { type: "manual" },
    };
    expect(CreateCatalogItem.safeParse(item).success).toBe(true);
    expect(
      CreateCatalogItem.safeParse({ ...item, dimensions: { width: 2280, depth: 950 } }).success,
    ).toBe(false);
  });
});
