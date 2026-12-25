import { API, expect, test } from "./support/app.ts";

const plan = {
  rooms: [
    {
      id: "living",
      name: "Wohnzimmer",
      outline: [
        { x: 0, y: 0 },
        { x: 5000, y: 0 },
        { x: 5000, y: 4000 },
        { x: 0, y: 4000 },
      ],
    },
    {
      id: "bath",
      name: "Bad",
      outline: [
        { x: 5000, y: 0 },
        { x: 7000, y: 0 },
        { x: 7000, y: 2500 },
        { x: 5000, y: 2500 },
      ],
    },
  ],
  furniture: [
    {
      id: "shelf",
      name: "Regal",
      dimensions: { width: 900, depth: 900, height: 2000 },
      position: { x: 2500, y: 2000 },
      rotation: 0,
      source: { type: "manual" },
    },
  ],
};

test("stand in a room and look around", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}`);
  await page.getByRole("button", { name: "Rundgang" }).click();
  // The tour starts in the largest room, looking at its middle, where the shelf stands.
  const view = page.getByRole("application", { name: "Rundgang, Wohnzimmer" });
  await expect(view).toBeVisible();
  await view.click();
  const shelf = page.getByRole("heading", { name: "Regal", level: 2 });
  await expect(shelf).toBeVisible();

  // Turned away from it, a click in the middle meets only the wall.
  await page.keyboard.press("Escape");
  await expect(shelf).toBeHidden();
  for (let i = 0; i < 12; i++) await view.press("ArrowRight");
  await view.click();
  await expect(shelf).toBeHidden();

  // Dragged back by about the same angle, the shelf is in the middle again.
  const box = (await view.boundingBox())!;
  const [x, y] = [box.x + box.width * 0.1, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + (box.height * 90) / 65, y, { steps: 5 });
  await page.mouse.up();
  await view.click();
  await expect(shelf).toBeVisible();
});

test("a link opens the tour in a given room", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}?view=tour&room=bath`);
  await expect(page.getByRole("application", { name: "Rundgang, Bad" })).toBeVisible();
});
