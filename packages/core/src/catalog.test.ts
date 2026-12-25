import { describe, expect, test } from "bun:test";
import { guessCategory } from "./catalog.ts";

describe("guessCategory", () => {
  test("recognises German and English names", () => {
    expect(guessCategory("Sofa Lund, 3-Sitzer")).toBe("seating");
    expect(guessCategory("Boxspringbett 180 x 200")).toBe("beds");
    expect(guessCategory("Esstisch Mara")).toBe("tables");
    expect(guessCategory("Kleiderschrank Pax")).toBe("storage");
    expect(guessCategory("Washing machine W6")).toBe("kitchen-bath");
  });

  test("resolves compound words by priority", () => {
    expect(guessCategory("Küchenschrank")).toBe("kitchen-bath");
    expect(guessCategory("Schlafsofa Nova")).toBe("beds");
    expect(guessCategory("Schreibtischstuhl Flex")).toBe("seating");
    expect(guessCategory("Couchtisch Lack")).toBe("tables");
  });

  test("trusts earlier texts first and falls back to other", () => {
    expect(guessCategory("Wohnzimmer > Regale", "Billy Bücherregal")).toBe("storage");
    expect(guessCategory(undefined, "Stehlampe Arc")).toBe("other");
  });
});
