import { API, clickCanvas, expect, savedProject, test } from "./support/app.ts";

const plan = {
  rooms: [
    {
      id: "room",
      name: "Wohnzimmer",
      outline: [
        { x: 0, y: 0 },
        { x: 5000, y: 0 },
        { x: 5000, y: 4000 },
        { x: 0, y: 4000 },
      ],
    },
  ],
  furniture: [
    {
      id: "shelf",
      name: "Regal",
      dimensions: { width: 800, depth: 400, height: 1800 },
      position: { x: 2500, y: 600 },
      rotation: 0,
      source: { type: "manual" },
    },
  ],
};

test("put a door and a window into the walls", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}`);
  const canvas = page.getByRole("application", { name: "Grundriss" });
  const openings = page.locator("[data-kind=opening]");

  await page.getByRole("button", { name: "Tür, Fenster" }).click();
  // The middle of the room is no wall.
  await clickCanvas(page, 0.5, 0.5);
  await expect(page.getByText("Hier passt nichts hin")).toBeVisible();

  // Click on the walls themselves, wherever the plan was fitted to.
  const walls = (await canvas.locator("polygon.room").boundingBox())!;
  await page.mouse.click(walls.x + walls.width / 2, walls.y);
  await expect(openings).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Tür", exact: true })).toBeVisible();

  await page.getByRole("button", { name: /^Fenster\s*120/ }).click();
  await page.mouse.click(walls.x, walls.y + walls.height / 2);
  await expect(openings).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "Fenster", exact: true })).toBeVisible();

  // A sill that would push the window through the ceiling is refused.
  const sill = page.getByRole("spinbutton", { name: "Brüstungshöhe in Zentimetern" });
  await sill.fill("150");
  await sill.press("Tab");
  await expect(page.getByRole("alert")).toContainText("über der Raumhöhe");

  // The shelf stands where the door opens; opened to the outside it is fine.
  await page.keyboard.press("Escape");
  const status = page.getByRole("row", { name: /Regal/ });
  await expect(status).toContainText("Vor der Tür");
  await page.getByRole("button", { name: "Auswählen" }).click();
  await openings.first().locator(".gap").click();
  await page.getByRole("button", { name: "Zur anderen Seite öffnen" }).click();
  await expect(status).toContainText("Passt");

  const saved = await savedProject(page, project.id);
  expect(saved.plan).toMatchObject({
    openings: [
      { kind: "door", edge: 0, swing: "out" },
      { kind: "window", edge: 3, sill: 900 },
    ],
  });

  await page.getByRole("button", { name: "3D", exact: true }).click();
  await expect(page.getByRole("application", { name: "3D-Ansicht" })).toBeVisible();
  await page.keyboard.press("Delete");
  expect((await savedProject(page, project.id)).plan).toMatchObject({
    openings: [{ kind: "window" }],
  });
});
