import { API, expect, savedProject, test } from "./support/app.ts";

const plan = {
  rooms: [
    {
      id: "wohnen",
      name: "Wohnzimmer",
      outline: [
        { x: 0, y: 0 },
        { x: 5000, y: 0 },
        { x: 5000, y: 4000 },
        { x: 0, y: 4000 },
      ],
    },
  ],
  furniture: [],
};

test("own palette, a colour in the catalog and another one in the room", async ({
  page,
  project,
}) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.request.post(`${API}/catalog`, {
    data: {
      name: "Sofa Lund",
      dimensions: { width: 2200, depth: 950, height: 850 },
      source: { type: "manual" },
      category: "seating",
    },
  });

  // Put a palette together.
  await page.goto("/catalog");
  await page.getByRole("button", { name: "Eigene Paletten" }).click();
  const dialog = page.getByRole("dialog", { name: "Farbpaletten" });
  await dialog.getByRole("button", { name: "Neue Palette" }).click();
  await dialog.getByLabel("Name der Palette").fill("Herbst");
  await dialog.getByLabel("Farbe 1 als Hex-Code").fill("#A63D2F");
  await dialog.getByRole("button", { name: "Farbe hinzufügen" }).click();
  await dialog.getByLabel("Farbe 2 als Hex-Code").fill("2f5a49");
  await dialog.getByRole("button", { name: "Palette speichern" }).click();
  await expect(dialog.getByRole("listitem").filter({ hasText: "Herbst" })).toBeVisible();
  const palettes = await (await page.request.get(`${API}/palettes`)).json();
  expect(palettes).toMatchObject([{ name: "Herbst", colors: ["#a63d2f", "#2f5a49"] }]);
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await expect(dialog).toBeHidden();

  // Give the catalog piece a colour from it.
  await page.getByRole("button", { name: "Sofa Lund bearbeiten" }).click();
  const edit = page.getByRole("form", { name: "Sofa Lund bearbeiten" });
  await edit.getByRole("button", { name: /^Farbe/ }).click();
  await edit
    .getByRole("region", { name: "Herbst" })
    .getByRole("button", { name: "Farbe #a63d2f" })
    .click();
  await edit.getByRole("button", { name: "Speichern" }).click();
  await expect(edit).toBeHidden();
  const catalog = await (await page.request.get(`${API}/catalog`)).json();
  expect(catalog).toMatchObject([{ color: "#a63d2f" }]);

  // Placed in the room, the piece brings that colour along.
  await page.goto(`/projects/${project.id}`);
  await page.getByRole("button", { name: /^Sofa Lund, .*ins Zimmer stellen$/ }).click();
  expect((await savedProject(page, project.id)).plan.furniture).toMatchObject([
    { color: "#a63d2f" },
  ]);
  const top = page.locator(".piece .top");
  await expect(top).toHaveCSS("fill", "rgb(166, 61, 47)");

  // There it can have another one, which leaves the catalog alone.
  const sidebar = page.getByRole("complementary");
  await sidebar.getByRole("button", { name: /^Farbe #a63d2f/ }).click();
  await sidebar.getByLabel("Andere Farbe als Hex-Code").fill("#34465f");
  await sidebar.getByLabel("Andere Farbe als Hex-Code").press("Enter");
  await expect(top).toHaveCSS("fill", "rgb(52, 70, 95)");
  expect((await savedProject(page, project.id)).plan.furniture).toMatchObject([
    { color: "#34465f" },
  ]);
  expect(await (await page.request.get(`${API}/catalog`)).json()).toMatchObject([
    { color: "#a63d2f" },
  ]);

  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(top).toHaveCSS("fill", "rgb(166, 61, 47)");
  await sidebar.getByRole("button", { name: "Wie das Material" }).click();
  await expect(top).toHaveCSS("fill", "rgb(255, 255, 255)");
  const [piece] = (await savedProject(page, project.id)).plan.furniture;
  expect(piece).not.toHaveProperty("color");
});

test("keys pressed in the palette dialog do not reach the plan", async ({ page, project }) => {
  const sofa = {
    id: "sofa",
    name: "Sofa",
    dimensions: { width: 2200, depth: 950, height: 850 },
    position: { x: 2500, y: 2000 },
    rotation: 0,
    source: { type: "manual" },
  };
  await page.request.patch(`${API}/projects/${project.id}`, {
    data: { plan: { ...plan, furniture: [sofa] } },
  });
  await page.goto(`/projects/${project.id}?piece=sofa`);
  await page.getByRole("button", { name: /^Farbe/ }).click();
  await page.getByRole("button", { name: "Eigene Paletten" }).click();
  await page.getByRole("button", { name: "Neue Palette" }).focus();
  await page.keyboard.press("Backspace");
  await page.getByRole("button", { name: "Schließen" }).last().click();
  await expect(page.locator(".piece")).toHaveCount(1);
});
