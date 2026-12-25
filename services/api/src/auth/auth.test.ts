import { describe, expect, test } from "bun:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createAuth, type User } from "./auth.ts";

const WEB = "http://localhost:3001";

const setup = () => {
  const registered: User[] = [];
  const auth = createAuth({
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    secret: "a-secret-only-for-tests-0123456789abcdef",
    webUrl: WEB,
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
  return { auth, post, registered };
};
const anna = { name: "Anna", email: "anna@example.com", password: "ein langes Passwort" };
const cookieOf = (res: Response) => res.headers.getSetCookie()[0]!.split(";")[0]!;

describe("accounts", () => {
  test("register, stay signed in by cookie, sign out", async () => {
    const { auth, post, registered } = setup();
    const res = await post("/sign-up/email", anna);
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
    const { post } = setup();
    await post("/sign-up/email", anna);
    const signIn = (password: string) => post("/sign-in/email", { email: anna.email, password });
    expect((await signIn("falsches Passwort")).status).toBe(401);
    expect((await signIn(anna.password)).status).toBe(200);
    expect((await post("/sign-up/email", anna)).status).toBe(422);
    const short = await post("/sign-up/email", {
      ...anna,
      email: "b@example.com",
      password: "kurz",
    });
    expect(short.status).toBe(400);
    const nameless = await post("/sign-up/email", { ...anna, email: "c@example.com", name: " " });
    expect(nameless.status).toBe(400);
  });

  test("other sites cannot act with someone's cookie", async () => {
    const { post } = setup();
    const cookie = cookieOf(await post("/sign-up/email", anna));
    const evil = await post("/sign-out", {}, { cookie, origin: "https://evil.example" });
    expect(evil.status).toBe(403);
  });
});
