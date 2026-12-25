import { CreateInvitation } from "@zuhause/core";
import { Hono } from "hono";
import { z } from "zod";
import type { InvitationRepository } from "./repository.ts";

/** For whoever opens an invitation: whether it can still be used, and nothing more. */
export const invitationRoutes = (repo: InvitationRepository) =>
  new Hono().get("/:token", async (c) =>
    (await repo.find(c.req.param("token")))
      ? c.json({ valid: true })
      : c.json({ error: "Invitation not found" }, 404),
  );

/** Everything only admins may do; `requireAdmin` guards it in app.ts. */
export const adminRoutes = (repo: InvitationRepository) =>
  new Hono()
    .get("/people", async (c) => c.json(await repo.people()))
    .get("/invitations", async (c) => c.json(await repo.open()))
    .post("/invitations", async (c) => {
      const body = CreateInvitation.safeParse(await c.req.json().catch(() => undefined));
      if (!body.success) return c.json({ error: z.treeifyError(body.error) }, 400);
      return c.json(await repo.create(body.data.note), 201);
    })
    .delete("/invitations/:id", async (c) => {
      const id = z.uuid().safeParse(c.req.param("id"));
      const removed = id.success && (await repo.withdraw(id.data));
      return removed ? c.body(null, 204) : c.json({ error: "Invitation not found" }, 404);
    });
