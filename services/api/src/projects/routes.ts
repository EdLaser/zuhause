import { CreateProject, UpdateProject } from "@zuhause/core";
import { Hono } from "hono";
import { z } from "zod";
import type { ProjectRepository } from "./repository.ts";

const ProjectId = z.uuid();

export interface ProjectHooks {
  /** Runs before a project is deleted, e.g. to delete its images from object storage. */
  beforeRemove?: (id: string) => Promise<void>;
}

export function projectRoutes(repo: ProjectRepository, hooks: ProjectHooks = {}) {
  return new Hono()
    .get("/", async (c) => c.json(await repo.list()))
    .post("/", async (c) => {
      const body = CreateProject.safeParse(await c.req.json().catch(() => undefined));
      if (!body.success) return c.json({ error: z.treeifyError(body.error) }, 400);
      return c.json(await repo.create(body.data), 201);
    })
    .get("/:id", async (c) => {
      const id = ProjectId.safeParse(c.req.param("id"));
      const project = id.success ? await repo.get(id.data) : undefined;
      return project ? c.json(project) : c.json({ error: "Project not found" }, 404);
    })
    .patch("/:id", async (c) => {
      const id = ProjectId.safeParse(c.req.param("id"));
      if (!id.success) return c.json({ error: "Project not found" }, 404);
      const body = UpdateProject.safeParse(await c.req.json().catch(() => undefined));
      if (!body.success) return c.json({ error: z.treeifyError(body.error) }, 400);
      const project = await repo.update(id.data, body.data);
      return project ? c.json(project) : c.json({ error: "Project not found" }, 404);
    })
    .delete("/:id", async (c) => {
      const id = ProjectId.safeParse(c.req.param("id"));
      if (id.success && (await repo.get(id.data))) await hooks.beforeRemove?.(id.data);
      const removed = id.success && (await repo.remove(id.data));
      return removed ? c.body(null, 204) : c.json({ error: "Project not found" }, 404);
    });
}
