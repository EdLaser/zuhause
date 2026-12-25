import { AccountRole, MIN_PASSWORD_LENGTH } from "@zuhause/core";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import type { InvitationRepository } from "../invitations/repository.ts";

export interface User {
  id: string;
  name: string;
  email: string;
  role: AccountRole;
}

/** What the rest of the API needs to know about accounts. */
export interface Auth {
  /** Serves everything under /api/auth: register, sign in, sign out, change password. */
  handler: (request: Request) => Promise<Response>;
  /** Who is signed in, from the request's session cookie. */
  getUser: (headers: Headers) => Promise<User | undefined>;
}

export interface AuthConfig {
  database: BetterAuthOptions["database"];
  secret: string;
  /** Address of the web app, the only origin that may sign people in. */
  webUrl: string;
  invitations: InvitationRepository;
  onRegistered?: (user: User) => Promise<void>;
  /** Runs before an account and everything it owns is deleted. */
  beforeDelete?: (user: User) => Promise<void>;
}

/** Header that carries the token of the invitation when registering. */
export const INVITATION_HEADER = "x-invitation";

const toUser = (user: { id: string; name: string; email: string; role?: unknown }): User => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: AccountRole.catch("user").parse(user.role),
});
const uninvited = () => new APIError("FORBIDDEN", { code: "INVITATION" });

/**
 * Accounts with e-mail address and password. The session is a cookie scripts cannot read, and
 * `SameSite=Lax` keeps other sites from sending it along with changes.
 */
export function createAuth(config: AuthConfig): Auth {
  const auth = betterAuth({
    appName: "zuhause",
    baseURL: config.webUrl,
    basePath: "/api/auth",
    secret: config.secret,
    trustedOrigins: [config.webUrl],
    // Stated because Better Auth would switch it off when NODE_ENV is "test".
    advanced: { disableOriginCheck: false },
    database: config.database,
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      revokeSessionsOnPasswordReset: true,
    },
    user: {
      // `input: false`: nobody can give themselves a role.
      additionalFields: { role: { type: "string", defaultValue: "user", input: false } },
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => config.beforeDelete?.(toUser(user)),
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    hooks: {
      // Before anything else, so that uninvited people do not learn which addresses have accounts.
      before: createAuthMiddleware(async (ctx) => {
        if (!ctx.path.startsWith("/sign-up")) return;
        const token = ctx.headers?.get(INVITATION_HEADER);
        if (!token || !(await config.invitations.find(token))) throw uninvited();
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            const name = user.name.trim();
            if (!name || name.length > 100) throw new APIError("BAD_REQUEST", { code: "NAME" });
            // Every way to create an account comes through here. Taking the invitation is one
            // statement, so of two people using it at once only one gets in.
            const token = ctx?.headers?.get(INVITATION_HEADER);
            const invitation = token ? await config.invitations.take(token) : undefined;
            if (!invitation) throw uninvited();
            return { data: { ...user, name, role: invitation.role } };
          },
          after: async (user) => config.onRegistered?.(toUser(user)),
        },
      },
    },
  });
  return {
    handler: (request) => auth.handler(request),
    async getUser(headers) {
      const session = await auth.api.getSession({ headers });
      if (!session) return undefined;
      return toUser(session.user);
    },
  };
}
