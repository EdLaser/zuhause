import { API, expect, savedProject, test } from "./support/app.ts";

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
      id: "sofa",
      name: "Sofa",
      dimensions: { width: 2200, depth: 950, height: 850 },
      position: { x: 2500, y: 2000 },
      rotation: 0,
      source: { type: "manual" },
    },
  ],
};

test("see the plan in 3D, change its look and compare styles", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}`);
  await page.getByRole("button", { name: "3D", exact: true }).click();
  const scene = page.getByRole("application", { name: "3D-Ansicht" });
  await expect(scene).toBeVisible();
  await expect(page.getByText("WebGL fehlt")).toBeHidden();

  // Seen from above, the sofa stands in the middle of the view: a click selects it.
  await page.getByRole("button", { name: "Von oben" }).click();
  await scene.click();
  await expect(page.getByRole("heading", { name: "Sofa", level: 2 })).toBeVisible();

  await page.getByRole("button", { name: "Nordisch" }).click();
  await page.getByRole("combobox", { name: "Material" }).click();
  await page.getByRole("option", { name: "Leder, cognac" }).click();
  await page.getByRole("combobox", { name: "Boden" }).click();
  await page.getByRole("option", { name: "Beton" }).click();

  // The compared style is only shown until it is taken over.
  await page.getByRole("combobox", { name: "Vergleichen mit" }).click();
  await page.getByRole("option", { name: "Klassisch" }).click();
  expect((await savedProject(page, project.id)).plan).toMatchObject({
    style: "nordic",
    rooms: [{ floor: "concrete" }],
    furniture: [{ finish: "cognac-leather" }],
  });
  await page.getByRole("button", { name: "„Klassisch“ übernehmen" }).click();
  await expect(page.getByRole("button", { name: "Klassisch", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect((await savedProject(page, project.id)).plan).toMatchObject({ style: "classic" });

  // Drawing belongs to the 2D plan.
  await page.getByRole("button", { name: "Raum zeichnen" }).click();
  await expect(scene).toBeHidden();
  await expect(page.getByRole("application", { name: "Grundriss" })).toBeVisible();
});
