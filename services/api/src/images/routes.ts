import type { UnderlayMime } from "@zuhause/core";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { ImageRepository } from "./repository.ts";

/** The web app downsizes scans before uploading; this leaves room for a detailed PNG. */
export const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

const Id = z.uuid();

const startsWith = (data: Uint8Array, bytes: number[], offset = 0) =>
  bytes.every((b, i) => data[offset + i] === b);
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

/**
 * The image type, read from the file's own first bytes rather than the request's headers.
 * Only raster formats: an SVG could carry script.
 */
export function sniffImage(data: Uint8Array): UnderlayMime | undefined {
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(data, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(data, ascii("RIFF")) && startsWith(data, ascii("WEBP"), 8)) return "image/webp";
  return undefined;
}

/** Floor plan images of a project: upload as the raw request body, read back by id. */
export function imageRoutes(repo: ImageRepository) {
  return new Hono()
    .post(
      "/:projectId/images",
      bodyLimit({
        maxSize: MAX_IMAGE_BYTES,
        onError: (c) => c.json({ error: "too-large" }, 413),
      }),
      async (c) => {
        const projectId = Id.safeParse(c.req.param("projectId"));
        if (!projectId.success) return c.json({ error: "Project not found" }, 404);
        const data = new Uint8Array(await c.req.arrayBuffer());
        const mime = sniffImage(data);
        if (!mime) return c.json({ error: "unsupported-type" }, 415);
        const id = await repo.create(projectId.data, { mime, data });
        return id ? c.json({ id }, 201) : c.json({ error: "Project not found" }, 404);
      },
    )
    .get("/:projectId/images/:imageId", async (c) => {
      const projectId = Id.safeParse(c.req.param("projectId"));
      const imageId = Id.safeParse(c.req.param("imageId"));
      const image =
        projectId.success && imageId.success
          ? await repo.get(projectId.data, imageId.data)
          : undefined;
      if (!image) return c.json({ error: "Image not found" }, 404);
      return c.body(image.data as Uint8Array<ArrayBuffer>, 200, {
        "content-type": image.mime,
        // An image id never changes its bytes.
        "cache-control": "private, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'",
      });
    });
}
