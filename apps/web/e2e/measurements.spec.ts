import { API, expect, test } from "./support/app.ts";

const piece = (id: string, name: string, size: number[], at: number[], rotation = 0) => ({
  id,
  name,
  dimensions: { width: size[0], depth: size[1], height: size[2] },
  position: { x: at[0], y: at[1] },
  rotation,
  source: { type: "manual" },
});
const room = (id: string, name: string, x0: number, x1: number) => ({
  id,
  name,
  outline: [
    { x: x0, y: 0 },
    { x: x1, y: 0 },
    { x: x1, y: 4000 },
    { x: x0, y: 4000 },
  ],
});
const plan = {
  rooms: [room("living", "Wohnzimmer", 0, 5000), room("bed", "Schlafzimmer", 5000, 8500)],
  furniture: [
    piece("sofa", "Sofa", [2200, 950, 850], [1900, 2900]),
    piece("shelf", "Regal", [1805, 400, 1800], [8200, 2000], 90),
  ],
};

test("a selected room and a selected piece show their own measurements", async ({
  page,
  project,
}) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}`);
  const lengths = page.getByRole("application", { name: "Grundriss" }).locator(".dimension");
  await expect(page.locator("[data-kind=room]")).toHaveCount(2);
  await expect(lengths).toHaveCount(0);

  await page.getByRole("button", { name: /^Schlafzimmer/ }).click();
  await expect(lengths).toHaveText(["3,50 m", "4,00 m", "3,50 m", "4,00 m"]);

  // Choosing a room zooms to it; go back to the whole plan.
  await page.getByRole("button", { name: "Einpassen", exact: true }).click();
  await page.locator("[data-kind=furniture][data-id=sofa] .top").click();
  await expect(lengths).toHaveText(["220 cm"]);
});

test("show the measurements of all rooms and pieces at once", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}`);
  const canvas = page.getByRole("application", { name: "Grundriss" });
  const walls = canvas.locator(".dimension");
  const pieces = canvas.locator(".piece-size");
  const toggle = page.getByRole("button", { name: "Maße", exact: true });

  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(walls).toHaveCount(8);
  await expect(walls.filter({ hasText: "5,00 m" })).toHaveCount(2);
  await expect(walls.filter({ hasText: "3,50 m" })).toHaveCount(2);
  await expect(walls.filter({ hasText: "4,00 m" })).toHaveCount(4);
  await expect(pieces).toHaveCount(2);
  await expect(pieces.first()).toContainText("220 × 95 × 85 cm");
  await expect(pieces.last()).toContainText("180,5 × 40");

  // The 3D view shows the same, and nothing is written there once it is switched off.
  await page.getByRole("button", { name: "3D", exact: true }).click();
  const labels = page.locator(".scene .measurements");
  await expect(labels).toContainText("220 × 95 × 85 cm");
  await expect(labels).toContainText("180,5 × 40 × 180 cm");
  await expect(labels).toContainText("3,50 m");
  await toggle.click();
  await expect(labels).toBeHidden();

  await page.getByRole("button", { name: "2D", exact: true }).click();
  await expect(walls).toHaveCount(0);
  await expect(pieces).toHaveCount(0);
});
