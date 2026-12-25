import { describe, expect, test } from "bun:test";
import type { CatalogItem, ImportedProduct, Palette, Project } from "@zuhause/core";
import { createApp } from "./app.ts";
import type { Auth } from "./auth/auth.ts";
import { memoryCatalogRepository } from "./catalog/repository.ts";
import { memoryImageRepository } from "./images/repository.ts";
import { memoryBlobStore } from "./images/store.ts";
import { PageFetchError } from "./imports/fetch-page.ts";
import { memoryInvitationRepository } from "./invitations/repository.ts";
import { memoryPaletteRepository } from "./palettes/repository.ts";
import { memoryProjectRepository } from "./projects/repository.ts";

const SHOP_PAGE = `<html><head><title>Sofa Lund</title></head><body><p>Maße (B x T x H): 228 x 95 x 84 cm</p></body></html>`;

/** Stands in for the session cookie: whoever the `x-user` header names is signed in. */
const auth: Auth = {
  handler: async () => new Response(null, { status: 404 }),
  async getUser(headers) {
    const id = headers.get("x-user");
    return id ? { id, name: id, email: `${id}@example.com`, role: "user" } : undefined;
  },
};

/**
 * The app over in-memory storage; `blobs` is the object store, to check what is kept. Requests
 * come from "anna" unless `as` says otherwise (`null` for nobody).
 */
const setupWithStore = () => {
  const projects = memoryProjectRepository();
  const blobs = memoryBlobStore();
  const api = createApp({
    auth,
    webUrl: "http://localhost:3001",
    invitations: memoryInvitationRepository(),
    projects,
    catalog: memoryCatalogRepository(),
    palettes: memoryPaletteRepository(),
    images: memoryImageRepository(blobs),
    fetchPage: async (url) => {
      if (url.includes("intranet")) throw new PageFetchError("blocked");
      return SHOP_PAGE;
    },
  });
  const app = {
    request: (path: string, init: RequestInit = {}, as: string | null = "anna") =>
      Promise.resolve(
        api.request(path, {
          ...init,
          headers: { ...(init.headers as Record<string, string>), ...(as ? { "x-user": as } : {}) },
        }),
      ),
  };
  return { app, blobs };
};
const setup = () => setupWithStore().app;
const json = (body: unknown) => ({
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

describe("API", () => {
  test("GET /health", async () => {
    const res = await setup().request("/health");
    expect(await res.json()).toEqual({ status: "ok" });
  });

  test("project lifecycle", async () => {
    const app = setup();

    const created = await app.request("/api/projects", {
      method: "POST",
      ...json({ name: "Flat" }),
    });
    expect(created.status).toBe(201);
    const project = (await created.json()) as Project;
    expect(project.plan).toEqual({ rooms: [], furniture: [] });

    const room = {
      id: "r1",
      name: "Living room",
      outline: [
        { x: 0, y: 0 },
        { x: 4000, y: 0 },
        { x: 4000, y: 3000 },
      ],
    };
    const patched = await app.request(`/api/projects/${project.id}`, {
      method: "PATCH",
      ...json({ plan: { rooms: [room], furniture: [] } }),
    });
    expect(((await patched.json()) as Project).plan.rooms).toHaveLength(1);

    expect((await app.request("/api/projects")).status).toBe(200);
    expect((await app.request(`/api/projects/${project.id}`, { method: "DELETE" })).status).toBe(
      204,
    );
    expect((await app.request(`/api/projects/${project.id}`)).status).toBe(404);
  });

  test("rejects invalid input", async () => {
    const app = setup();
    expect(
      (await app.request("/api/projects", { method: "POST", ...json({ name: "" }) })).status,
    ).toBe(400);
    expect((await app.request("/api/projects", { method: "POST", body: "not json" })).status).toBe(
      400,
    );
    expect((await app.request("/api/projects/not-a-uuid")).status).toBe(404);
  });

  test("imports a product page", async () => {
    const res = await setup().request("/api/imports", {
      method: "POST",
      ...json({ url: "https://moebel.example/sofa-lund" }),
    });
    expect(res.status).toBe(200);
    const product = (await res.json()) as ImportedProduct;
    expect(product.name).toBe("Sofa Lund");
    expect(product.dimensions).toEqual({ width: 2280, depth: 950, height: 840 });
  });

  test("reports blocked or invalid import addresses", async () => {
    const app = setup();
    const blocked = await app.request("/api/imports", {
      method: "POST",
      ...json({ url: "https://intranet.example/" }),
    });
    expect(blocked.status).toBe(422);
    expect(await blocked.json()).toEqual({ error: "blocked" });
    expect(
      (await app.request("/api/imports", { method: "POST", ...json({ url: "file:///etc/hosts" }) }))
        .status,
    ).toBe(400);
  });

  test("catalog lifecycle", async () => {
    const app = setup();
    const created = await app.request("/api/catalog", {
      method: "POST",
      ...json({
        name: "Sofa Lund",
        dimensions: { width: 2280, depth: 950, height: 840 },
        source: { type: "shop", shop: "moebel.example", url: "https://moebel.example/sofa-lund" },
      }),
    });
    expect(created.status).toBe(201);
    const item = (await created.json()) as CatalogItem;
    expect(((await (await app.request("/api/catalog")).json()) as CatalogItem[]).length).toBe(1);
    expect(item.category).toBe("other");
    const patched = await app.request(`/api/catalog/${item.id}`, {
      method: "PATCH",
      ...json({ category: "seating", dimensions: { width: 2300, depth: 950, height: 840 } }),
    });
    expect(((await patched.json()) as CatalogItem).category).toBe("seating");
    expect(
      (
        await app.request(`/api/catalog/${item.id}`, {
          method: "PATCH",
          ...json({ category: "chairs" }),
        })
      ).status,
    ).toBe(400);
    expect((await app.request(`/api/catalog/${item.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await app.request(`/api/catalog/${item.id}`, { method: "DELETE" })).status).toBe(404);
    expect(
      (await app.request("/api/catalog", { method: "POST", ...json({ name: "Ohne Maße" }) }))
        .status,
    ).toBe(400);
  });

  test("a catalog piece keeps its colour until it is taken away", async () => {
    const app = setup();
    const created = await app.request("/api/catalog", {
      method: "POST",
      ...json({
        name: "Sofa",
        dimensions: { width: 2280, depth: 950, height: 840 },
        source: { type: "manual" },
        color: "#AA3322",
      }),
    });
    const item = (await created.json()) as CatalogItem;
    expect(item.color).toBe("#aa3322");
    const patch = async (body: unknown) =>
      (await (
        await app.request(`/api/catalog/${item.id}`, { method: "PATCH", ...json(body) })
      ).json()) as CatalogItem;
    expect((await patch({ name: "Couch" })).color).toBe("#aa3322");
    expect(await patch({ color: null })).not.toHaveProperty("color");
  });

  test("palettes: create, change, remove, and only one's own", async () => {
    const app = setup();
    const send = (method: string, path: string, body?: unknown, as?: string | null) =>
      app.request(`/api/palettes${path}`, { method, ...(body ? json(body) : {}) }, as);
    const created = await send("POST", "", { name: "Wohnen", colors: ["#AA3322"] });
    expect(created.status).toBe(201);
    const palette = (await created.json()) as Palette;
    expect(palette).toMatchObject({ name: "Wohnen", colors: ["#aa3322"] });
    expect((await send("POST", "", { name: "Leer", colors: [] })).status).toBe(400);

    const changed = await send("PATCH", `/${palette.id}`, { colors: ["#112233", "#aa3322"] });
    expect(await changed.json()).toMatchObject({
      name: "Wohnen",
      colors: ["#112233", "#aa3322"],
    });

    expect((await send("GET", "", undefined, null)).status).toBe(401);
    expect(await (await send("GET", "", undefined, "ben")).json()).toEqual([]);
    expect((await send("PATCH", `/${palette.id}`, { name: "Meins" }, "ben")).status).toBe(404);
    expect((await send("DELETE", `/${palette.id}`, undefined, "ben")).status).toBe(404);

    expect((await send("DELETE", `/${palette.id}`)).status).toBe(204);
    expect(await (await send("GET", "")).json()).toEqual([]);
  });

  test("floor plan images: upload, read back, reject other files", async () => {
    const { app, blobs } = setupWithStore();
    const project = (await (
      await app.request("/api/projects", { method: "POST", ...json({ name: "Scan" }) })
    ).json()) as Project;
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const upload = (body: string | Uint8Array<ArrayBuffer>, id = project.id) =>
      app.request(`/api/projects/${id}/images`, { method: "POST", body });

    const created = await upload(png);
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };

    const read = await app.request(`/api/projects/${project.id}/images/${id}`);
    expect(read.headers.get("content-type")).toBe("image/png");
    expect(read.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await read.arrayBuffer())).toEqual(png);

    // The type comes from the bytes: an SVG or HTML page is refused whatever it claims to be.
    expect((await upload("<svg onload=alert(1)>")).status).toBe(415);
    expect((await upload(png, crypto.randomUUID())).status).toBe(404);
    expect((await upload(new Uint8Array(13 * 1024 * 1024))).status).toBe(413);
    // Images are only found under their own project.
    const other = (await (
      await app.request("/api/projects", { method: "POST", ...json({ name: "Other" }) })
    ).json()) as Project;
    expect((await app.request(`/api/projects/${other.id}/images/${id}`)).status).toBe(404);

    // The bytes sit in object storage under the project, and go when the project is deleted.
    expect(blobs.keys()).toEqual([`projects/${project.id}/images/${id}`]);
    await app.request(`/api/projects/${project.id}`, { method: "DELETE" });
    expect(blobs.keys()).toEqual([]);
  });
});
