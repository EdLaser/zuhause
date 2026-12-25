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

/** Whole looks for the 3D view; `STYLES` in look.ts says what each one is made of. */
export const StyleId = z.enum(["drawing", "nordic", "natural", "classic", "industrial"]);
export type StyleId = z.infer<typeof StyleId>;

/** `plane` is the room's flat colour from the 2D plan. */
export const FloorFinish = z.enum([
  "plane",
  "oak",
  "herringbone",
  "walnut",
  "tiles",
  "concrete",
  "carpet",
]);
export type FloorFinish = z.infer<typeof FloorFinish>;

export const WallFinish = z.enum(["white", "cream", "grey", "sage", "clay", "navy"]);
export type WallFinish = z.infer<typeof WallFinish>;

export const FurnitureFinish = z.enum([
  "white",
  "oak",
  "walnut",
  "black",
  "linen",
  "grey-fabric",
  "green-velvet",
  "cognac-leather",
]);
export type FurnitureFinish = z.infer<typeof FurnitureFinish>;

/** A colour people chose themselves, as `#rrggbb` in lower case. */
export const Color = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i)
  .toLowerCase();
export type Color = z.infer<typeof Color>;

export const Room = z.object({
  id: Id,
  name: z.string().min(1).max(100),
  /** Closed outline of the room's floor area, in drawing order. */
  outline: z.array(Point).min(3),
  /** Finishes chosen for this room; left out, the plan's style decides. */
  floor: FloorFinish.optional(),
  wall: WallFinish.optional(),
  /** Place in the sequence of room colours; left out, the room's place in the list decides. */
  plane: z.int().min(0).optional(),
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
  /** Main material chosen for this piece; left out, the plan's style decides. */
  finish: FurnitureFinish.optional(),
  /** Own colour of the main material; left out, the material keeps its natural one. */
  color: Color.optional(),
});
export type FurnitureItem = z.infer<typeof FurnitureItem>;

/** Image types a floor plan scan is stored as. */
export const UnderlayMime = z.enum(["image/png", "image/jpeg", "image/webp"]);
export type UnderlayMime = z.infer<typeof UnderlayMime>;

/**
 * A floor plan image (photo, scan or rendered PDF page) laid under the plan, to trace or
 * recognise rooms from. Its pixels map to the plan by `origin` and `mmPerPx`.
 */
export const Underlay = z.object({
  /** The stored image, served by the API under the project. */
  imageId: z.uuid(),
  /** Image size in pixels. */
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Plan position (mm) of the image's top-left corner. */
  origin: Point,
  /** Millimetres per image pixel. */
  mmPerPx: z.number().positive(),
  /** False until the person measured one known length; until then `mmPerPx` is a guess. */
  calibrated: z.boolean(),
});
export type Underlay = z.infer<typeof Underlay>;

/** A door, a window, or a doorway without a door. */
export const OpeningKind = z.enum(["door", "window", "passage"]);
export type OpeningKind = z.infer<typeof OpeningKind>;

/**
 * An opening in a wall. It belongs to one edge of one room's outline; where another room lies
 * behind the wall, it opens that room's wall as well.
 */
export const Opening = z.object({
  id: Id,
  kind: OpeningKind,
  room: Id,
  /** Index of the outline edge, which runs from that corner to the next. */
  edge: z.number().int().nonnegative(),
  /** Distance of the opening's middle from the edge's first corner. */
  at: Millimetres,
  width: Millimetres.positive(),
  height: Millimetres.positive(),
  /** Height of the lower edge above the floor; 0 for doors. */
  sill: Millimetres,
  /** Which end of the opening the door hangs on, along the edge. */
  hinge: z.enum(["start", "end"]).optional(),
  /** Whether the door swings into its room or out of it. */
  swing: z.enum(["in", "out"]).optional(),
});
export type Opening = z.infer<typeof Opening>;

export const Plan = z.object({
  rooms: z.array(Room),
  furniture: z.array(FurnitureItem),
  openings: z.array(Opening).optional(),
  underlay: Underlay.optional(),
  /** Look of the 3D view; `drawing` when left out. */
  style: StyleId.optional(),
  /** Floor to ceiling, for the walls in 3D; `DEFAULT_CEILING_HEIGHT` when left out. */
  ceilingHeight: Millimetres.min(1000).max(10_000).optional(),
});
export type Plan = z.infer<typeof Plan>;

/**
 * What a person may do with a project: its owner also decides who else has access, editors plan
 * together with the owner, and viewers (anyone with the link to view) only look.
 */
export const ProjectRole = z.enum(["owner", "editor", "viewer"]);
export type ProjectRole = z.infer<typeof ProjectRole>;

export const Project = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(200),
  plan: Plan,
  /** Goes up with every change, to notice when someone else changed the project meanwhile. */
  revision: z.number().int().positive(),
  /** The role of whoever asked for the project. */
  role: ProjectRole,
  /** Name of the owner, when that is someone else. */
  owner: z.string().optional(),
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
  /** The revision the change is based on. If the project has moved on, the change is refused. */
  revision: Project.shape.revision.optional(),
});
export type UpdateProject = z.infer<typeof UpdateProject>;

/** Shortest password an account can have. */
export const MIN_PASSWORD_LENGTH = 10;

/** The two kinds of links a project can be shared by. */
export const ShareRole = ProjectRole.exclude(["owner"]);
export type ShareRole = z.infer<typeof ShareRole>;

/** Who has access to a project besides its owner; only the owner sees this. */
export const Sharing = z.object({
  /** Secret part of each active link. */
  links: z.partialRecord(ShareRole, z.string()),
  members: z.array(z.object({ id: Id, name: z.string(), email: z.string() })),
});
export type Sharing = z.infer<typeof Sharing>;

export const UpdateShareLink = z.object({ role: ShareRole, active: z.boolean() });
export type UpdateShareLink = z.infer<typeof UpdateShareLink>;

/** Admins invite people; everything else is the same for everyone. */
export const AccountRole = z.enum(["admin", "user"]);
export type AccountRole = z.infer<typeof AccountRole>;

/** An open invitation to create an account, as admins see it. Works once. */
export const Invitation = z.object({
  id: Id,
  /** Secret part of the link. */
  token: z.string(),
  /** Whom it is for, so admins can tell their invitations apart. */
  note: z.string(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});
export type Invitation = z.infer<typeof Invitation>;

export const CreateInvitation = z.object({ note: z.string().trim().min(1).max(100) });
export type CreateInvitation = z.infer<typeof CreateInvitation>;

/** Someone with an account, as admins see them. */
export const Person = z.object({
  id: Id,
  name: z.string(),
  email: z.string(),
  role: AccountRole,
  createdAt: z.iso.datetime(),
});
export type Person = z.infer<typeof Person>;

export const emptyPlan = (): Plan => ({ rooms: [], furniture: [] });

/** Coarse kinds of furniture, for grouping the catalog. */
export const FurnitureCategory = z.enum([
  "seating",
  "beds",
  "tables",
  "storage",
  "kitchen-bath",
  "other",
]);
export type FurnitureCategory = z.infer<typeof FurnitureCategory>;

/** A web page address the API may fetch: http or https only. */
export const WebUrl = z.url({ protocol: /^https?$/ });

export const ImportRequest = z.object({ url: WebUrl });
export type ImportRequest = z.infer<typeof ImportRequest>;

/**
 * What an import found on a shop's product page. Every field may be missing: shops publish
 * different amounts of data, and the person fills in the rest before placing the piece.
 */
export const ImportedProduct = z.object({
  source: FurnitureSource.options[1],
  name: z.string().min(1).max(200).optional(),
  dimensions: Dimensions.partial(),
  image: WebUrl.optional(),
  /** Best guess from the shop's own category and the product name; the person can change it. */
  category: FurnitureCategory,
  /**
   * How the dimensions were found: published product data, labelled text on the page, or an
   * unlabelled "a × b × c" read as width × depth × height (worth checking).
   */
  dimensionsFrom: z.enum(["product-data", "labelled-text", "assumed-order"]).optional(),
});
export type ImportedProduct = z.infer<typeof ImportedProduct>;

/** A piece kept in the personal catalog, to place again in any project. */
export const CatalogItem = z.object({
  id: z.uuid(),
  name: FurnitureItem.shape.name,
  dimensions: Dimensions,
  source: FurnitureSource,
  category: FurnitureCategory.default("other"),
  image: WebUrl.optional(),
  /** Pieces placed from the catalog start in this colour. */
  color: Color.optional(),
  createdAt: z.iso.datetime(),
});
export type CatalogItem = z.infer<typeof CatalogItem>;

export const CreateCatalogItem = CatalogItem.omit({ id: true, createdAt: true });
/** Input shape: the category may be left out and defaults to "other". */
export type CreateCatalogItem = z.input<typeof CreateCatalogItem>;

/** A correction to a catalog entry: any of name, dimensions, category and colour. */
export const UpdateCatalogItem = z.object({
  name: CatalogItem.shape.name.optional(),
  dimensions: Dimensions.optional(),
  /** Without the catalog's default, or every other correction would reset it to "other". */
  category: FurnitureCategory.optional(),
  /** `null` takes the colour away again. */
  color: Color.nullable().optional(),
});
export type UpdateCatalogItem = z.infer<typeof UpdateCatalogItem>;

/** Most colours one palette can hold. */
export const MAX_PALETTE_COLORS = 24;

/** A person's own named set of colours, to pick from for any piece in any project. */
export const Palette = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(60),
  /** In the order they were added, each only once. */
  colors: z
    .array(Color)
    .min(1)
    .max(MAX_PALETTE_COLORS)
    .refine((colors) => new Set(colors).size === colors.length),
  createdAt: z.iso.datetime(),
});
export type Palette = z.infer<typeof Palette>;

export const CreatePalette = Palette.pick({ name: true, colors: true });
export type CreatePalette = z.infer<typeof CreatePalette>;

export const UpdatePalette = CreatePalette.partial();
export type UpdatePalette = z.infer<typeof UpdatePalette>;
