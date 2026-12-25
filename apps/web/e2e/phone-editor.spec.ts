import type { Page } from "@playwright/test";
import { API, expect, savedProject, test } from "./support/app.ts";
import { fingers, openPhone, type Finger } from "./support/phone.ts";

/** The editor on phones: the plan has the screen, a bar at the thumb holds everything else. */
const box = (id: string, name: string, x: number) => ({
  id,
  name,
  outline: [
    { x, y: 0 },
    { x: x + 4000, y: 0 },
    { x: x + 4000, y: 4000 },
    { x, y: 4000 },
  ],
});
const plan = {
  rooms: [box("living", "Wohnzimmer", 0), box("kitchen", "Küche", 4000)],
  furniture: [
    {
      id: "table",
      name: "Tisch",
      dimensions: { width: 1600, depth: 800, height: 750 },
      position: { x: 2000, y: 2800 },
      rotation: 0,
      source: { type: "manual" },
    },
  ],
};

let page: Page;
test.beforeEach(async ({ browser, page: signedIn, project }) => {
  await signedIn.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  page = await openPhone(browser, signedIn);
});
test.afterEach(() => page.context().close());

/** A cell of the bar. */
const cell = (name: string | RegExp) =>
  page.locator(".phone-bar").getByRole("button", { name, exact: true });
const middle = async (selector: string): Promise<Finger> => {
  const at = (await page.locator(selector).first().boundingBox())!;
  return [at.x + at.width / 2, at.y + at.height / 2];
};
const tap = (at: Finger) => fingers(page, [at], [at]);
const panel = () => page.getByRole("complementary");
const furniture = async (id: string) =>
  (await savedProject(page, id)).plan.furniture as unknown as typeof plan.furniture;

test("the plan has the screen until something is asked for", async ({ project }) => {
  await page.goto(`/projects/${project.id}`);
  await expect(cell(/^Räume/)).toContainText("32,0 m²");
  await expect(cell(/^Möbel/)).toContainText("1 im Plan");
  await expect(panel()).toBeHidden();
  const stage = (await page.locator(".stage").boundingBox())!;
  expect(stage.height).toBeGreaterThan(page.viewportSize()!.height * 0.75);

  // A list covers the plan and goes once a room is chosen.
  await cell(/^Räume/).tap();
  await expect(page.getByRole("heading", { name: "Räume" })).toBeVisible();
  await panel()
    .getByRole("button", { name: /^Küche/ })
    .tap();
  await expect(panel()).toBeHidden();
  await expect(page.getByRole("heading", { name: "Küche" })).toBeVisible();
  await cell("Fertig").tap();
  await expect(cell(/^Räume/)).toBeVisible();
});

test("a tap selects, and only what is selected follows the finger", async ({ project }) => {
  await page.goto(`/projects/${project.id}`);
  const table = '[data-kind="furniture"][data-id="table"]';
  const at = await middle(table);

  // Swiping across the table moves the plan and selects nothing.
  await fingers(page, [at], [[at[0] + 40, at[1]]]);
  await expect.poll(async () => (await middle(table))[0]).toBeCloseTo(at[0] + 40, 0);
  await expect(cell("Drehen")).toBeHidden();

  await tap(await middle(table));
  await expect(page.getByRole("heading", { name: "Tisch" })).toBeVisible();
  await expect(page.locator(".phone-bar")).toContainText("Passt");
  const from = await middle(table);
  await fingers(page, [from], [[from[0], from[1] - 20]]);
  await expect
    .poll(async () => (await furniture(project.id))[0]!.position.y)
    .toBeLessThan(plan.furniture[0]!.position.y);

  await cell("Drehen").tap();
  await expect.poll(async () => (await furniture(project.id))[0]!.rotation).toBe(90);
  await cell("Mehr").tap();
  await panel().getByRole("button", { name: "Entfernen" }).tap();
  await expect.poll(async () => await furniture(project.id)).toEqual([]);

  // Rückgängig is in the top row, Wiederholen comes up once there is something to redo.
  await page.getByRole("button", { name: "Rückgängig" }).tap();
  await page.getByRole("button", { name: "Wiederholen" }).tap();
  await expect(page.getByRole("button", { name: "Wiederholen" })).toBeHidden();
});

test("tap a wall's length on the plan to type it", async ({ project }) => {
  await page.goto(`/projects/${project.id}?room=living`);
  await expect(page.getByRole("heading", { name: "Wohnzimmer" })).toBeVisible();
  await tap(await middle("[data-kind=length][data-index='1']"));
  const depth = page.getByRole("spinbutton", { name: "Tiefe des Raums in Zentimetern" });
  await expect(depth).toBeFocused();
  await expect(cell("Größe")).toHaveAttribute("aria-expanded", "true");
  // The controls leave the whole room in sight.
  await expect(page.locator("polygon.room[data-id=living]")).toBeInViewport({ ratio: 1 });
  await depth.fill("450");
  await depth.press("Enter");
  await expect
    .poll(async () => (await savedProject(page, project.id)).plan.rooms[0]!.outline[2]!.y)
    .toBe(4500);
});

test("add a piece and set a door from the bar", async ({ project }) => {
  await page.goto(`/projects/${project.id}?room=living`);
  await cell("Möbel").tap();
  await expect(panel().getByRole("button", { name: "Tisch" })).toBeVisible();
  await panel().getByRole("button", { name: "Möbel hinzufügen" }).tap();
  await panel()
    .getByRole("button", { name: /^Sessel/ })
    .tap();
  await expect(panel()).toBeHidden();
  await expect(page.getByRole("heading", { name: "Sessel" })).toBeVisible();
  await expect.poll(async () => await furniture(project.id)).toHaveLength(2);
  await cell("Fertig").tap();

  await cell(/^Türen/).tap();
  await panel()
    .getByRole("button", { name: /^Schmale Tür/ })
    .tap();
  const room = (await page.locator("polygon.room[data-id=living]").boundingBox())!;
  await tap([room.x + room.width / 2, room.y]);
  await expect(page.getByRole("heading", { name: "Tür" })).toBeVisible();
  await expect(cell("Anschlag")).toBeVisible();
  const { openings } = (await savedProject(page, project.id)).plan as unknown as {
    openings: { width: number }[];
  };
  expect(openings.map((o) => o.width)).toEqual([735]);
});

test("removing a room offers it back in the bar", async ({ project }) => {
  await page.goto(`/projects/${project.id}?room=living`);
  await cell("Entfernen").tap();
  await expect(page.getByRole("status").filter({ hasText: "ist entfernt" })).toContainText(
    "Wohnzimmer ist entfernt. Ein Möbelstück bleibt.",
  );
  await expect(cell(/^Möbel/)).toContainText("1 passt nicht");
  await cell("Zurückholen").tap();
  await expect(page.getByRole("heading", { name: "Wohnzimmer" })).toBeVisible();
});

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [667, 375],
  [844, 390],
] as const)
  test(`everything fits at ${width} × ${height}`, async ({ project }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/projects/${project.id}?room=living&view=3d`);
    for (const name of ["Größe", "Möbel", "Stil", "Name", "Entfernen"])
      await expect(cell(name)).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole("button", { name: "Teilen" })).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole("button", { name: "Einpassen" })).toBeInViewport({ ratio: 0.99 });
    for (const button of await page.locator(".phone-bar button").all()) {
      const size = (await button.boundingBox())!;
      expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(43.9);
      expect(await button.evaluate((b) => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });

test("a floor plan to trace is in full view while it is measured", async ({ project }) => {
  await page.goto(`/projects/${project.id}`);
  await cell(/^Räume/).tap();
  const chooser = page.waitForEvent("filechooser");
  await panel().getByRole("button", { name: "Grundriss hochladen" }).tap();
  await (await chooser).setFiles(new URL("fixtures/floor-plan.png", import.meta.url).pathname);
  await page.getByRole("button", { name: "Als Vorlage nehmen" }).tap();

  const template = page.locator("image.underlay");
  await expect(page.getByText("Tipp den Anfang einer Strecke an")).toBeVisible();
  await expect(template).toBeVisible();
  // Nothing lies over it: neither the panel below nor the hint above.
  await expect(async () => {
    const [image, below, hint] = await Promise.all(
      [template, panel(), page.locator(".hint")].map(async (l) => (await l.boundingBox())!),
    );
    expect(image!.y).toBeGreaterThanOrEqual(hint!.y + hint!.height);
    expect(image!.y + image!.height).toBeLessThanOrEqual(below!.y);
  }).toPass();
});

test("on a tablet the panel stays beside the plan", async ({ project }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(`/projects/${project.id}?room=living`);
  await expect(panel()).toBeVisible();
  await expect(page.getByRole("button", { name: "Teilen" })).toBeInViewport({ ratio: 0.99 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
});
