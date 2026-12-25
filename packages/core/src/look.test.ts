import { describe, expect, test } from "bun:test";
import { furnitureLook, roomLook } from "./look.ts";
import { Plan } from "./schema.ts";

describe("looks", () => {
  test("the style decides until a room or piece has its own finish", () => {
    expect(roomLook("nordic", {})).toEqual({ floor: "oak", wall: "white" });
    expect(roomLook("nordic", { wall: "navy" })).toEqual({ floor: "oak", wall: "navy" });
    expect(furnitureLook("classic", { name: "Sofa" }).main).toBe("green-velvet");
    expect(furnitureLook("classic", { name: "Sofa", finish: "linen" })).toEqual({
      main: "linen",
      accent: "walnut",
    });
  });

  test("plans saved before there were looks stay valid", () => {
    expect(Plan.parse({ rooms: [], furniture: [] })).toEqual({ rooms: [], furniture: [] });
  });

  test("a plan keeps its style, ceiling height and finishes", () => {
    const plan = {
      style: "industrial",
      ceilingHeight: 2700,
      rooms: [
        {
          id: "r",
          name: "Bad",
          outline: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
          ],
          floor: "tiles",
        },
      ],
      furniture: [],
    };
    expect(Plan.parse(plan)).toEqual(plan as Plan);
    expect(Plan.safeParse({ ...plan, style: "barock" }).success).toBe(false);
    expect(Plan.safeParse({ ...plan, ceilingHeight: 0 }).success).toBe(false);
  });
});
