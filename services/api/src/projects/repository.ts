import {
  emptyPlan,
  type CreateProject,
  type Project,
  type ProjectRole,
  type ShareRole,
  type Sharing,
  type UpdateProject,
} from "@zuhause/core";
import { and, desc, eq, or, sql } from "drizzle-orm";
import type { User } from "../auth/auth.ts";
import type { Db } from "../db/client.ts";
import { projectLinks, projectMembers, projects, users } from "../db/schema.ts";

/**
 * Projects and who may use them. Every read takes the person asking and finds nothing where they
 * have no access, so a project's existence does not leak either.
 */
export interface ProjectRepository {
  /** Own projects and those shared for planning together, last changed first. */
  list(userId: string): Promise<Project[]>;
  get(id: string, userId: string): Promise<Project | undefined>;
  create(input: CreateProject, userId: string): Promise<Project>;
  /**
   * Changes a project the person may edit; "conflict" when it has moved on from the revision the
   * change is based on.
   */
  update(
    id: string,
    input: UpdateProject,
    userId: string,
  ): Promise<Project | "conflict" | undefined>;
  /** Only the owner can delete a project. */
  remove(id: string, userId: string): Promise<boolean>;
  owned(userId: string): Promise<string[]>;

  /** The project behind a link, with the role the link gives. */
  getShared(token: string): Promise<Project | undefined>;
  sharing(id: string): Promise<Sharing>;
  /** Switches a link on (keeping an active one) or off. Switched on again, it is a new link. */
  setLink(id: string, role: ShareRole, active: boolean): Promise<void>;
  addMember(id: string, user: User): Promise<void>;
  removeMember(id: string, userId: string): Promise<boolean>;
}

const newToken = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url");

type Row = typeof projects.$inferSelect;

const toProject = (row: Row, role: ProjectRole, owner?: string | null): Project => ({
  id: row.id,
  name: row.name,
  plan: row.plan,
  revision: row.revision,
  role,
  ...(role !== "owner" && owner ? { owner } : {}),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const mayUse = (userId: string) =>
  or(eq(projects.ownerId, userId), eq(projectMembers.userId, userId));
const roleOf = (row: Row, userId: string): ProjectRole =>
  row.ownerId === userId ? "owner" : "editor";

export function drizzleProjectRepository(db: Db): ProjectRepository {
  /** Projects the person owns or is a member of, with the owner's name. */
  const accessible = (userId: string) =>
    db
      .select({ project: projects, owner: users.name })
      .from(projects)
      .leftJoin(users, eq(users.id, projects.ownerId))
      .leftJoin(
        projectMembers,
        and(eq(projectMembers.projectId, projects.id), eq(projectMembers.userId, userId)),
      )
      .$dynamic();
  const get: ProjectRepository["get"] = async (id, userId) => {
    const [found] = await accessible(userId).where(and(eq(projects.id, id), mayUse(userId)));
    return found && toProject(found.project, roleOf(found.project, userId), found.owner);
  };

  return {
    async list(userId) {
      const rows = await accessible(userId).where(mayUse(userId)).orderBy(desc(projects.updatedAt));
      return rows.map((r) => toProject(r.project, roleOf(r.project, userId), r.owner));
    },
    get,
    async create(input, userId) {
      const [row] = await db
        .insert(projects)
        .values({ name: input.name, plan: input.plan ?? emptyPlan(), ownerId: userId })
        .returning();
      return toProject(row!, "owner");
    },
    async update(id, { revision, ...input }, userId) {
      const current = await get(id, userId);
      if (!current) return undefined;
      const [row] = await db
        .update(projects)
        .set({ ...input, revision: sql`${projects.revision} + 1`, updatedAt: new Date() })
        // Checked in the same statement as the change, so of two at once only one gets through.
        .where(
          and(
            eq(projects.id, id),
            revision === undefined ? undefined : eq(projects.revision, revision),
          ),
        )
        .returning();
      return row ? toProject(row, current.role, current.owner) : "conflict";
    },
    async remove(id, userId) {
      const rows = await db
        .delete(projects)
        .where(and(eq(projects.id, id), eq(projects.ownerId, userId)))
        .returning({ id: projects.id });
      return rows.length > 0;
    },
    async owned(userId) {
      const rows = await db
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.ownerId, userId));
      return rows.map((r) => r.id);
    },

    async getShared(token) {
      const [found] = await db
        .select({ project: projects, role: projectLinks.role, owner: users.name })
        .from(projectLinks)
        .innerJoin(projects, eq(projects.id, projectLinks.projectId))
        .leftJoin(users, eq(users.id, projects.ownerId))
        .where(eq(projectLinks.token, token));
      return found && toProject(found.project, found.role, found.owner);
    },
    async sharing(id) {
      const [links, members] = await Promise.all([
        db.select().from(projectLinks).where(eq(projectLinks.projectId, id)),
        db
          .select({ id: users.id, name: users.name, email: users.email })
          .from(projectMembers)
          .innerJoin(users, eq(users.id, projectMembers.userId))
          .where(eq(projectMembers.projectId, id))
          .orderBy(projectMembers.createdAt),
      ]);
      return { links: Object.fromEntries(links.map((l) => [l.role, l.token])), members };
    },
    async setLink(id, role, active) {
      if (active)
        await db
          .insert(projectLinks)
          .values({ projectId: id, role, token: newToken() })
          .onConflictDoNothing();
      else
        await db
          .delete(projectLinks)
          .where(and(eq(projectLinks.projectId, id), eq(projectLinks.role, role)));
    },
    async addMember(id, user) {
      await db
        .insert(projectMembers)
        .values({ projectId: id, userId: user.id })
        .onConflictDoNothing();
    },
    async removeMember(id, userId) {
      const rows = await db
        .delete(projectMembers)
        .where(and(eq(projectMembers.projectId, id), eq(projectMembers.userId, userId)))
        .returning({ id: projectMembers.userId });
      return rows.length > 0;
    },
  };
}

/** In-memory implementation for tests and for running without a database. */
export function memoryProjectRepository(): ProjectRepository {
  interface Entry {
    project: Omit<Project, "role" | "owner">;
    ownerId: string;
    members: Map<string, User>;
    links: Map<ShareRole, string>;
  }
  const store = new Map<string, Entry>();
  const roleIn = (entry: Entry | undefined, userId: string): ProjectRole | undefined => {
    if (entry?.ownerId === userId) return "owner";
    return entry?.members.has(userId) ? "editor" : undefined;
  };
  const get: ProjectRepository["get"] = async (id, userId) => {
    const entry = store.get(id);
    const role = roleIn(entry, userId);
    return role && { ...entry!.project, role };
  };
  return {
    async list(userId) {
      const found = await Promise.all([...store.keys()].map((id) => get(id, userId)));
      return found
        .flatMap((p) => p ?? [])
        .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    get,
    async create(input, userId) {
      const now = new Date().toISOString();
      const project = {
        id: crypto.randomUUID(),
        name: input.name,
        plan: input.plan ?? emptyPlan(),
        revision: 1,
        createdAt: now,
        updatedAt: now,
      };
      store.set(project.id, { project, ownerId: userId, members: new Map(), links: new Map() });
      return { ...project, role: "owner" };
    },
    async update(id, { revision, ...input }, userId) {
      const entry = store.get(id);
      const role = roleIn(entry, userId);
      if (!entry || !role) return undefined;
      if (revision !== undefined && revision !== entry.project.revision) return "conflict";
      entry.project = {
        ...entry.project,
        ...input,
        revision: entry.project.revision + 1,
        updatedAt: new Date().toISOString(),
      };
      return { ...entry.project, role };
    },
    async remove(id, userId) {
      return store.get(id)?.ownerId === userId && store.delete(id);
    },
    async owned(userId) {
      return [...store].filter(([, e]) => e.ownerId === userId).map(([id]) => id);
    },
    async getShared(token) {
      for (const { project, links } of store.values())
        for (const [role, t] of links) if (t === token) return { ...project, role };
      return undefined;
    },
    async sharing(id) {
      const entry = store.get(id);
      return {
        links: Object.fromEntries(entry?.links ?? []),
        members: [...(entry?.members.values() ?? [])].map(({ id: userId, name, email }) => ({
          id: userId,
          name,
          email,
        })),
      };
    },
    async setLink(id, role, active) {
      const links = store.get(id)?.links;
      if (!active) links?.delete(role);
      else if (!links?.has(role)) links?.set(role, newToken());
    },
    async addMember(id, user) {
      store.get(id)?.members.set(user.id, user);
    },
    async removeMember(id, userId) {
      return store.get(id)?.members.delete(userId) ?? false;
    },
  };
}
