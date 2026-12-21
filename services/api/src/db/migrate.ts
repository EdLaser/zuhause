import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb } from "./client.ts";

const { db, close } = createDb();
await migrate(db, { migrationsFolder: new URL("../../drizzle", import.meta.url).pathname });
await close();
console.info("Migrations applied.");
