import { describe, expect, spyOn, test } from "bun:test";
import type { Invitation, Person } from "@zuhause/core";
import { createApp } from "../app.ts";
import { memoryCatalogRepository } from "../catalog/repository.ts";
import { memoryImageRepository } from "../images/repository.ts";
import { memoryBlobStore } from "../images/store.ts";
import { memoryPaletteRepository } from "../palettes/repository.ts";
import { memoryProjectRepository } from "../projects/repository.ts";
import { inviteFirstAdmin } from "./first-admin.ts";
import { memoryInvitationRepository } from "./repository.ts";

const setup = () => {
  const app = createApp({
    auth: {
      handler: async () => new Response(null, { status: 404 }),
      async getUser(headers) {
        const id = headers.get("x-user");
        if (!id) return undefined;
        return { id, name: id, email: `${id}@example.com`, role: id === "admin" ? id : "user" };
      },
    },
    webUrl: "http://localhost:3001",
    invitations: memoryInvitationRepository(),
    projects: memoryProjectRepository(),
    catalog: memoryCatalogRepository(),
    palettes: memoryPaletteRepository(),
    images: memoryImageRepository(memoryBlobStore()),
    fetchPage: async () => "",
  });
  return async (user: string, method: string, path: string, body?: unknown) =>
    app.request(`/api${path}`, {
      method,
      headers: { "content-type": "application/json", ...(user ? { "x-user": user } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
};

describe("invitations", () => {
  test("only admins see and manage them", async () => {
    const request = setup();
    const statuses = (user: string) =>
      Promise.all(
        [
          request(user, "GET", "/admin/people"),
          request(user, "GET", "/admin/invitations"),
          request(user, "POST", "/admin/invitations", { note: "Me" }),
          request(user, "DELETE", `/admin/invitations/${crypto.randomUUID()}`),
        ].map(async (r) => (await r).status),
      );
    expect(await statuses("")).toEqual([401, 401, 401, 401]);
    expect(await statuses("ben")).toEqual([403, 403, 403, 403]);
    expect(await statuses("admin")).toEqual([200, 200, 201, 404]);
  });

  test("create, check and withdraw", async () => {
    const request = setup();
    expect((await request("admin", "POST", "/admin/invitations", { note: " " })).status).toBe(400);
    const res = await request("admin", "POST", "/admin/invitations", { note: "Ben" });
    const { id, token } = (await res.json()) as Invitation;
    const check = async () => (await request("", "GET", `/invitations/${token}`)).status;
    expect(await check()).toBe(200);
    expect((await request("admin", "DELETE", `/admin/invitations/${id}`)).status).toBe(204);
    expect(await check()).toBe(404);
  });
});

test("a server without an admin prints a link, one with an admin does not", async () => {
  const log = spyOn(console, "info").mockImplementation(() => {});
  try {
    const fresh = memoryInvitationRepository();
    await inviteFirstAdmin(fresh, "https://zuhause.example");
    const [first] = await fresh.open();
    expect(log.mock.calls[0]![0]).toContain(`https://zuhause.example/invite/${first!.token}`);
    expect((await fresh.find(first!.token))?.role).toBe("admin");
    // A restart replaces the link instead of adding another.
    await inviteFirstAdmin(fresh, "https://zuhause.example");
    expect(await fresh.open()).toHaveLength(1);
    expect(await fresh.find(first!.token)).toBeUndefined();

    log.mockClear();
    const admin: Person = { id: "1", name: "A", email: "a@b.de", role: "admin", createdAt: "" };
    const running = memoryInvitationRepository([admin]);
    await inviteFirstAdmin(running, "https://zuhause.example");
    expect(log).not.toHaveBeenCalled();
    expect(await running.open()).toEqual([]);
  } finally {
    log.mockRestore();
  }
});
