import { describe, expect, test } from "bun:test";
import { furnitureParts } from "./furniture-parts.ts";
import { LIBRARY } from "./library.ts";

const extent = (piece: Parameters<typeof furnitureParts>[0]) => {
  const parts = furnitureParts(piece);
  return [0, 1, 2].map((axis) => [
    Math.min(...parts.map((p) => p.min[axis]!)),
    Math.max(...parts.map((p) => p.min[axis]! + p.size[axis]!)),
  ]);
};

describe("furnitureParts", () => {
  const tiny = ["Sofa", "Stuhl", "Hocker", "Tisch", "Bett", "Regal", "Kommode", "Vase"].map(
    (name) => ({ name, dimensions: { width: 10, depth: 10, height: 10 } }),
  );

  test.each([...LIBRARY, ...tiny])("$name fills its measured size exactly", (piece) => {
    const { width, depth, height } = piece.dimensions;
    const [x, y, z] = extent(piece);
    expect(x![0]).toBeCloseTo(-width / 2);
    expect(x![1]).toBeCloseTo(width / 2);
    expect(y![0]).toBeCloseTo(0);
    expect(y![1]).toBeCloseTo(height);
    expect(z![0]).toBeCloseTo(-depth / 2);
    expect(z![1]).toBeCloseTo(depth / 2);
    for (const part of furnitureParts(piece))
      for (const s of part.size) expect(s).toBeGreaterThan(0);
  });

  test("an unknown piece is a plain block", () => {
    const parts = furnitureParts({
      name: "Aquarium",
      dimensions: { width: 1000, depth: 400, height: 600 },
    });
    expect(parts).toHaveLength(1);
  });
});
