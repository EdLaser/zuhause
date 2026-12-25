import { describe, expect, test } from "bun:test";
import { Color, CreatePalette } from "@zuhause/core";
import { parseHex, SUGGESTED_COLORS } from "./colors.ts";

describe("colours", () => {
  test("reads hex codes the way people write them", () => {
    expect(parseHex(" #A1B2C3 ")).toBe("#a1b2c3");
    expect(parseHex("a1b2c3")).toBe("#a1b2c3");
    expect(parseHex("#fA0")).toBe("#ffaa00");
    for (const bad of ["", "#", "#12", "#12345", "blau", "#a1b2c3d4"])
      expect(parseHex(bad)).toBeUndefined();
  });

  test("the suggestions are valid as they are", () => {
    for (const color of SUGGESTED_COLORS) expect(Color.parse(color)).toBe(color);
    const palette = { name: "Vorschläge", colors: [...SUGGESTED_COLORS] };
    expect(CreatePalette.safeParse(palette).success).toBe(true);
  });
});
