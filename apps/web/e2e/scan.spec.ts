import type { Page } from "@playwright/test";
import { areaM2, expect, savedProject, test } from "./support/app.ts";

/**
 * fixtures/floor-plan.png: a 10 × 7 m flat drawn at 2 px per cm with a 90 px margin, holding
 * Wohnen (4,00 × 6,40 m), Schlafen (5,28 × 3,50 m) and Küche (5,28 × 2,78 m), doors with arcs,
 * a window, labels, a bed and dimension lines. The "10,00 m" line runs along the top.
 */
const IMAGE = { width: 2360, height: 1760 };
const plan = (x: number, y: number) => ({ x: (x + 90) * 2, y: (y + 90) * 2 });

/** Clicks the template at a point given in the drawing's centimetres. */
async function clickPlan(page: Page, x: number, y: number) {
  const box = (await page.locator("image.underlay").boundingBox())!;
  const p = plan(x, y);
  await page.mouse.click(
    box.x + (p.x / IMAGE.width) * box.width,
    box.y + (p.y / IMAGE.height) * box.height,
  );
}

test("upload a floor plan, set its scale and recognise its rooms", async ({ page, project }) => {
  await page.goto(`/projects/${project.id}`);

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Grundriss hochladen" }).first().click();
  await (await chooser).setFiles(new URL("fixtures/floor-plan.png", import.meta.url).pathname);
  await expect(page.getByText("Ist das der richtige Grundriss, richtig herum?")).toBeVisible();
  await page.getByRole("button", { name: "Als Vorlage nehmen" }).click();

  // Measure the 10 m dimension line.
  await expect(page.locator("image.underlay")).toBeVisible();
  await clickPlan(page, 0, -45);
  await clickPlan(page, 1000, -45);
  // The length field takes the focus, so the length can be typed straight away.
  await expect(page.getByRole("spinbutton", { name: /Echte Länge/ })).toBeFocused();
  await page.keyboard.type("1000");
  await page.getByRole("button", { name: "Maßstab setzen" }).click();
  await expect(page.getByText("Maßstab gemessen")).toBeVisible();

  // Recognition is on after measuring: one click per room.
  const hint = page.locator(".hint");
  for (const [x, y] of [
    [230, 450],
    [620, 150],
    [800, 620],
  ] as const) {
    await clickPlan(page, x, y);
    await expect(hint).toContainText("erkannt");
  }
  await clickPlan(page, 436, 100);
  await expect(hint).toContainText("Da ist eine Wand.");

  const saved = await savedProject(page, project.id);
  expect(saved.plan.underlay?.calibrated).toBe(true);
  expect(saved.plan.underlay?.mmPerPx).toBeCloseTo(5, 1);
  const areas = saved.plan.rooms.map((r) => areaM2(r.outline));
  expect(areas).toHaveLength(3);
  // Within 0,1 m² of the drawing: 25,60 · 18,48 · 14,68.
  [25.6, 18.48, 14.68].forEach((expected, i) =>
    expect(Math.abs(areas[i]! - expected)).toBeLessThan(0.1),
  );
});
