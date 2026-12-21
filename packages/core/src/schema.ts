import { z } from "zod";

/**
 * All lengths are integer millimetres, all angles are degrees.
 * The plan uses a 2D coordinate system seen from above: x to the right, y downwards.
 */
export const Millimetres = z.number().int().nonnegative();

export const Point = z.object({
  x: z.number(),
  y: z.number(),
});
export type Point = z.infer<typeof Point>;

export const Id = z.string().min(1);

export const Room = z.object({
  id: Id,
  name: z.string().min(1).max(100),
  /** Closed outline of the room's floor area, in drawing order. */
  outline: z.array(Point).min(3),
});
export type Room = z.infer<typeof Room>;

export const Dimensions = z.object({
  width: Millimetres.positive(),
  depth: Millimetres.positive(),
  height: Millimetres.positive(),
});
export type Dimensions = z.infer<typeof Dimensions>;

export const FurnitureSource = z.discriminatedUnion("type", [
  /** Entered by hand from measured dimensions. */
  z.object({ type: z.literal("manual") }),
  /** Imported from an online shop. */
  z.object({
    type: z.literal("shop"),
    shop: z.string().min(1),
    url: z.url(),
    productId: z.string().optional(),
  }),
]);
export type FurnitureSource = z.infer<typeof FurnitureSource>;

export const FurnitureItem = z.object({
  id: Id,
  name: z.string().min(1).max(200),
  dimensions: Dimensions,
  /** Centre of the footprint. */
  position: Point,
  /** Clockwise rotation around the centre. */
  rotation: z.number(),
  source: FurnitureSource,
});
export type FurnitureItem = z.infer<typeof FurnitureItem>;

export const Plan = z.object({
  rooms: z.array(Room),
  furniture: z.array(FurnitureItem),
});
export type Plan = z.infer<typeof Plan>;

export const Project = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(200),
  plan: Plan,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Project = z.infer<typeof Project>;

export const CreateProject = z.object({
  name: Project.shape.name,
  plan: Plan.optional(),
});
export type CreateProject = z.infer<typeof CreateProject>;

export const UpdateProject = z.object({
  name: Project.shape.name.optional(),
  plan: Plan.optional(),
});
export type UpdateProject = z.infer<typeof UpdateProject>;

export const emptyPlan = (): Plan => ({ rooms: [], furniture: [] });
