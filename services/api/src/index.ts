import { createApp } from "./app.ts";
import { createDb } from "./db/client.ts";
import { env } from "./env.ts";
import { drizzleCatalogRepository } from "./catalog/repository.ts";
import { drizzleImageRepository } from "./images/repository.ts";
import { fileBlobStore, s3BlobStore } from "./images/store.ts";
import { fetchPage } from "./imports/fetch-page.ts";
import { drizzleProjectRepository } from "./projects/repository.ts";

const { db } = createDb();
const imageStore = env.S3_BUCKET
  ? s3BlobStore({
      bucket: env.S3_BUCKET,
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    })
  : fileBlobStore(env.IMAGE_DIR);
const app = createApp({
  projects: drizzleProjectRepository(db),
  catalog: drizzleCatalogRepository(db),
  images: drizzleImageRepository(db, imageStore),
  fetchPage: (url) => fetchPage(url),
});

console.info(`API listening on http://localhost:${env.PORT}`);

export default { port: env.PORT, fetch: app.fetch };
