import { CreatePalette, UpdatePalette } from "@zuhause/core";
import { Hono } from "hono";
import { z } from "zod";
import type { UserEnv } from "../auth/middleware.ts";
import type { PaletteRepository } from "./repository.ts";

const PaletteId = z.uuid();

export function paletteRoutes(repo: PaletteRepository) {
  return new Hono<UserEnv>()
    .get("/", async (c) => c.json(await repo.list(c.get("user").id)))
    .post("/", async (c) => {
      const body = CreatePalette.safeParse(await c.req.json().catch(() => undefined));
      if (!body.success) return c.json({ error: z.treeifyError(body.error) }, 400);
      return c.json(await repo.create(body.data, c.get("user").id), 201);
    })
    .patch("/:id", async (c) => {
      const id = PaletteId.safeParse(c.req.param("id"));
      if (!id.success) return c.json({ error: "Palette not found" }, 404);
      const body = UpdatePalette.safeParse(await c.req.json().catch(() => undefined));
      if (!body.success) return c.json({ error: z.treeifyError(body.error) }, 400);
      const palette = await repo.update(id.data, body.data, c.get("user").id);
      return palette ? c.json(palette) : c.json({ error: "Palette not found" }, 404);
    })
    .delete("/:id", async (c) => {
      const id = PaletteId.safeParse(c.req.param("id"));
      const removed = id.success && (await repo.remove(id.data, c.get("user").id));
      return removed ? c.body(null, 204) : c.json({ error: "Palette not found" }, 404);
    });
}
