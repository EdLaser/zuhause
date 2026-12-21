import { createApp } from "./app.ts";
import { createDb } from "./db/client.ts";
import { env } from "./env.ts";
import { drizzleCatalogRepository } from "./catalog/repository.ts";
import { fetchPage } from "./imports/fetch-page.ts";
import { drizzleProjectRepository } from "./projects/repository.ts";

const { db } = createDb();
const app = createApp({
  projects: drizzleProjectRepository(db),
  catalog: drizzleCatalogRepository(db),
  fetchPage: (url) => fetchPage(url),
});

console.info(`API listening on http://localhost:${env.PORT}`);

export default { port: env.PORT, fetch: app.fetch };
