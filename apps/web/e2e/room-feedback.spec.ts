import { API, expect, savedProject, test } from "./support/app.ts";

/** What the editor says and shows when a room is removed or a wall cannot move. */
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
const hall = {
  id: "hall",
  name: "Flur",
  outline: [
    { x: 8000, y: 0 },
    { x: 12000, y: 0 },
    { x: 12000, y: 2000 },
    { x: 10000, y: 2000 },
    { x: 10000, y: 4000 },
    { x: 8000, y: 4000 },
  ],
};
const sofa = {
  id: "sofa",
  name: "Sofa",
  category: "sofa",
  dimensions: { width: 2000, depth: 900, height: 800 },
  position: { x: 2000, y: 2000 },
  rotation: 0,
  source: { type: "manual" },
};
const door = {
  id: "door",
  kind: "door",
  room: "living",
  edge: 0,
  at: 3000,
  width: 900,
  height: 2010,
  sill: 0,
};
const plan = {
  rooms: [box("living", "Wohnzimmer", 0), box("kitchen", "Küche", 4000), hall],
  furniture: [sofa],
  openings: [door],
};

test.beforeEach(async ({ page, project }) => {
  const saved = await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  expect(saved.ok()).toBe(true);
});

test("removing a room says what stays and keeps the other colours", async ({ page, project }) => {
  await page.goto(`/projects/${project.id}?room=living`);
  const fill = (id: string) =>
    page.locator(`polygon.room[data-id=${id}]`).evaluate((el: SVGElement) => el.style.fill);
  const colours = [await fill("kitchen"), await fill("hall")];

  await page.getByRole("button", { name: "Raum entfernen" }).click();
  const message = page.getByRole("status").filter({ hasText: "ist entfernt" });
  await expect(message).toContainText("Wohnzimmer ist entfernt. Ein Möbelstück bleibt");
  expect([await fill("kitchen"), await fill("hall")]).toEqual(colours);
  expect((await savedProject(page, project.id)).plan.rooms).toHaveLength(2);
  await expect(message).toBeVisible();

  await page.getByRole("button", { name: "Raum zurückholen" }).click();
  await expect(page.getByRole("heading", { name: "Wohnzimmer", exact: true })).toBeVisible();
  await expect(message).toBeHidden();
  expect((await savedProject(page, project.id)).plan.rooms).toEqual(plan.rooms);
});

test("a wall that cannot be dragged further says why", async ({ page, project }) => {
  await page.goto(`/projects/${project.id}?room=living`);
  const grip = (await page.locator("[data-kind=wall][data-index='1'] .grip").boundingBox())!;
  const room = (await page.locator("polygon.room[data-id=living]").boundingBox())!;
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - room.width * 0.9, y, { steps: 10 });
  await expect(page.getByRole("alert")).toContainText("Eine Tür oder ein Fenster");
  await page.mouse.move(x - room.width * 0.05, y, { steps: 5 });
  await expect(page.getByRole("alert")).toBeHidden();
  await page.mouse.up();
});

test("the plan numbers the walls and shows which one moves", async ({ page, project }) => {
  await page.goto(`/projects/${project.id}?room=hall`);
  await expect(page.locator(".wall-grips .number")).toHaveText(["1", "2", "3", "4", "5", "6"]);
  const arrow = page.locator(".wall-grips .arrow");
  await expect(arrow).toHaveCount(0);
  await page.getByRole("spinbutton", { name: "Wand 1 des Raums in Zentimetern" }).focus();
  await expect(page.locator("[data-kind=wall][data-index='1'] .arrow")).toHaveCount(1);
  await expect(arrow).toHaveCount(1);
});
