import { clickCanvas, expect, savedProject, test } from "./support/app.ts";

test("draw a room, place furniture and see whether it fits", async ({ page, project }) => {
  await page.goto(`/projects/${project.id}`);
  await expect(page.getByRole("heading", { name: "Zeichne deinen ersten Raum." })).toBeVisible();

  await page.getByRole("button", { name: "Raum zeichnen" }).first().click();
  for (const [x, y] of [
    [0.2, 0.25],
    [0.75, 0.25],
    [0.75, 0.8],
    [0.2, 0.8],
  ] as const)
    await clickCanvas(page, x, y);
  await page.keyboard.press("Enter");

  const rooms = page.getByRole("list").filter({ hasText: "Raum 1" });
  await expect(rooms).toContainText("m²");

  // A standard piece lands in the middle of the room and fits.
  await page.keyboard.press("m");
  await page.getByRole("button", { name: /^Sessel, .* ins Zimmer stellen$/ }).click();
  await expect(page.getByRole("heading", { name: "Sessel" })).toBeVisible();
  await expect(page.locator(".verdict")).toContainText("Passt");

  // A second one on top of it does not.
  await page.keyboard.press("m");
  await page.getByRole("button", { name: /^Sessel, .* ins Zimmer stellen$/ }).click();
  await expect(page.locator(".verdict")).toContainText("Passt so nicht");
  await expect(page.locator(".verdict")).toContainText("Überlappt");

  // Undo takes the second piece away again.
  await page.keyboard.press("ControlOrMeta+z");
  const saved = await savedProject(page, project.id);
  expect(saved.plan.rooms).toHaveLength(1);
  expect(saved.plan.furniture.map((f) => f.name)).toEqual(["Sessel"]);
});
