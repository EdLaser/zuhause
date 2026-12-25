import type {
  AccountRole,
  Color,
  Dimensions,
  FurnitureCategory,
  FurnitureSource,
  Plan,
  ShareRole,
  UnderlayMime,
} from "@zuhause/core";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

// --- accounts: the tables Better Auth works with (see src/auth/auth.ts) ----------------------

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").$type<AccountRole>().notNull().default("user"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: userId(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

/** Ways a person signs in; for now only a password, stored as a hash. */
export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    password: text("password"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_id_idx").on(t.userId)],
);

export const verifications = pgTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Accounts are only created with one of these. Used up ones stay, to show who came by which. */
export const invitations = pgTable("invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  token: text("token").notNull().unique(),
  note: text("note").notNull(),
  /** Role the new account gets. */
  role: text("role").$type<AccountRole>().notNull().default("user"),
  createdAt: createdAt(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

// --- projects -----------------------------------------------------------------------------------

/**
 * Whose row it is. Empty only for data from before there were accounts, which goes to the first
 * person who registers.
 */
const ownerId = () => text("owner_id").references(() => users.id, { onDelete: "cascade" });

/**
 * A project is one home being planned. The editable floor plan is stored as a
 * validated JSON document, so the editor can evolve without a migration per field.
 */
export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: ownerId(),
  revision: integer("revision").notNull().default(1),
  name: text("name").notNull(),
  plan: jsonb("plan").$type<Plan>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** People who plan along in someone else's project. */
export const projectMembers = pgTable(
  "project_members",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: userId(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.userId] }),
    index("project_members_user_id_idx").on(t.userId),
  ],
);

/** Active share links, at most one per role. The token is the secret part of the address. */
export const projectLinks = pgTable(
  "project_links",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    role: text("role").$type<ShareRole>().notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.role] })],
);

/**
 * The personal catalog: pieces kept to place again in any project, entered by hand or
 * imported from a shop. Dimensions and source are validated documents, like the plan.
 */
export const catalogItems = pgTable("catalog_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: ownerId(),
  name: text("name").notNull(),
  dimensions: jsonb("dimensions").$type<Dimensions>().notNull(),
  source: jsonb("source").$type<FurnitureSource>().notNull(),
  category: text("category").$type<FurnitureCategory>().notNull().default("other"),
  image: text("image"),
  color: text("color").$type<Color>(),
  createdAt: createdAt(),
});

/** Each person's own colour palettes. */
export const palettes = pgTable(
  "palettes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    name: text("name").notNull(),
    colors: jsonb("colors").$type<Color[]>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("palettes_user_id_idx").on(t.userId)],
);

/**
 * Floor plan images (photos, scans, rendered PDF pages) laid under a project's plan. The bytes
 * live in object storage under `projects/<project>/images/<id>`; this is the record of them.
 * Images are never changed, only added, and go when their project is deleted.
 */
export const planImages = pgTable("plan_images", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  mime: text("mime").$type<UnderlayMime>().notNull(),
  /** Bytes, for quotas and housekeeping. */
  size: integer("size").notNull(),
  createdAt: createdAt(),
});
