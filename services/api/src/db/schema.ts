import type {
  Dimensions,
  FurnitureCategory,
  FurnitureSource,
  Plan,
  UnderlayMime,
} from "@zuhause/core";
import { integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * A project is one home being planned. The editable floor plan is stored as a
 * validated JSON document, so the editor can evolve without a migration per field.
 */
export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  plan: jsonb("plan").$type<Plan>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The personal catalog: pieces kept to place again in any project, entered by hand or
 * imported from a shop. Dimensions and source are validated documents, like the plan.
 */
export const catalogItems = pgTable("catalog_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  dimensions: jsonb("dimensions").$type<Dimensions>().notNull(),
  source: jsonb("source").$type<FurnitureSource>().notNull(),
  category: text("category").$type<FurnitureCategory>().notNull().default("other"),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Floor plan images (photos, scans, rendered PDF pages) laid under a project's plan. The bytes
 * live in object storage under `projects/<project>/images/<id>`; this is the record of them.
 * Images are never changed, only added, and go when their project is deleted.
 */
export const planImages = pgTable("plan_images", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  mime: text("mime").$type<UnderlayMime>().notNull(),
  /** Bytes, for quotas and housekeeping. */
  size: integer("size").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
