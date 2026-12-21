import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import type { CatalogRepository } from "./catalog/repository.ts";
import { catalogRoutes } from "./catalog/routes.ts";
import type { ImageRepository } from "./images/repository.ts";
import { imageRoutes } from "./images/routes.ts";
import { importRoutes, type PageFetcher } from "./imports/routes.ts";
import type { ProjectRepository } from "./projects/repository.ts";
import { projectRoutes } from "./projects/routes.ts";

export interface AppDeps {
  projects: ProjectRepository;
  catalog: CatalogRepository;
  images: ImageRepository;
  /** Fetches a shop page for import; injected so tests never touch the network. */
  fetchPage: PageFetcher;
}

export function createApp(deps: AppDeps) {
  return new Hono()
    .use(logger())
    .use("/api/*", cors())
    .get("/health", (c) => c.json({ status: "ok" }))
    .route(
      "/api/projects",
      projectRoutes(deps.projects, { beforeRemove: (id) => deps.images.removeAll(id) }),
    )
    .route("/api/projects", imageRoutes(deps.images))
    .route("/api/catalog", catalogRoutes(deps.catalog))
    .route("/api/imports", importRoutes(deps.fetchPage));
}

export type AppType = ReturnType<typeof createApp>;
