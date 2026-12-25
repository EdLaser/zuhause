import { CreateProject, UpdateProject, UpdateShareLink } from "@zuhause/core";
import { Hono } from "hono";
import { z } from "zod";
import type { UserEnv } from "../auth/middleware.ts";
import type { ProjectRepository } from "./repository.ts";

const ProjectId = z.uuid();

export interface ProjectHooks {
  /** Runs before a project is deleted, e.g. to delete its images from object storage. */
  beforeRemove?: (id: string) => Promise<void>;
}

export function projectRoutes(repo: ProjectRepository, hooks: ProjectHooks = {}) {
  /** The project with this id if the person has access to it. */
  const find = async (param: string, userId: string) => {
    const id = ProjectId.safeParse(param);
    return id.success ? repo.get(id.data, userId) : undefined;
  };
  const notFound = { error: "Project not found" };

  return (
    new Hono<UserEnv>()
      .get("/", async (c) => c.json(await repo.list(c.get("user").id)))
      .post("/", async (c) => {
        const body = CreateProject.safeParse(await c.req.json().catch(() => undefined));
        if (!body.success) return c.json({ error: z.treeifyError(body.error) }, 400);
        return c.json(await repo.create(body.data, c.get("user").id), 201);
      })
      .get("/:id", async (c) => {
        const project = await find(c.req.param("id"), c.get("user").id);
        return project ? c.json(project) : c.json(notFound, 404);
      })
      .patch("/:id", async (c) => {
        const id = ProjectId.safeParse(c.req.param("id"));
        if (!id.success) return c.json(notFound, 404);
        const body = UpdateProject.safeParse(await c.req.json().catch(() => undefined));
        if (!body.success) return c.json({ error: z.treeifyError(body.error) }, 400);
        const project = await repo.update(id.data, body.data, c.get("user").id);
        if (project === "conflict") return c.json({ error: "conflict" }, 409);
        return project ? c.json(project) : c.json(notFound, 404);
      })
      .delete("/:id", async (c) => {
        const userId = c.get("user").id;
        const project = await find(c.req.param("id"), userId);
        if (!project) return c.json(notFound, 404);
        if (project.role !== "owner") return c.json({ error: "Only the owner can do this" }, 403);
        await hooks.beforeRemove?.(project.id);
        await repo.remove(project.id, userId);
        return c.body(null, 204);
      })

      // --- sharing: only the owner sees and changes who has access ---
      .get("/:id/sharing", async (c) => {
        const project = await find(c.req.param("id"), c.get("user").id);
        if (!project) return c.json(notFound, 404);
        if (project.role !== "owner") return c.json({ error: "Only the owner can do this" }, 403);
        return c.json(await repo.sharing(project.id));
      })
      .put("/:id/sharing/link", async (c) => {
        const project = await find(c.req.param("id"), c.get("user").id);
        if (!project) return c.json(notFound, 404);
        if (project.role !== "owner") return c.json({ error: "Only the owner can do this" }, 403);
        const body = UpdateShareLink.safeParse(await c.req.json().catch(() => undefined));
        if (!body.success) return c.json({ error: z.treeifyError(body.error) }, 400);
        await repo.setLink(project.id, body.data.role, body.data.active);
        return c.json(await repo.sharing(project.id));
      })
      /** The owner takes someone out, or a member leaves ("me"). */
      .delete("/:id/members/:userId", async (c) => {
        const me = c.get("user").id;
        const project = await find(c.req.param("id"), me);
        if (!project) return c.json(notFound, 404);
        const member = c.req.param("userId") === "me" ? me : c.req.param("userId");
        if (project.role !== "owner" && member !== me)
          return c.json({ error: "Only the owner can do this" }, 403);
        const removed = await repo.removeMember(project.id, member);
        return removed ? c.body(null, 204) : c.json({ error: "Member not found" }, 404);
      })
  );
}
