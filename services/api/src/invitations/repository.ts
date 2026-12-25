import type { AccountRole, Invitation, Person } from "@zuhause/core";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { invitations, users } from "../db/schema.ts";

const VALID_MS = 7 * 24 * 60 * 60 * 1000;

/** Invitations are the only way to an account. Each works once, for a week. */
export interface InvitationRepository {
  create(note: string, role?: AccountRole): Promise<Invitation>;
  /** Invitations that can still be used, newest first. */
  open(): Promise<Invitation[]>;
  /** The invitation behind a token, if it can still be used. */
  find(token: string): Promise<{ role: AccountRole } | undefined>;
  /** Uses it up; undefined when it cannot be used (any more). */
  take(token: string): Promise<{ role: AccountRole } | undefined>;
  withdraw(id: string): Promise<boolean>;
  /** Withdraws the open invitations that would make someone an admin. */
  withdrawAdmins(): Promise<void>;
  people(): Promise<Person[]>;
}

const newToken = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url");
const expiry = () => new Date(Date.now() + VALID_MS);

const usable = () => and(isNull(invitations.usedAt), gt(invitations.expiresAt, new Date()));
const toInvitation = (row: typeof invitations.$inferSelect): Invitation => ({
  id: row.id,
  token: row.token,
  note: row.note,
  createdAt: row.createdAt.toISOString(),
  expiresAt: row.expiresAt.toISOString(),
});

export function drizzleInvitationRepository(db: Db): InvitationRepository {
  return {
    async create(note, role = "user") {
      const [row] = await db
        .insert(invitations)
        .values({ note, role, token: newToken(), expiresAt: expiry() })
        .returning();
      return toInvitation(row!);
    },
    async open() {
      const rows = await db
        .select()
        .from(invitations)
        .where(usable())
        .orderBy(desc(invitations.createdAt));
      return rows.map(toInvitation);
    },
    async find(token) {
      const [row] = await db
        .select({ role: invitations.role })
        .from(invitations)
        .where(and(eq(invitations.token, token), usable()));
      return row;
    },
    async take(token) {
      const [row] = await db
        .update(invitations)
        .set({ usedAt: new Date() })
        .where(and(eq(invitations.token, token), usable()))
        .returning({ role: invitations.role });
      return row;
    },
    async withdraw(id) {
      const rows = await db
        .delete(invitations)
        .where(and(eq(invitations.id, id), isNull(invitations.usedAt)))
        .returning({ id: invitations.id });
      return rows.length > 0;
    },
    async withdrawAdmins() {
      await db
        .delete(invitations)
        .where(and(eq(invitations.role, "admin"), isNull(invitations.usedAt)));
    },
    async people() {
      const rows = await db.select().from(users).orderBy(users.createdAt);
      return rows.map(({ id, name, email, role, createdAt }) => ({
        id,
        name,
        email,
        role,
        createdAt: createdAt.toISOString(),
      }));
    },
  };
}

/** In-memory implementation for tests. */
export function memoryInvitationRepository(people: Person[] = []): InvitationRepository {
  const store = new Map<string, Invitation & { role: AccountRole }>();
  const find = async (token: string) => {
    const found = [...store.values()].find((i) => i.token === token);
    return found && Date.parse(found.expiresAt) > Date.now() ? found : undefined;
  };
  return {
    async create(note, role = "user") {
      const invitation = {
        id: crypto.randomUUID(),
        token: newToken(),
        note,
        createdAt: new Date().toISOString(),
        expiresAt: expiry().toISOString(),
      };
      store.set(invitation.id, { ...invitation, role });
      return invitation;
    },
    async open() {
      return [...store.values()].toReversed();
    },
    find,
    async take(token) {
      const found = await find(token);
      if (found) store.delete(found.id);
      return found;
    },
    async withdraw(id) {
      return store.delete(id);
    },
    async withdrawAdmins() {
      for (const i of store.values()) if (i.role === "admin") store.delete(i.id);
    },
    async people() {
      return people;
    },
  };
}
