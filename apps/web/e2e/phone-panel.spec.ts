import type { Page } from "@playwright/test";
import { API, expect, savedProject, test } from "./support/app.ts";
import { fingers, openPhone } from "./support/phone.ts";

/** The panel, the room bar and the toolbar on phones. */
const NAMES = ["Wohnzimmer", "Küche", "Flur", "Schlafzimmer", "Arbeitszimmer"];
const plan = {
  rooms: NAMES.map((name, i) => ({
    id: `room-${i}`,
    name,
    outline: [
      { x: i * 3000, y: 0 },
      { x: i * 3000 + 3000, y: 0 },
      { x: i * 3000 + 3000, y: 4000 },
      { x: i * 3000, y: 4000 },
    ],
  })),
  furniture: [],
};

let page: Page;
test.beforeEach(async ({ browser, page: signedIn, project }) => {
  await signedIn.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  page = await openPhone(browser, signedIn);
});
test.afterEach(() => page.context().close());

const top = async (name: string, role: "button" | "spinbutton" | "textbox") =>
  (await page.getByRole(role, { name, exact: true }).first().boundingBox())!.y;

test("a room's sizes come first, removing it last", async ({ project }) => {
  await page.goto(`/projects/${project.id}?room=room-4`);
  const width = await top("Breite des Raums in Zentimetern", "spinbutton");
  const name = await top("Name", "textbox");
  expect(width).toBeLessThan(name);
  expect(name).toBeLessThan(await top("Raum entfernen", "button"));
  await expect(page.getByRole("button", { name: "Raum einpassen" })).toBeHidden();

  // The last room's button has come into view.
  await expect(
    page.getByRole("navigation", { name: "Räume" }).getByRole("button", { name: "Arbeitszimmer" }),
  ).toBeInViewport({ ratio: 0.99 });
});

test("give the panel more or less room", async ({ project }) => {
  await page.goto(`/projects/${project.id}?room=room-0`);
  const height = async () => (await page.locator(".sidebar").boundingBox())!.height;
  const half = await height();
  await page.getByRole("button", { name: "Bereich vergrößern" }).tap();
  await expect.poll(height).toBeGreaterThan(half * 1.5);
  const handle = page.getByRole("button", { name: "Bereich auf halbe Höhe" });
  await handle.tap();
  await expect.poll(height).toBeCloseTo(half, 0);

  const box = (await page.getByRole("button", { name: "Bereich vergrößern" }).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await fingers(page, [[x, y]], [[x, y + 200]]);
  await expect.poll(height).toBe(96);
  await expect(page.getByRole("heading", { name: "Wohnzimmer", exact: true })).toBeInViewport();
});

test("redo on a phone after an undo", async ({ project }) => {
  await page.goto(`/projects/${project.id}?room=room-0`);
  const redo = page.getByRole("button", { name: "Wiederholen" });
  await expect(redo).toBeHidden();
  await page.getByRole("button", { name: "Raum entfernen" }).tap();
  await page.getByRole("button", { name: "Rückgängig" }).tap();
  await redo.tap();
  await expect(redo).toBeHidden();
  expect((await savedProject(page, project.id)).plan.rooms).toHaveLength(4);
});

for (const [width, height] of [
  [844, 390],
  [667, 375],
  [768, 1024],
] as const)
  test(`everything fits at ${width} × ${height}`, async ({ project }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/projects/${project.id}?room=room-0`);
    await expect(page.getByRole("button", { name: "Teilen" })).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole("button", { name: "Rückgängig" })).toBeInViewport({ ratio: 0.99 });
    await expect(
      page.getByRole("spinbutton", { name: "Breite des Raums in Zentimetern" }),
    ).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
