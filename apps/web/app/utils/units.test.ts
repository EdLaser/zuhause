import { describe, expect, test } from "bun:test";
import { formatCm, parseCm } from "./units.ts";

describe("centimetres", () => {
  test("are read with comma or point, whatever the browser's language", () => {
    expect(parseCm("80,5")).toBe(80.5);
    expect(parseCm("80.5")).toBe(80.5);
    expect(parseCm(" 48,3 cm ")).toBe(48.3);
    expect(parseCm("120")).toBe(120);
  });

  test("keep the millimetre and nothing finer", () => {
    expect(parseCm("59,7")).toBe(59.7);
    expect(parseCm("59,75")).toBe(59.8);
  });

  test("are null when it is no number", () => {
    for (const text of ["", "abc", "80,", "1.234,5", "-5", "80x30"])
      expect(parseCm(text)).toBeNull();
  });

  test("are written with a comma", () => {
    expect(formatCm(112.5)).toBe("112,5");
    expect(formatCm(80)).toBe("80");
    expect(formatCm(null)).toBe("");
  });
});
