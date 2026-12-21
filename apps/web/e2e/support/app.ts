import { test as base, expect, type Page } from "@playwright/test";

/** The API the web app talks to, for setting up and cleaning up test data directly. */
export const API = "http://localhost:3000/api";

interface Project {
  id: string;
  name: string;
  plan: {
    rooms: { name: string; outline: { x: number; y: number }[] }[];
    furniture: { name: string }[];
    underlay?: { mmPerPx: number; calibrated: boolean };
  };
}

/**
 * Tests get a fresh project of their own (`project`), deleted again afterwards together with
 * its uploaded images, so tests run in parallel and leave no data behind.
 */
export const test = base.extend<{ project: Project }>({
  project: async ({ request }, use, info) => {
    const res = await request.post(`${API}/projects`, {
      data: { name: `E2E ${info.title}`.slice(0, 200) },
    });
    const project = (await res.json()) as Project;
    await use(project);
    await request.delete(`${API}/projects/${project.id}`);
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
