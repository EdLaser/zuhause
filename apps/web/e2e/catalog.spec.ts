import { API, expect, savedProject, test } from "./support/app.ts";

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
  const height = preview.getByRole("textbox", { name: "Höhe (cm)" });
  await height.fill("180");
  await height.blur();
  await preview.getByRole("button", { name: "In den Katalog" }).click();

  const row = page.getByRole("listitem").filter({ hasText: product.name });
  await expect(row).toContainText("80 × 30 × 180");

  // Grouped by shop, the piece sits under its shop.
  await expect(page.getByRole("heading", { name: /moebel\.example/ })).toBeVisible();

  await row.getByRole("button", { name: `${product.name} bearbeiten` }).click();
  await row.getByRole("button", { name: "Entfernen" }).click();
  await expect(row).toContainText("aus dem Katalog entfernt");
  expect(await (await page.request.get(`${API}/catalog`)).json()).toEqual([]);

  // Taken back, it stands there again.
  const undo = row.getByRole("button", { name: "Rückgängig" });
  await expect(undo).toBeFocused();
  await undo.click();
  await expect(row).toContainText("80 × 30 × 180");
  await expect(row).toBeFocused();
  expect(await (await page.request.get(`${API}/catalog`)).json()).toHaveLength(1);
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

  await page.getByRole("button", { name: "Eigene Maße" }).click();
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

test("measurements stay as they were typed, and what is missing is marked", async ({ page }) => {
  await page.goto("/catalog");
  await page.getByRole("button", { name: "Eigene Maße" }).click();
  const form = page.getByRole("form", { name: "Eigene Maße" });
  const cm = (label: string) => form.getByRole("textbox", { name: `${label} (cm)` });
  const save = form.getByRole("button", { name: "In den Katalog" });

  await form.getByLabel("Name").fill("Regal in der Nische");
  await cm("Breite").fill("48,3");
  await cm("Tiefe").fill("30.7");
  await save.click();
  await expect(form.getByRole("alert")).toContainText("Höhe braucht einen Wert");
  await expect(cm("Höhe")).toBeFocused();
  await expect(cm("Höhe")).toHaveAttribute("aria-invalid", "true");
  await expect(cm("Breite")).not.toHaveAttribute("aria-invalid");
  await expect(cm("Tiefe")).toHaveValue("30,7");

  // Far too large is asked about once; a corrected value saves with a single click.
  await cm("Höhe").pressSequentially("1803");
  await save.click();
  await expect(form.getByRole("alert")).toContainText("Höhe 1803 cm: Stimmt das?");
  await cm("Höhe").fill("180,3");
  await save.click();
  await expect(cm("Höhe")).toHaveValue("");
  const items = await (await page.request.get(`${API}/catalog`)).json();
  expect(items).toMatchObject([
    { category: "storage", dimensions: { width: 483, depth: 307, height: 1803 } },
  ]);

  const row = page.getByRole("listitem").filter({ hasText: "Regal in der Nische" });
  await row.getByRole("button", { name: "Regal in der Nische bearbeiten" }).click();
  const width = row.getByRole("textbox", { name: "Breite (cm)" });
  await expect(width).toHaveValue("48,3");
  await width.press("ArrowUp");
  await expect(width).toHaveValue("49,3");
});

const stool = {
  name: "Hocker",
  dimensions: { width: 400, depth: 400, height: 450 },
  source: { type: "manual" },
  category: "seating",
};

test("says when the catalog is loading, and offers to try again when that fails", async ({
  page,
}) => {
  await page.request.post(`${API}/catalog`, { data: stool });
  let answer!: () => void;
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/catalog", async (route) => {
    await held;
    await route.fulfill({ status: 500, json: {} });
  });
  await page.goto("/catalog");
  await expect(page.getByText("Dein Katalog wird geladen …")).toBeVisible();
  await expect(page.getByText("Noch nichts im Katalog")).toBeHidden();

  answer();
  await expect(page.getByRole("alert")).toContainText("konnte nicht geladen werden");
  await expect(page.getByText("Nichts gefunden")).toBeHidden();
  await page.unroute("**/api/catalog");
  await page.getByRole("button", { name: "Noch einmal laden" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Hocker" })).toBeVisible();
});

test("an import that cannot be saved keeps what was typed", async ({ page }) => {
  await page.route("**/api/imports", (route) => route.fulfill({ json: product }));
  let fail = true;
  const posts: unknown[] = [];
  await page.route("**/api/catalog", (route) => {
    if (route.request().method() !== "POST") return route.continue();
    posts.push(route.request().postDataJSON());
    return fail ? route.fulfill({ status: 500, json: {} }) : route.continue();
  });
  await page.goto("/catalog");
  // Copied without its "https://", the link still works.
  await page.getByLabel("Link zur Produktseite").fill("moebel.example/p/e2e-regal");
  await page.getByRole("button", { name: "Daten holen" }).click();
  const preview = page.locator(".preview");
  await expect(preview).toBeFocused();
  await preview.getByRole("textbox", { name: "Höhe (cm)" }).fill("180,4");
  await preview.getByRole("button", { name: "In den Katalog" }).click();
  await expect(preview.getByRole("alert")).toContainText("Speichern hat nicht geklappt");
  await expect(preview.getByRole("textbox", { name: "Höhe (cm)" })).toHaveValue("180,4");

  // A double click saves once.
  fail = false;
  await preview.getByRole("button", { name: "In den Katalog" }).dblclick();
  await expect(preview).toBeHidden();
  expect(posts).toHaveLength(2);

  // The confirmation stands at the form and leads to the piece, even past a search.
  const link = page.getByRole("button", { name: "Im Katalog zeigen" });
  await expect(link).toBeFocused();
  await page.getByRole("searchbox").fill("gibt es nicht");
  await link.click();
  await expect(page.getByRole("listitem").filter({ hasText: product.name })).toBeFocused();
});

test("Escape leaves the edit form, but asks before losing changes", async ({ page }) => {
  await page.request.post(`${API}/catalog`, { data: stool });
  await page.goto("/catalog");
  const open = page.getByRole("button", { name: "Hocker bearbeiten" });
  const form = page.getByRole("form", { name: "Hocker bearbeiten" });
  await open.click();
  const name = form.getByLabel("Name");
  await expect(name).toBeFocused();
  // It first closes an open list.
  await form.getByRole("combobox", { name: "Kategorie" }).click();
  await page.keyboard.press("Escape");
  await expect(form).toBeVisible();
  await name.press("Escape");
  await expect(open).toBeFocused();

  await open.click();
  await name.fill("Tritthocker");
  await name.press("Escape");
  await form.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(name).toHaveValue("Tritthocker");
  await form.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("button", { name: "Tritthocker bearbeiten" })).toBeFocused();
  await expect(page.getByRole("listitem").getByRole("status")).toHaveText("Gespeichert");
});

test("a piece removed in the editor can be taken back there", async ({ page, project }) => {
  await page.request.post(`${API}/catalog`, { data: stool });
  await page.goto(`/projects/${project.id}`);
  await page.getByRole("button", { name: "Hocker aus dem Katalog entfernen" }).click();
  const undo = page.getByRole("button", { name: "Hocker zurück in den Katalog holen" });
  await expect(undo).toBeFocused();
  await undo.click();
  await expect(page.getByRole("button", { name: /^Hocker, 40/ })).toBeVisible();
  expect(await (await page.request.get(`${API}/catalog`)).json()).toHaveLength(1);
});

test("find, sort and group the catalog", async ({ page }) => {
  const shelf = {
    ...stool,
    name: "Regal Bo",
    category: "storage",
    dimensions: { width: 800, depth: 300, height: 1800 },
    source: product.source,
  };
  for (const data of [stool, shelf]) await page.request.post(`${API}/catalog`, { data });
  await page.goto("/catalog");
  const list = page.getByRole("region", { name: "Möbel", exact: false }).first();
  const names = list.getByRole("listitem").locator("strong");
  await expect(names).toHaveText(["Regal Bo", "Hocker"]);

  // The pressed half of the switch stays pressed.
  const byCategory = page.getByRole("button", { name: "Nach Kategorie" });
  await byCategory.click();
  await byCategory.click();
  await expect(byCategory).toHaveAttribute("aria-pressed", "true");
  await expect(names).toHaveText(["Hocker", "Regal Bo"]);

  const search = page.getByRole("searchbox");
  await search.fill("bo moebel.example");
  await expect(names).toHaveText(["Regal Bo"]);
  await expect(list.getByRole("heading", { level: 2 })).toContainText("1 von 2");
  await search.fill("Schrank");
  await page.getByRole("button", { name: "Suche löschen" }).click();
  await expect(search).toBeFocused();
  await expect(names).toHaveCount(2);

  await page.getByRole("combobox", { name: "Sortieren" }).click();
  await page.getByRole("option", { name: "Breiteste" }).click();
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Sortieren" })).toContainText("Breiteste");
});

test("on a phone the furniture comes first, with targets for thumbs", async ({ page }) => {
  await page.request.post(`${API}/catalog`, { data: stool });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/catalog");
  const row = page.getByRole("listitem").filter({ hasText: "Hocker" });
  expect((await row.boundingBox())!.y).toBeLessThan(600);

  await page.getByRole("button", { name: "Möbel hinzufügen" }).click();
  const title = page.getByRole("heading", { name: "Hinzufügen" });
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport();
  await page.getByRole("button", { name: "Eigene Maße" }).click();
  for (const control of await page.locator("main :is(button, input):visible").all()) {
    const box = (await control.boundingBox())!;
    // Helpers of the component library, one pixel large, are nothing to press.
    if (box.width > 1) expect(box.height).toBeGreaterThanOrEqual(44);
  }

  // At 320px, also reached by zooming in, everything still fits.
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect((await page.getByText("Anna").boundingBox())!.width).toBeGreaterThan(25);
});

/** A room 4 m deep. */
const room = (id: string, x: number, width: number) => ({
  id,
  name: id,
  outline: [
    { x, y: 0 },
    { x: x + width, y: 0 },
    { x: x + width, y: 4000 },
    { x, y: 4000 },
  ],
});

test("put a piece from the catalog into an apartment", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, {
    data: { plan: { rooms: [room("Flur", 0, 1500), room("Wohnen", 1500, 5000)], furniture: [] } },
  });
  await page.request.post(`${API}/projects`, { data: { name: "Noch leer" } });
  await page.request.post(`${API}/catalog`, { data: { ...stool, color: "#a63d2f" } });
  await page.goto("/catalog");
  await page.getByRole("button", { name: "Hocker einplanen" }).click();
  const dialog = page.getByRole("dialog", { name: "In welche Wohnung?" });
  await expect(dialog.getByRole("listitem").filter({ hasText: "Noch leer" })).toContainText(
    "Noch kein Raum",
  );
  await dialog.getByRole("link", { name: project.name }).click();

  // It stands in the middle of the largest room, selected.
  await expect(page.getByRole("heading", { name: "Hocker" })).toBeVisible();
  const placed = { name: "Hocker", color: "#a63d2f" };
  const { plan } = await savedProject(page, project.id);
  expect(plan.furniture).toMatchObject([placed]);
  const { x } = (plan.furniture[0] as unknown as { position: { x: number } }).position;
  expect(Math.abs(x - 4000)).toBeLessThan(100);

  // Loading the page again does not add another one.
  await expect(page).toHaveURL(new RegExp(`/projects/${project.id}$`));
  await page.reload();
  await expect(page.locator(".piece")).toHaveCount(1);
});
