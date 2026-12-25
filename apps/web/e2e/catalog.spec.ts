import { API, expect, test } from "./support/app.ts";

/** A shop page as the import would read it; the test never contacts a real shop. */
const product = {
  source: { type: "shop", shop: "moebel.example", url: "https://moebel.example/p/e2e-regal" },
  name: "E2E Regal Bo",
  dimensions: { width: 800, depth: 300 },
  category: "storage",
  dimensionsFrom: "labelled-text",
};

test("import a shop link into the catalog, correct it and remove it", async ({ page }) => {
  await page.route("**/api/imports", (route) => route.fulfill({ json: product }));
  await page.goto("/catalog");

  await page.getByLabel("Link zur Produktseite").fill(product.source.url);
  await page.getByRole("button", { name: "Daten holen" }).click();
  const preview = page.locator(".preview");
  await expect(preview.getByText("Ist das das richtige Möbel?")).toBeVisible();

  // The page gave no height: the preview asks for it before saving.
  const height = preview.getByRole("spinbutton", { name: /Höhe/ });
  await height.fill("180");
  await height.blur();
  await preview.getByRole("button", { name: "In den Katalog" }).click();

  const row = page.getByRole("listitem").filter({ hasText: product.name });
  await expect(row).toContainText("80 × 30 × 180");

  // Grouped by shop, the piece sits under its shop.
  await expect(page.getByRole("heading", { name: /moebel\.example/ })).toBeVisible();

  await row.getByRole("button", { name: "Entfernen" }).click();
  await row.getByRole("button", { name: "Ja, entfernen" }).click();
  await expect(row).toHaveCount(0);
});

test("the category list opens under its field, and pieces are drawn in the middle", async ({
  page,
}) => {
  await page.request.post(`${API}/catalog`, {
    data: {
      name: "Hocker",
      dimensions: { width: 400, depth: 400, height: 450 },
      source: { type: "manual" },
      category: "seating",
    },
  });
  await page.goto("/catalog");

  const drawing = page.getByRole("listitem").filter({ hasText: "Hocker" }).locator("svg");
  await expect(drawing).toHaveCSS("padding-bottom", "0px");
  const frame = (await drawing.locator("..").boundingBox())!;
  expect((await drawing.boundingBox())!.width).toBeGreaterThan(frame.width - 4);

  const field = page.getByRole("combobox", { name: "Kategorie" });
  await field.click();
  const trigger = (await field.boundingBox())!;
  // The list grows into place while it opens.
  await expect
    .poll(async () => {
      const list = (await page.locator(".akaza-select-content").boundingBox())!;
      return Math.abs(list.x - trigger.x) + Math.abs(list.width - trigger.width);
    })
    .toBeLessThan(2);
  await page.getByRole("option", { name: "Tische" }).click();
  await expect(field).toContainText("Tische");
});
