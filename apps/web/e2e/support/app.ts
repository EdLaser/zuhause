import { execFileSync } from "node:child_process";
import { test as base, expect, type APIRequestContext, type Page } from "@playwright/test";

/** The API the web app talks to, for setting up and cleaning up test data directly. */
export const API = "http://localhost:3000/api";
const WEB = "http://localhost:3001";

interface Account {
  name: string;
  email: string;
  password: string;
}

interface Project {
  id: string;
  name: string;
  plan: {
    rooms: { name: string; outline: { x: number; y: number }[] }[];
    furniture: { name: string }[];
    underlay?: { mmPerPx: number; calibrated: boolean };
  };
}

/** A fresh link to create an account with, as someone with access to the server gets it. */
export function invitationLink(role: "admin" | "user" = "user"): string {
  const cwd = new URL("../../../../services/api/", import.meta.url).pathname;
  const args = ["src/invite.ts", ...(role === "admin" ? ["--admin"] : [])];
  return execFileSync("bun", args, { cwd, encoding: "utf8" }).trim();
}

/** Registers someone new; the browser context of `request` is signed in as them afterwards. */
export async function register(
  request: APIRequestContext,
  name: string,
  role: "admin" | "user" = "user",
): Promise<Account> {
  const account = {
    name,
    email: `e2e-${crypto.randomUUID()}@example.com`,
    password: "nur-fuer-die-tests",
  };
  const res = await request.post(`${WEB}/api/auth/sign-up/email`, {
    data: account,
    headers: { origin: WEB, "x-invitation": invitationLink(role).split("/").at(-1)! },
  });
  expect(res.ok()).toBe(true);
  return account;
}

export async function signIn(request: APIRequestContext, { email, password }: Account) {
  const res = await request.post(`${WEB}/api/auth/sign-in/email`, {
    data: { email, password },
    headers: { origin: WEB },
  });
  expect(res.ok()).toBe(true);
}

/** Deletes the account signed in on `request` with everything it owns. */
export async function removeAccount(request: APIRequestContext, { password }: Account) {
  const res = await request.post(`${WEB}/api/auth/delete-user`, {
    data: { password },
    headers: { origin: WEB },
  });
  expect(res.ok()).toBe(true);
}

/**
 * Tests are signed in with an account of their own (`account`), deleted again afterwards with
 * everything it owns, so they run in parallel and leave no data behind. `project` is a fresh
 * project of that account (`account` is always set up first).
 */
export const test = base.extend<{ account: Account; project: Project }>({
  account: [
    async ({ context }, use) => {
      const account = await register(context.request, "Anna");
      await use(account);
      await removeAccount(context.request, account);
    },
    { auto: true },
  ],
  project: async ({ context }, use, info) => {
    const res = await context.request.post(`${API}/projects`, {
      data: { name: `E2E ${info.title}`.slice(0, 200) },
    });
    const project = (await res.json()) as Project;
    await use(project);
  },
});
export { expect };

/** The stored project, once the editor's autosave has caught up. */
export async function savedProject(page: Page, id: string): Promise<Project> {
  // Exactly "Gespeichert": "Ungespeichert" contains it too.
  await expect(page.getByRole("status").filter({ hasText: /^Gespeichert$/ })).toBeVisible();
  const res = await page.request.get(`${API}/projects/${id}`);
  return (await res.json()) as Project;
}

/** Clicks the plan canvas at a point given as a fraction of its size. */
export async function clickCanvas(page: Page, fx: number, fy: number) {
  const box = (await page.getByRole("application", { name: "Grundriss" }).boundingBox())!;
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
}

/** Room area in m², from its outline in millimetres. */
export function areaM2(outline: { x: number; y: number }[]) {
  let sum = 0;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    sum += a.x * b.y - b.x * a.y;
  });
  return Math.abs(sum) / 2 / 1e6;
}
