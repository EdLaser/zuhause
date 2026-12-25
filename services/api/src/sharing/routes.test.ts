import { beforeEach, describe, expect, test } from "bun:test";
import type { CatalogItem, Project, Sharing } from "@zuhause/core";
import { createApp } from "../app.ts";
import type { Auth } from "../auth/auth.ts";
import { memoryCatalogRepository } from "../catalog/repository.ts";
import { memoryImageRepository } from "../images/repository.ts";
import { memoryBlobStore } from "../images/store.ts";
import { memoryInvitationRepository } from "../invitations/repository.ts";
import { memoryPaletteRepository } from "../palettes/repository.ts";
import { memoryProjectRepository } from "../projects/repository.ts";

const auth: Auth = {
  handler: async () => new Response(null, { status: 404 }),
  async getUser(headers) {
    const id = headers.get("x-user");
    return id ? { id, name: id, email: `${id}@example.com`, role: "user" } : undefined;
  },
};

let app: ReturnType<typeof createApp>;
/** A request by a person ("" for someone without an account). */
const as = async (user: string, method: string, path: string, body?: unknown) =>
  app.request(`/api${path}`, {
    method,
    headers: { "content-type": "application/json", ...(user ? { "x-user": user } : {}) },
    ...(body instanceof Uint8Array
      ? { body: body as Uint8Array<ArrayBuffer> }
      : body
        ? { body: JSON.stringify(body) }
        : {}),
  });
const status = async (...args: Parameters<typeof as>) => (await as(...args)).status;
const read = async <T>(...args: Parameters<typeof as>) => (await (await as(...args)).json()) as T;

let project: Project;
const link = async (role: "viewer" | "editor", active = true) =>
  (await read<Sharing>("anna", "PUT", `/projects/${project.id}/sharing/link`, { role, active }))
    .links[role];

beforeEach(async () => {
  app = createApp({
    auth,
    webUrl: "http://localhost:3001",
    invitations: memoryInvitationRepository(),
    projects: memoryProjectRepository(),
    catalog: memoryCatalogRepository(),
    palettes: memoryPaletteRepository(),
    images: memoryImageRepository(memoryBlobStore()),
    fetchPage: async () => "",
  });
  project = await read("anna", "POST", "/projects", { name: "Gohlis" });
});

describe("access", () => {
  test("everything personal needs an account", async () => {
    expect(await status("", "GET", "/projects")).toBe(401);
    expect(await status("", "GET", `/projects/${project.id}`)).toBe(401);
    expect(await status("", "GET", "/catalog")).toBe(401);
    expect(await status("", "POST", "/projects", { name: "X" })).toBe(401);
    expect(await status("", "POST", "/imports", { url: "https://example.com" })).toBe(401);
  });

  test("other people's projects do not exist for you", async () => {
    const path = `/projects/${project.id}`;
    expect(await read<Project[]>("ben", "GET", "/projects")).toEqual([]);
    expect(await status("ben", "GET", path)).toBe(404);
    expect(await status("ben", "PATCH", path, { name: "Mine" })).toBe(404);
    expect(await status("ben", "DELETE", path)).toBe(404);
    expect(await status("ben", "GET", `${path}/sharing`)).toBe(404);
    expect(
      await status("ben", "PUT", `${path}/sharing/link`, { role: "editor", active: true }),
    ).toBe(404);
    expect(await status("ben", "DELETE", `${path}/members/me`)).toBe(404);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(await status("ben", "POST", `${path}/images`, png)).toBe(404);
    const { id } = await read<{ id: string }>("anna", "POST", `${path}/images`, png);
    expect(await status("ben", "GET", `${path}/images/${id}`)).toBe(404);
  });

  test("each person has a catalog of their own", async () => {
    const item = await read<CatalogItem>("anna", "POST", "/catalog", {
      name: "Sofa",
      dimensions: { width: 2000, depth: 900, height: 800 },
      source: { type: "manual" },
    });
    expect(await read<CatalogItem[]>("ben", "GET", "/catalog")).toEqual([]);
    expect(await status("ben", "PATCH", `/catalog/${item.id}`, { name: "Mine" })).toBe(404);
    expect(await status("ben", "DELETE", `/catalog/${item.id}`)).toBe(404);
    expect(await read<CatalogItem[]>("anna", "GET", "/catalog")).toHaveLength(1);
  });
});

describe("sharing", () => {
  test("a view link shows the project without an account, and nothing more", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const image = await read<{ id: string }>("anna", "POST", `/projects/${project.id}/images`, png);
    const token = await link("viewer");
    const shared = await read<Project>("", "GET", `/shared/${token}`);
    expect(shared).toMatchObject({ name: "Gohlis", role: "viewer" });
    expect(await status("", "GET", `/shared/${token}/images/${image.id}`)).toBe(200);
    expect(await status("ben", "POST", `/shared/${token}/join`)).toBe(404);
    expect(await status("ben", "GET", `/projects/${project.id}`)).toBe(404);
  });

  test("a link to plan together adds an editor, who cannot delete or share", async () => {
    const token = await link("editor");
    expect(await status("", "POST", `/shared/${token}/join`)).toBe(401);
    expect(await status("ben", "POST", `/shared/${token}/join`)).toBe(200);
    const path = `/projects/${project.id}`;
    expect(await read<Project>("ben", "GET", path)).toMatchObject({ role: "editor" });
    expect(await status("ben", "PATCH", path, { name: "Zusammen" })).toBe(200);
    expect((await read<Project[]>("ben", "GET", "/projects"))[0]!.name).toBe("Zusammen");
    expect(await status("ben", "DELETE", path)).toBe(403);
    expect(await status("ben", "GET", `${path}/sharing`)).toBe(403);
    expect(
      await status("ben", "PUT", `${path}/sharing/link`, { role: "viewer", active: true }),
    ).toBe(403);
    expect(await status("ben", "DELETE", `${path}/members/carl`)).toBe(403);

    expect((await read<Sharing>("anna", "GET", `${path}/sharing`)).members).toEqual([
      { id: "ben", name: "ben", email: "ben@example.com" },
    ]);
    expect(await status("anna", "DELETE", `${path}/members/ben`)).toBe(204);
    expect(await status("ben", "GET", path)).toBe(404);
  });

  test("the owner opening their own link stays the owner; members can leave", async () => {
    const token = await link("editor");
    await as("anna", "POST", `/shared/${token}/join`);
    expect((await read<Sharing>("anna", "GET", `/projects/${project.id}/sharing`)).members).toEqual(
      [],
    );
    await as("ben", "POST", `/shared/${token}/join`);
    expect(await status("ben", "DELETE", `/projects/${project.id}/members/me`)).toBe(204);
    expect(await read<Project[]>("ben", "GET", "/projects")).toEqual([]);
  });

  test("a link that was switched off stops working, also after switching on again", async () => {
    const old = await link("viewer");
    expect(await link("viewer")).toBe(old!);
    await link("viewer", false);
    expect(await status("", "GET", `/shared/${old}`)).toBe(404);
    expect(await link("viewer")).not.toBe(old);
    expect(await status("", "GET", `/shared/${old}`)).toBe(404);
  });
});

test("a change based on an outdated state is refused", async () => {
  const path = `/projects/${project.id}`;
  expect(project.revision).toBe(1);
  const first = await as("anna", "PATCH", path, { name: "A", revision: 1 });
  expect(((await first.json()) as Project).revision).toBe(2);
  expect(await status("anna", "PATCH", path, { name: "B", revision: 1 })).toBe(409);
  expect((await read<Project>("anna", "GET", path)).name).toBe("A");
  expect(await status("anna", "PATCH", path, { name: "B", revision: 2 })).toBe(200);
});
