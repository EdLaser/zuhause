import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import type { ProjectRepository } from "./projects/repository.ts";
import { projectRoutes } from "./projects/routes.ts";

export interface AppDeps {
  projects: ProjectRepository;
}

export function createApp(deps: AppDeps) {
  return new Hono()
    .use(logger())
    .use("/api/*", cors())
    .get("/health", (c) => c.json({ status: "ok" }))
    .route("/api/projects", projectRoutes(deps.projects));
}

export type AppType = ReturnType<typeof createApp>;
