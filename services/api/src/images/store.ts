import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { S3Client } from "bun";

/**
 * Where image bytes live. The database keeps only who owns an image and its type; the bytes
 * go to object storage, so backups and queries stay small.
 */
export interface BlobStore {
  put(key: string, data: Uint8Array, type: string): Promise<void>;
  /** The stored bytes, or undefined when nothing is stored under the key. */
  get(key: string): Promise<Uint8Array | undefined>;
  /** Removes the object; a missing object is not an error. */
  remove(key: string): Promise<void>;
}

/** An S3-compatible bucket (AWS S3, Cloudflare R2, MinIO, Garage, …). */
export function s3BlobStore(options: {
  bucket: string;
  endpoint?: string;
  region?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}): BlobStore {
  const client = new S3Client(options);
  return {
    async put(key, data, type) {
      await client.write(key, data, { type });
    },
    async get(key) {
      const file = client.file(key);
      if (!(await file.exists())) return undefined;
      return new Uint8Array(await file.arrayBuffer());
    },
    async remove(key) {
      await client.delete(key);
    },
  };
}

/** A folder on disk, for local development without an object store. */
export function fileBlobStore(root: string): BlobStore {
  const base = resolve(root);
  const path = (key: string) => {
    const full = resolve(base, key);
    // Keys are built from validated ids; refuse anything that would leave the folder anyway.
    if (!full.startsWith(base + "/")) throw new Error(`Invalid key: ${key}`);
    return full;
  };
  return {
    async put(key, data) {
      const file = path(key);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, data);
    },
    async get(key) {
      try {
        return new Uint8Array(await readFile(path(key)));
      } catch {
        return undefined;
      }
    },
    async remove(key) {
      await rm(path(key), { force: true });
    },
  };
}

/** In memory, for tests. */
export function memoryBlobStore(): BlobStore & { keys(): string[] } {
  const objects = new Map<string, Uint8Array>();
  return {
    async put(key, data) {
      objects.set(key, data);
    },
    async get(key) {
      return objects.get(key);
    },
    async remove(key) {
      objects.delete(key);
    },
    keys: () => [...objects.keys()],
  };
}

export const imageKey = (projectId: string, imageId: string) =>
  join("projects", projectId, "images", imageId);
