/**
 * Prints an invitation link, for when no admin can sign in: `bun run invite [--admin]`.
 */
import { createDb } from "./db/client.ts";
import { env } from "./env.ts";
import { invitationUrl } from "./invitations/first-admin.ts";
import { drizzleInvitationRepository } from "./invitations/repository.ts";

const { db, close } = createDb();
const role = process.argv.includes("--admin") ? "admin" : "user";
const { token } = await drizzleInvitationRepository(db).create("Von der Kommandozeile", role);
await close();
console.info(invitationUrl(env.WEB_URL, token));
