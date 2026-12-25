import { createMiddleware } from "hono/factory";
import type { Auth, User } from "./auth.ts";

/** Routes behind `requireUser` read the signed-in person with `c.get("user")`. */
export interface UserEnv {
  Variables: { user: User };
}

/** Goes after `requireUser`. */
export const requireAdmin = createMiddleware<UserEnv>(async (c, next) => {
  if (c.get("user").role !== "admin") return c.json({ error: "Only admins can do this" }, 403);
  return next();
});

export const requireUser = (auth: Auth) =>
  createMiddleware<UserEnv>(async (c, next) => {
    const user = await auth.getUser(c.req.raw.headers);
    if (!user) return c.json({ error: "Not signed in" }, 401);
    c.set("user", user);
    return next();
  });
