import { CreateCatalogItem, UpdateCatalogItem } from "@zuhause/core";
import { Hono } from "hono";
import { z } from "zod";
import type { CatalogRepository } from "./repository.ts";

const ItemId = z.uuid();

export function catalogRoutes(repo: CatalogRepository) {
  return new Hono()
    .get("/", async (c) => c.json(await repo.list()))
    .post("/", async (c) => {
      const body = CreateCatalogItem.safeParse(await c.req.json().catch(() => undefined));
      if (!body.success) return c.json({ error: z.treeifyError(body.error) }, 400);
      return c.json(await repo.create(body.data), 201);
    })
    .patch("/:id", async (c) => {
      const id = ItemId.safeParse(c.req.param("id"));
      if (!id.success) return c.json({ error: "Catalog item not found" }, 404);
      const body = UpdateCatalogItem.safeParse(await c.req.json().catch(() => undefined));
      if (!body.success) return c.json({ error: z.treeifyError(body.error) }, 400);
      const item = await repo.update(id.data, body.data);
      return item ? c.json(item) : c.json({ error: "Catalog item not found" }, 404);
    })
    .delete("/:id", async (c) => {
      const id = ItemId.safeParse(c.req.param("id"));
      const removed = id.success && (await repo.remove(id.data));
      return removed ? c.body(null, 204) : c.json({ error: "Catalog item not found" }, 404);
    });
}
