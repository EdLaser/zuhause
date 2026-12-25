import type { CreatePalette, Palette, UpdatePalette } from "@zuhause/core";
import { and, asc, eq } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { palettes } from "../db/schema.ts";

/** Each person has palettes of their own; nobody else's are ever found. */
export interface PaletteRepository {
  /** In the order they were created. */
  list(userId: string): Promise<Palette[]>;
  create(input: CreatePalette, userId: string): Promise<Palette>;
  update(id: string, input: UpdatePalette, userId: string): Promise<Palette | undefined>;
  remove(id: string, userId: string): Promise<boolean>;
}

type Row = typeof palettes.$inferSelect;

const toPalette = (row: Row): Palette => ({
  id: row.id,
  name: row.name,
  colors: row.colors,
  createdAt: row.createdAt.toISOString(),
});

const ownRow = (id: string, userId: string) =>
  and(eq(palettes.id, id), eq(palettes.userId, userId));

export function drizzlePaletteRepository(db: Db): PaletteRepository {
  const get = async (id: string, userId: string) => {
    const [row] = await db.select().from(palettes).where(ownRow(id, userId));
    return row && toPalette(row);
  };
  return {
    async list(userId) {
      const rows = await db
        .select()
        .from(palettes)
        .where(eq(palettes.userId, userId))
        .orderBy(asc(palettes.createdAt));
      return rows.map(toPalette);
    },
    async create(input, userId) {
      const [row] = await db
        .insert(palettes)
        .values({ ...input, userId })
        .returning();
      return toPalette(row!);
    },
    async update(id, input, userId) {
      // An update without any values is not valid SQL.
      if (!input.name && !input.colors) return get(id, userId);
      const [row] = await db.update(palettes).set(input).where(ownRow(id, userId)).returning();
      return row && toPalette(row);
    },
    async remove(id, userId) {
      const rows = await db
        .delete(palettes)
        .where(ownRow(id, userId))
        .returning({ id: palettes.id });
      return rows.length > 0;
    },
  };
}

/** In-memory implementation for tests and for running without a database. */
export function memoryPaletteRepository(): PaletteRepository {
  const store = new Map<string, { palette: Palette; userId: string }>();
  const own = (id: string, userId: string) => {
    const entry = store.get(id);
    return entry?.userId === userId ? entry : undefined;
  };
  return {
    async list(userId) {
      return [...store.values()].flatMap((e) => (e.userId === userId ? e.palette : []));
    },
    async create(input, userId) {
      const palette = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
      store.set(palette.id, { palette, userId });
      return palette;
    },
    async update(id, input, userId) {
      const entry = own(id, userId);
      if (!entry) return undefined;
      entry.palette = { ...entry.palette, ...input };
      return entry.palette;
    },
    async remove(id, userId) {
      return own(id, userId) !== undefined && store.delete(id);
    },
  };
}
