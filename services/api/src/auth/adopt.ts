import { isNull } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { catalogItems, projects, users } from "../db/schema.ts";
import type { User } from "./auth.ts";

/**
 * Projects and catalog pieces from before there were accounts belong to nobody. They go to the
 * first person who registers; for everyone after that there is nothing left to adopt.
 */
export async function adoptUnowned(db: Db, user: User) {
  if ((await db.$count(users)) !== 1) return;
  await db.transaction(async (tx) => {
    await tx.update(projects).set({ ownerId: user.id }).where(isNull(projects.ownerId));
    await tx.update(catalogItems).set({ ownerId: user.id }).where(isNull(catalogItems.ownerId));
  });
}
