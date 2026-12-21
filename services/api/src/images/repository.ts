import type { UnderlayMime } from "@zuhause/core";
import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { planImages, projects } from "../db/schema.ts";
import type { ProjectRepository } from "../projects/repository.ts";
import { imageKey, type BlobStore } from "./store.ts";

export interface StoredImage {
  mime: UnderlayMime;
  data: Uint8Array;
}

export interface ImageRepository {
  /** Stores an image for a project; undefined when the project does not exist. */
  create(projectId: string, image: StoredImage): Promise<string | undefined>;
  get(projectId: string, imageId: string): Promise<StoredImage | undefined>;
  /** Deletes the stored bytes of every image of a project, before the project itself goes. */
  removeAll(projectId: string): Promise<void>;
}

/** Image records in Postgres, bytes in the blob store. */
export function drizzleImageRepository(db: Db, store: BlobStore): ImageRepository {
  return {
    async create(projectId, image) {
      const [project] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.id, projectId));
      if (!project) return undefined;
      const [row] = await db
        .insert(planImages)
        .values({ projectId, mime: image.mime, size: image.data.byteLength })
        .returning({ id: planImages.id });
      try {
        await store.put(imageKey(projectId, row!.id), image.data, image.mime);
      } catch (error) {
        // No record without its bytes.
        await db.delete(planImages).where(eq(planImages.id, row!.id));
        throw error;
      }
      return row!.id;
    },
    async get(projectId, imageId) {
      const [row] = await db
        .select({ mime: planImages.mime })
        .from(planImages)
        .where(and(eq(planImages.id, imageId), eq(planImages.projectId, projectId)));
      if (!row) return undefined;
      const data = await store.get(imageKey(projectId, imageId));
      return data && { mime: row.mime, data };
    },
    async removeAll(projectId) {
      const rows = await db
        .select({ id: planImages.id })
        .from(planImages)
        .where(eq(planImages.projectId, projectId));
      await Promise.all(rows.map((r) => store.remove(imageKey(projectId, r.id))));
      // The records go with the project (on delete cascade).
    },
  };
}

/** In-memory records over any blob store, for tests and for running without a database. */
export function memoryImageRepository(
  projectRepo: ProjectRepository,
  store: BlobStore,
): ImageRepository {
  const records = new Map<string, { projectId: string; mime: UnderlayMime }>();
  return {
    async create(projectId, image) {
      if (!(await projectRepo.get(projectId))) return undefined;
      const id = crypto.randomUUID();
      await store.put(imageKey(projectId, id), image.data, image.mime);
      records.set(id, { projectId, mime: image.mime });
      return id;
    },
    async get(projectId, imageId) {
      const found = records.get(imageId);
      if (!found || found.projectId !== projectId) return undefined;
      const data = await store.get(imageKey(projectId, imageId));
      return data && { mime: found.mime, data };
    },
    async removeAll(projectId) {
      const ids = [...records].filter(([, r]) => r.projectId === projectId).map(([id]) => id);
      await Promise.all(ids.map((id) => store.remove(imageKey(projectId, id))));
      for (const id of ids) records.delete(id);
    },
  };
}
