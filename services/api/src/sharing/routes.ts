import { Hono } from "hono";
import type { Auth } from "../auth/auth.ts";
import { requireUser } from "../auth/middleware.ts";
import type { ImageRepository } from "../images/repository.ts";
import { sendImage } from "../images/routes.ts";
import type { ProjectRepository } from "../projects/repository.ts";

/**
 * Projects by share link. Looking needs no account: whoever has the link may see the project.
 * Planning along needs one, and an "editor" link.
 */
export function sharingRoutes(auth: Auth, projects: ProjectRepository, images: ImageRepository) {
  const notFound = { error: "Link not found" };
  return new Hono()
    .get("/:token", async (c) => {
      const project = await projects.getShared(c.req.param("token"));
      return project ? c.json(project) : c.json(notFound, 404);
    })
    .get("/:token/images/:imageId", async (c) => {
      const project = await projects.getShared(c.req.param("token"));
      return project
        ? sendImage(c, images, project.id, c.req.param("imageId"))
        : c.json(notFound, 404);
    })
    .post("/:token/join", requireUser(auth), async (c) => {
      const project = await projects.getShared(c.req.param("token"));
      if (!project || project.role !== "editor") return c.json(notFound, 404);
      const user = c.get("user");
      // The owner opening their own link has access already.
      if (!(await projects.get(project.id, user.id))) await projects.addMember(project.id, user);
      return c.json({ id: project.id });
    });
}
