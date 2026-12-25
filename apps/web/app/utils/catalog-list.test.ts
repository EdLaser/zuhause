import type { CatalogItem } from "@zuhause/core";
import { describe, expect, test } from "bun:test";
import { searchCatalog, sortCatalog } from "./catalog-list.ts";

const piece = (
  name: string,
  [width, depth, height]: [number, number, number],
  category: CatalogItem["category"],
  shop?: string,
): CatalogItem => ({
  id: name,
  name,
  dimensions: { width, depth, height },
  category,
  source: shop ? { type: "shop", shop, url: `https://${shop}/p/${name}` } : { type: "manual" },
  createdAt: "2026-12-25T12:00:00.000Z",
});
const items = [
  piece("KALLAX Regal", [1470, 390, 1470], "storage", "ikea.com"),
  piece("Äußerst schmaler Hocker", [305, 300, 450], "seating"),
  piece("BILLY Bücherregal", [800, 280, 2020], "storage", "ikea.com"),
];
const names = (found: CatalogItem[]) => found.map((i) => i.name.split(" ")[0]);

describe("search", () => {
  test("finds every word in any order, across name, shop and category", () => {
    expect(names(searchCatalog(items, "regal ikea"))).toEqual(["KALLAX", "BILLY"]);
    expect(names(searchCatalog(items, "ikea billy"))).toEqual(["BILLY"]);
    expect(names(searchCatalog(items, "stauraum"))).toEqual(["KALLAX", "BILLY"]);
    expect(names(searchCatalog(items, "ÄUSSERST"))).toEqual([]);
    expect(names(searchCatalog(items, "äußerst"))).toEqual(["Äußerst"]);
    expect(names(searchCatalog(items, "eigene maße"))).toEqual(["Äußerst"]);
  });

  test("finds dimensions, alone or together", () => {
    expect(names(searchCatalog(items, "202"))).toEqual(["BILLY"]);
    expect(names(searchCatalog(items, "80 x 28"))).toEqual(["BILLY"]);
    expect(names(searchCatalog(items, "30,5"))).toEqual(["Äußerst"]);
  });

  test("without words everything stays", () => {
    expect(searchCatalog(items, "  ")).toHaveLength(3);
  });
});

test("sorts by width and name, and leaves the newest first otherwise", () => {
  expect(names(sortCatalog(items, "narrow"))).toEqual(["Äußerst", "BILLY", "KALLAX"]);
  expect(names(sortCatalog(items, "wide"))).toEqual(["KALLAX", "BILLY", "Äußerst"]);
  expect(names(sortCatalog(items, "name"))).toEqual(["Äußerst", "BILLY", "KALLAX"]);
  expect(sortCatalog(items, "newest")).toEqual(items);
});
