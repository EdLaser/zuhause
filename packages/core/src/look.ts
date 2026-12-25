import { guessCategory } from "./catalog.ts";
import type {
  Color,
  FloorFinish,
  FurnitureCategory,
  FurnitureFinish,
  FurnitureItem,
  Room,
  StyleId,
  WallFinish,
} from "./schema.ts";

/** The materials of a piece: `main` is what you see most of, `accent` its legs, frame or bedding. */
export interface FurnitureLook {
  main: FurnitureFinish;
  accent: FurnitureFinish;
  /** Own colour of `main`: the material keeps its texture and is dyed or painted. */
  color?: Color;
}

export interface Style {
  floor: FloorFinish;
  wall: WallFinish;
  /** Doors and the frames of doors and windows. */
  door: FurnitureFinish;
  furniture: Record<FurnitureCategory, FurnitureLook>;
}

const WHITE: FurnitureLook = { main: "white", accent: "white" };

/** What each style is made of. Rooms and pieces can override their own part of it. */
export const STYLES: Record<StyleId, Style> = {
  /** The 2D plan stood upright: room planes and white blocks. */
  drawing: {
    floor: "plane",
    wall: "white",
    door: "white",
    furniture: {
      seating: WHITE,
      beds: WHITE,
      tables: WHITE,
      storage: WHITE,
      "kitchen-bath": WHITE,
      other: WHITE,
    },
  },
  nordic: {
    floor: "oak",
    wall: "white",
    door: "white",
    furniture: {
      seating: { main: "grey-fabric", accent: "oak" },
      beds: { main: "oak", accent: "linen" },
      tables: { main: "oak", accent: "white" },
      storage: { main: "white", accent: "oak" },
      "kitchen-bath": { main: "white", accent: "oak" },
      other: { main: "oak", accent: "white" },
    },
  },
  natural: {
    floor: "carpet",
    wall: "sage",
    door: "oak",
    furniture: {
      seating: { main: "linen", accent: "oak" },
      beds: { main: "oak", accent: "linen" },
      tables: { main: "oak", accent: "oak" },
      storage: { main: "oak", accent: "linen" },
      "kitchen-bath": { main: "linen", accent: "oak" },
      other: { main: "linen", accent: "oak" },
    },
  },
  classic: {
    floor: "herringbone",
    wall: "cream",
    door: "white",
    furniture: {
      seating: { main: "green-velvet", accent: "walnut" },
      beds: { main: "walnut", accent: "linen" },
      tables: { main: "walnut", accent: "walnut" },
      storage: { main: "walnut", accent: "linen" },
      "kitchen-bath": { main: "white", accent: "walnut" },
      other: { main: "walnut", accent: "linen" },
    },
  },
  industrial: {
    floor: "concrete",
    wall: "grey",
    door: "black",
    furniture: {
      seating: { main: "cognac-leather", accent: "black" },
      beds: { main: "black", accent: "grey-fabric" },
      tables: { main: "walnut", accent: "black" },
      storage: { main: "black", accent: "walnut" },
      "kitchen-bath": { main: "black", accent: "walnut" },
      other: { main: "black", accent: "walnut" },
    },
  },
};

export const DEFAULT_STYLE: StyleId = "drawing";
export const DEFAULT_CEILING_HEIGHT = 2500;

export const roomLook = (style: StyleId, room: Pick<Room, "floor" | "wall">) => ({
  floor: room.floor ?? STYLES[style].floor,
  wall: room.wall ?? STYLES[style].wall,
});

export function furnitureLook(
  style: StyleId,
  item: Pick<FurnitureItem, "name" | "finish" | "color">,
): FurnitureLook {
  const look = STYLES[style].furniture[guessCategory(item.name)];
  return {
    main: item.finish ?? look.main,
    accent: look.accent,
    ...(item.color && { color: item.color }),
  };
}
