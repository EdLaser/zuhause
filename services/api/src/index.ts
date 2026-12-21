import { createApp } from "./app.ts";
import { createDb } from "./db/client.ts";
import { env } from "./env.ts";
import { drizzleProjectRepository } from "./projects/repository.ts";

const { db } = createDb();
const app = createApp({ projects: drizzleProjectRepository(db) });

console.info(`API listening on http://localhost:${env.PORT}`);

export default { port: env.PORT, fetch: app.fetch };
