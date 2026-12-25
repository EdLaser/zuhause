import type { Page } from "@playwright/test";
import { API, expect, savedProject, test } from "./support/app.ts";

const box = (id: string, name: string, x: number, y: number, w: number, d: number) => ({
  id,
  name,
  outline: [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + d },
    { x, y: y + d },
  ],
});
const living = box("living", "Wohnzimmer", 0, 0, 5000, 4000);
const kitchen = box("kitchen", "Küche", 5000, 0, 3000, 4000);
const door = {
  id: "door",
  kind: "door",
  room: "living",
  edge: 0,
  at: 2300,
  width: 900,
  height: 2010,
  sill: 0,
};
const plan = { rooms: [living, kitchen], furniture: [], openings: [door] };

const size = (page: Page, side: string) =>
  page.getByRole("spinbutton", { name: `${side} des Raums in Zentimetern` });
async function enter(page: Page, side: string, cm: string) {
  await size(page, side).fill(cm);
  await size(page, side).press("Tab");
}

test("change a room's size by typing it", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}?room=living`);
  await expect(size(page, "Breite")).toHaveValue("500");
  await expect(size(page, "Tiefe")).toHaveValue("400");

  // The kitchen behind the wall gives way.
  await enter(page, "Breite", "523.5");
  expect((await savedProject(page, project.id)).plan.rooms).toEqual([
    box("living", "Wohnzimmer", 0, 0, 5235, 4000),
    box("kitchen", "Küche", 5235, 0, 2765, 4000),
  ]);

  // It keeps its size when asked to.
  await page.getByRole("checkbox", { name: "Nachbarräume mit anpassen" }).click();
  await enter(page, "Breite", "480");
  await enter(page, "Tiefe", "450");
  expect((await savedProject(page, project.id)).plan.rooms).toEqual([
    box("living", "Wohnzimmer", 0, 0, 4800, 4500),
    box("kitchen", "Küche", 5235, 0, 2765, 4000),
  ]);

  // The door needs its 90 cm: the change is refused and the field shows the real width again.
  await enter(page, "Breite", "60");
  await expect(page.getByRole("alert")).toContainText("Eine Tür oder ein Fenster");
  await expect(size(page, "Breite")).toHaveValue("480");

  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(size(page, "Tiefe")).toHaveValue("400");
  await expect(page.getByRole("alert")).toBeHidden();
});

test("change a room's size by dragging a wall", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}?room=living`);
  await expect(size(page, "Breite")).toHaveValue("500");

  // The left wall, by its grip; the door stays where it is in the apartment.
  const grip = (await page.locator("[data-kind=wall][data-index='3'] .grip").boundingBox())!;
  const room = (await page.locator("polygon.room[data-id=living]").boundingBox())!;
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + room.width / 20, y, { steps: 3 });
  await page.mouse.move(x + room.width / 10, y, { steps: 3 });
  await page.mouse.up();
  const { rooms, openings } = (await savedProject(page, project.id)).plan as unknown as typeof plan;
  const left = rooms[0]!.outline[0]!.x;
  expect(Math.abs(left - 500)).toBeLessThanOrEqual(20);
  expect(left % 10).toBe(0);
  expect(rooms).toEqual([box("living", "Wohnzimmer", left, 0, 5000 - left, 4000), kitchen]);
  expect(openings[0]!.at).toBe(2300 - left);

  // A door in the middle of a wall does not cover its grip.
  const gap = (await page.locator("[data-kind=opening] .gap").boundingBox())!;
  const top = (await page.locator("[data-kind=wall][data-index='0'] .grip").boundingBox())!;
  expect(top.x > gap.x + gap.width || top.x + top.width < gap.x).toBe(true);

  // One drag is one step to undo.
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(size(page, "Breite")).toHaveValue("500");
  expect((await savedProject(page, project.id)).plan).toEqual(plan);
});

test("change single walls of a room that is no rectangle", async ({ page, project }) => {
  const outline = [
    [0, 0],
    [4000, 0],
    [4000, 2000],
    [2000, 2000],
    [2000, 3000],
    [0, 3000],
  ].map(([x, y]) => ({ x, y }));
  const rooms = [{ id: "l", name: "Flur", outline }];
  await page.request.patch(`${API}/projects/${project.id}`, {
    data: { plan: { rooms, furniture: [] } },
  });
  await page.goto(`/projects/${project.id}?room=l`);
  await size(page, "Wand 2").focus();
  await expect(page.locator("[data-kind=wall][data-index='1'] .marked")).toHaveCount(1);
  await enter(page, "Wand 2", "230");
  const saved = await savedProject(page, project.id);
  expect(saved.plan.rooms[0]!.outline.map((p) => p.y)).toEqual([0, 0, 2300, 2300, 3000, 3000]);
});

test("type a room's lengths by keyboard", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}?room=living`);
  await expect(size(page, "Breite")).toHaveValue("500");
  await expect(page.getByRole("button", { name: "Breite vergrößern" })).toBeVisible();

  // Half centimetres are fine, although − and + go in whole ones.
  await size(page, "Breite").fill("523.5");
  await size(page, "Breite").press("Enter");
  await expect(size(page, "Breite")).toBeFocused();
  await expect(size(page, "Breite")).not.toHaveAttribute("aria-invalid");
  expect((await savedProject(page, project.id)).plan.rooms[0]!.outline[1]!.x).toBe(5235);
  await page.keyboard.press("Tab");
  await expect(size(page, "Tiefe")).toBeFocused();

  // Refused or left empty, the field shows the real length and keeps the focus.
  await size(page, "Breite").fill("60");
  await size(page, "Breite").press("Enter");
  await expect(page.getByRole("alert")).toContainText("Eine Tür oder ein Fenster");
  await expect(size(page, "Breite")).toHaveValue("523.5");
  await expect(size(page, "Breite")).toBeFocused();
  await size(page, "Breite").fill("");
  await size(page, "Breite").press("Enter");
  await expect(size(page, "Breite")).toHaveValue("523.5");
});

test("rename a room", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}?room=living`);
  const name = page.getByRole("textbox", { name: "Name", exact: true }).first();
  await name.fill("   ");
  await name.press("Enter");
  await expect(name).toHaveValue("Wohnzimmer");

  // Longer than a plan can hold: the name is cut instead of the plan no longer saving.
  await name.fill("");
  await name.pressSequentially("a".repeat(105));
  await name.press("Enter");
  await expect(page.getByRole("heading", { name: "a".repeat(100), exact: true })).toBeVisible();
  expect((await savedProject(page, project.id)).plan.rooms[0]!.name).toBe("a".repeat(100));
});
