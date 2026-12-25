import { Hono } from "hono";
import type { Auth } from "./auth/auth.ts";
import { requireAdmin, requireUser } from "./auth/middleware.ts";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import type { CatalogRepository } from "./catalog/repository.ts";
import { catalogRoutes } from "./catalog/routes.ts";
import type { ImageRepository } from "./images/repository.ts";
import { imageRoutes } from "./images/routes.ts";
import { importRoutes, type PageFetcher } from "./imports/routes.ts";
import type { InvitationRepository } from "./invitations/repository.ts";
import { adminRoutes, invitationRoutes } from "./invitations/routes.ts";
import type { PaletteRepository } from "./palettes/repository.ts";
import { paletteRoutes } from "./palettes/routes.ts";
import type { ProjectRepository } from "./projects/repository.ts";
import { projectRoutes } from "./projects/routes.ts";
import { sharingRoutes } from "./sharing/routes.ts";

export interface AppDeps {
  auth: Auth;
  /** The web app's address, for when it runs on another origin than the API. */
  webUrl: string;
  invitations: InvitationRepository;
  projects: ProjectRepository;
  catalog: CatalogRepository;
  palettes: PaletteRepository;
  images: ImageRepository;
  /** Fetches a shop page for import; injected so tests never touch the network. */
  fetchPage: PageFetcher;
}

export function createApp(deps: AppDeps) {
  const signedIn = requireUser(deps.auth);
  return (
    new Hono()
      .use(
        logger((message, ...rest) =>
          // Links to projects and invitations are secrets: keep them out of the logs.
          console.info(message.replace(/(\/api\/(?:shared|invitations)\/)[^/\s]+/, "$1…"), ...rest),
        ),
      )
      .use("/api/*", cors({ origin: deps.webUrl, credentials: true }))
      .get("/health", (c) => c.json({ status: "ok" }))
      .on(["GET", "POST"], "/api/auth/*", (c) => deps.auth.handler(c.req.raw))
      .route("/api/shared", sharingRoutes(deps.auth, deps.projects, deps.images))
      .route("/api/invitations", invitationRoutes(deps.invitations))
      // Everything below belongs to somebody.
      .use("/api/projects/*", signedIn)
      .use("/api/catalog/*", signedIn)
      .use("/api/palettes/*", signedIn)
      .use("/api/imports/*", signedIn)
      .use("/api/admin/*", signedIn, requireAdmin)
      .route("/api/admin", adminRoutes(deps.invitations))
      .route(
        "/api/projects",
        projectRoutes(deps.projects, { beforeRemove: (id) => deps.images.removeAll(id) }),
      )
      .route("/api/projects", imageRoutes(deps.images, deps.projects))
      .route("/api/catalog", catalogRoutes(deps.catalog))
      .route("/api/palettes", paletteRoutes(deps.palettes))
      .route("/api/imports", importRoutes(deps.fetchPage))
  );
}

export type AppType = ReturnType<typeof createApp>;
