import { emptyPlan, type CreateProject, type Project, type UpdateProject } from "@zuhause/core";
import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { projects } from "../db/schema.ts";

export interface ProjectRepository {
  list(): Promise<Project[]>;
  get(id: string): Promise<Project | undefined>;
  create(input: CreateProject): Promise<Project>;
  update(id: string, input: UpdateProject): Promise<Project | undefined>;
  remove(id: string): Promise<boolean>;
}

type Row = typeof projects.$inferSelect;

const toProject = (row: Row): Project => ({
  id: row.id,
  name: row.name,
  plan: row.plan,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export function drizzleProjectRepository(db: Db): ProjectRepository {
  return {
    async list() {
      const rows = await db.select().from(projects).orderBy(desc(projects.updatedAt));
      return rows.map(toProject);
    },
    async get(id) {
      const [row] = await db.select().from(projects).where(eq(projects.id, id));
      return row && toProject(row);
    },
    async create(input) {
      const [row] = await db
        .insert(projects)
        .values({ name: input.name, plan: input.plan ?? emptyPlan() })
        .returning();
      return toProject(row!);
    },
    async update(id, input) {
      const [row] = await db
        .update(projects)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(projects.id, id))
        .returning();
      return row && toProject(row);
    },
    async remove(id) {
      const rows = await db
        .delete(projects)
        .where(eq(projects.id, id))
        .returning({ id: projects.id });
      return rows.length > 0;
    },
  };
}

/** In-memory implementation for tests and for running without a database. */
export function memoryProjectRepository(): ProjectRepository {
  const store = new Map<string, Project>();
  return {
    async list() {
      return [...store.values()].toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async get(id) {
      return store.get(id);
    },
    async create(input) {
      const now = new Date().toISOString();
      const project: Project = {
        id: crypto.randomUUID(),
        name: input.name,
        plan: input.plan ?? emptyPlan(),
        createdAt: now,
        updatedAt: now,
      };
      store.set(project.id, project);
      return project;
    },
    async update(id, input) {
      const existing = store.get(id);
      if (!existing) return undefined;
      const updated = { ...existing, ...input, updatedAt: new Date().toISOString() };
      store.set(id, updated);
      return updated;
    },
    async remove(id) {
      return store.delete(id);
    },
  };
}
