import { MIN_PASSWORD_LENGTH } from "@zuhause/core";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError } from "better-auth/api";

export interface User {
  id: string;
  name: string;
  email: string;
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
  onRegistered?: (user: User) => Promise<void>;
  /** Runs before an account and everything it owns is deleted. */
  beforeDelete?: (user: User) => Promise<void>;
}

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
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => config.beforeDelete?.(user),
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const name = user.name.trim();
            if (!name || name.length > 100) throw new APIError("BAD_REQUEST", { code: "NAME" });
            return { data: { ...user, name } };
          },
          after: async (user) => config.onRegistered?.(user),
        },
      },
    },
  });
  return {
    handler: (request) => auth.handler(request),
    async getUser(headers) {
      const session = await auth.api.getSession({ headers });
      if (!session) return undefined;
      const { id, name, email } = session.user;
      return { id, name, email };
    },
  };
}
