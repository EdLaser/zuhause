import type { Dimensions, FurnitureCategory, FurnitureSource, Plan } from "@zuhause/core";
import { jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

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
