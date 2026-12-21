import type { CatalogItem, CreateCatalogItem, UpdateCatalogItem } from "@zuhause/core";
import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { catalogItems } from "../db/schema.ts";

export interface CatalogRepository {
  list(): Promise<CatalogItem[]>;
  create(input: CreateCatalogItem): Promise<CatalogItem>;
  update(id: string, input: UpdateCatalogItem): Promise<CatalogItem | undefined>;
  remove(id: string): Promise<boolean>;
}

type Row = typeof catalogItems.$inferSelect;

const toItem = (row: Row): CatalogItem => ({
  id: row.id,
  name: row.name,
  dimensions: row.dimensions,
  source: row.source,
  category: row.category,
  ...(row.image ? { image: row.image } : {}),
  createdAt: row.createdAt.toISOString(),
});

export function drizzleCatalogRepository(db: Db): CatalogRepository {
  return {
    async list() {
      const rows = await db.select().from(catalogItems).orderBy(desc(catalogItems.createdAt));
      return rows.map(toItem);
    },
    async create(input) {
      const [row] = await db
        .insert(catalogItems)
        .values({ ...input, image: input.image ?? null })
        .returning();
      return toItem(row!);
    },
    async update(id, input) {
      const [row] = await db
        .update(catalogItems)
        .set(input)
        .where(eq(catalogItems.id, id))
        .returning();
      return row && toItem(row);
    },
    async remove(id) {
      const rows = await db
        .delete(catalogItems)
        .where(eq(catalogItems.id, id))
        .returning({ id: catalogItems.id });
      return rows.length > 0;
    },
  };
}

/** In-memory implementation for tests and for running without a database. */
export function memoryCatalogRepository(): CatalogRepository {
  const store = new Map<string, CatalogItem>();
  return {
    async list() {
      return [...store.values()].toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async create(input) {
      const item: CatalogItem = {
        ...input,
        category: input.category ?? "other",
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      store.set(item.id, item);
      return item;
    },
    async update(id, input) {
      const existing = store.get(id);
      if (!existing) return undefined;
      const updated = { ...existing, ...input };
      store.set(id, updated);
      return updated;
    },
    async remove(id) {
      return store.delete(id);
    },
  };
}
