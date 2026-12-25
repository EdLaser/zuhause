import type { CatalogItem, CreateCatalogItem, UpdateCatalogItem } from "@zuhause/core";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { catalogItems } from "../db/schema.ts";

/** Each person has a catalog of their own; nobody else's pieces are ever found. */
export interface CatalogRepository {
  list(userId: string): Promise<CatalogItem[]>;
  create(input: CreateCatalogItem, userId: string): Promise<CatalogItem>;
  update(id: string, input: UpdateCatalogItem, userId: string): Promise<CatalogItem | undefined>;
  remove(id: string, userId: string): Promise<boolean>;
}

type Row = typeof catalogItems.$inferSelect;

const toItem = (row: Row): CatalogItem => ({
  id: row.id,
  name: row.name,
  dimensions: row.dimensions,
  source: row.source,
  category: row.category,
  ...(row.image ? { image: row.image } : {}),
  ...(row.color ? { color: row.color } : {}),
  createdAt: row.createdAt.toISOString(),
});

export function drizzleCatalogRepository(db: Db): CatalogRepository {
  return {
    async list(userId) {
      const rows = await db
        .select()
        .from(catalogItems)
        .where(eq(catalogItems.ownerId, userId))
        .orderBy(desc(catalogItems.createdAt));
      return rows.map(toItem);
    },
    async create(input, userId) {
      const [row] = await db
        .insert(catalogItems)
        .values({
          ...input,
          image: input.image ?? null,
          color: input.color ?? null,
          ownerId: userId,
        })
        .returning();
      return toItem(row!);
    },
    async update(id, input, userId) {
      const [row] = await db
        .update(catalogItems)
        .set(input)
        .where(and(eq(catalogItems.id, id), eq(catalogItems.ownerId, userId)))
        .returning();
      return row && toItem(row);
    },
    async remove(id, userId) {
      const rows = await db
        .delete(catalogItems)
        .where(and(eq(catalogItems.id, id), eq(catalogItems.ownerId, userId)))
        .returning({ id: catalogItems.id });
      return rows.length > 0;
    },
  };
}

/** In-memory implementation for tests and for running without a database. */
export function memoryCatalogRepository(): CatalogRepository {
  const store = new Map<string, { item: CatalogItem; ownerId: string }>();
  const own = (id: string, userId: string) => {
    const entry = store.get(id);
    return entry?.ownerId === userId ? entry : undefined;
  };
  return {
    async list(userId) {
      return [...store.values()]
        .flatMap((e) => (e.ownerId === userId ? e.item : []))
        .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async create(input, userId) {
      const item: CatalogItem = {
        ...input,
        category: input.category ?? "other",
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      store.set(item.id, { item, ownerId: userId });
      return item;
    },
    async update(id, { color, ...input }, userId) {
      const entry = own(id, userId);
      if (!entry) return undefined;
      const { color: before, ...item } = entry.item;
      const after = color === undefined ? before : color;
      entry.item = { ...item, ...input, ...(after && { color: after }) };
      return entry.item;
    },
    async remove(id, userId) {
      return own(id, userId) !== undefined && store.delete(id);
    },
  };
}
