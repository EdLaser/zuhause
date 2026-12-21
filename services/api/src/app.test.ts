import { describe, expect, test } from "bun:test";
import type { CatalogItem, ImportedProduct, Project } from "@zuhause/core";
import { createApp } from "./app.ts";
import { memoryCatalogRepository } from "./catalog/repository.ts";
import { PageFetchError } from "./imports/fetch-page.ts";
import { memoryProjectRepository } from "./projects/repository.ts";

const SHOP_PAGE = `<html><head><title>Sofa Lund</title></head><body><p>Maße (B x T x H): 228 x 95 x 84 cm</p></body></html>`;

const setup = () =>
  createApp({
    projects: memoryProjectRepository(),
    catalog: memoryCatalogRepository(),
    fetchPage: async (url) => {
      if (url.includes("intranet")) throw new PageFetchError("blocked");
      return SHOP_PAGE;
    },
  });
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
});
