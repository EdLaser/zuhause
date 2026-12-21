import { describe, expect, test } from "bun:test";
import type { Project } from "@zuhause/core";
import { createApp } from "./app.ts";
import { memoryProjectRepository } from "./projects/repository.ts";

const setup = () => createApp({ projects: memoryProjectRepository() });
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
});
