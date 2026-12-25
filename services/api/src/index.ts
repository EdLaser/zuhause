import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createApp } from "./app.ts";
import { adoptUnowned } from "./auth/adopt.ts";
import { createAuth } from "./auth/auth.ts";
import { createDb } from "./db/client.ts";
import * as schema from "./db/schema.ts";
import { env } from "./env.ts";
import { drizzleCatalogRepository } from "./catalog/repository.ts";
import { drizzleImageRepository } from "./images/repository.ts";
import { fileBlobStore, s3BlobStore } from "./images/store.ts";
import { inviteFirstAdmin } from "./invitations/first-admin.ts";
import { drizzleInvitationRepository } from "./invitations/repository.ts";
import { fetchPage } from "./imports/fetch-page.ts";
import { drizzlePaletteRepository } from "./palettes/repository.ts";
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
const projects = drizzleProjectRepository(db);
const images = drizzleImageRepository(db, imageStore);
const invitations = drizzleInvitationRepository(db);
const auth = createAuth({
  invitations,
  database: drizzleAdapter(db, { provider: "pg", schema, usePlural: true }),
  secret: env.AUTH_SECRET,
  webUrl: env.WEB_URL,
  onRegistered: (user) => adoptUnowned(db, user),
  // The rows go with the account; the image files have to be deleted separately.
  beforeDelete: async (user) => {
    const ids = await projects.owned(user.id);
    await Promise.all(ids.map((id) => images.removeAll(id)));
  },
});
const app = createApp({
  auth,
  invitations,
  webUrl: env.WEB_URL,
  projects,
  catalog: drizzleCatalogRepository(db),
  palettes: drizzlePaletteRepository(db),
  images,
  fetchPage: (url) => fetchPage(url),
});

await inviteFirstAdmin(invitations, env.WEB_URL);

console.info(`API listening on http://localhost:${env.PORT}`);

export default { port: env.PORT, fetch: app.fetch };
