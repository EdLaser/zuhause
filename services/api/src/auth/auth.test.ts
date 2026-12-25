import { describe, expect, test } from "bun:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import type { AccountRole } from "@zuhause/core";
import { memoryInvitationRepository } from "../invitations/repository.ts";
import { createAuth, INVITATION_HEADER, type User } from "./auth.ts";

const WEB = "http://localhost:3001";

const setup = () => {
  const registered: User[] = [];
  const invitations = memoryInvitationRepository();
  const auth = createAuth({
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    secret: "a-secret-only-for-tests-0123456789abcdef",
    webUrl: WEB,
    invitations,
    onRegistered: async (user) => void registered.push(user),
  });
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    auth.handler(
      new Request(`${WEB}/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: WEB, ...headers },
        body: JSON.stringify(body),
      }),
    );
  /** Registers with a fresh invitation. */
  const signUp = async (body: unknown, role?: AccountRole) => {
    const { token } = await invitations.create("Test", role);
    return post("/sign-up/email", body, { [INVITATION_HEADER]: token });
  };
  return { auth, post, registered, invitations, signUp };
};
const anna = { name: "Anna", email: "anna@example.com", password: "ein langes Passwort" };
const cookieOf = (res: Response) => res.headers.getSetCookie()[0]!.split(";")[0]!;

describe("accounts", () => {
  test("register, stay signed in by cookie, sign out", async () => {
    const { auth, post, registered, signUp } = setup();
    const res = await signUp(anna);
    expect(res.status).toBe(200);
    expect(registered.map((u) => u.email)).toEqual([anna.email]);
    expect(res.headers.getSetCookie()[0]).toMatch(/HttpOnly.*SameSite=Lax/i);

    const cookie = cookieOf(res);
    expect(await auth.getUser(new Headers({ cookie }))).toMatchObject({ name: "Anna" });
    expect(await auth.getUser(new Headers())).toBeUndefined();

    await post("/sign-out", {}, { cookie });
    expect(await auth.getUser(new Headers({ cookie }))).toBeUndefined();
  });

  test("refuses a wrong password, a short one and a taken address", async () => {
    const { post, signUp } = setup();
    await signUp(anna);
    const signIn = (password: string) => post("/sign-in/email", { email: anna.email, password });
    expect((await signIn("falsches Passwort")).status).toBe(401);
    expect((await signIn(anna.password)).status).toBe(200);
    expect((await signUp(anna)).status).toBe(422);
    const short = await signUp({
      ...anna,
      email: "b@example.com",
      password: "kurz",
    });
    expect(short.status).toBe(400);
    const nameless = await signUp({ ...anna, email: "c@example.com", name: " " });
    expect(nameless.status).toBe(400);
  });

  test("other sites cannot act with someone's cookie", async () => {
    const { post, signUp } = setup();
    const cookie = cookieOf(await signUp(anna));
    const evil = await post("/sign-out", {}, { cookie, origin: "https://evil.example" });
    expect(evil.status).toBe(403);
  });

  test("needs an invitation, which works once", async () => {
    const { post, invitations, registered } = setup();
    const register = (body: unknown, token?: string) =>
      post("/sign-up/email", body, token ? { [INVITATION_HEADER]: token } : {});
    expect((await register(anna)).status).toBe(403);
    expect((await register(anna, "guessed")).status).toBe(403);

    const { token } = await invitations.create("Anna");
    // A mistake in the form does not use it up.
    expect((await register({ ...anna, password: "kurz" }, token)).status).toBe(400);
    expect((await register(anna, token)).status).toBe(200);
    expect((await register({ ...anna, email: "b@example.com" }, token)).status).toBe(403);

    // Two at the same moment: one gets in.
    const { token: shared } = await invitations.create("Two");
    const results = await Promise.all(
      ["c", "d"].map((n) => register({ ...anna, email: `${n}@example.com` }, shared)),
    );
    expect(results.map((r) => r.status).toSorted()).toEqual([200, 403]);
    expect(registered).toHaveLength(2);
  });

  test("the role comes from the invitation, never from the person", async () => {
    const { auth, post, signUp } = setup();
    const roleOf = async (cookie: string) => (await auth.getUser(new Headers({ cookie })))?.role;
    expect(await roleOf(cookieOf(await signUp(anna, "admin")))).toBe("admin");

    const claimed = await signUp({ ...anna, email: "b@example.com", role: "admin" });
    if (claimed.ok) expect(await roleOf(cookieOf(claimed))).toBe("user");
    const cookie = cookieOf(await signUp({ ...anna, email: "c@example.com" }));
    await post("/update-user", { role: "admin" }, { cookie });
    expect(await roleOf(cookie)).toBe("user");
  });
});
