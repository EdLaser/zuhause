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
/** A door between living room and bath, and none to the study. */
const withDoor = {
  ...plan,
  rooms: [
    ...plan.rooms,
    {
      id: "study",
      name: "Arbeitszimmer",
      outline: [
        { x: 0, y: 4120 },
        { x: 3000, y: 4120 },
        { x: 3000, y: 7000 },
        { x: 0, y: 7000 },
      ],
    },
  ],
  openings: [
    {
      id: "door",
      kind: "door",
      room: "living",
      edge: 1,
      at: 1200,
      width: 900,
      height: 2010,
      sill: 0,
      hinge: "start",
      swing: "in",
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

  await page.keyboard.press("Escape");
  await expect(shelf).toBeHidden();
  for (let i = 0; i < 12; i++) await view.press("ArrowRight");

  // Dragged back by about the same angle, the shelf is in the middle again.
  const box = (await view.boundingBox())!;
  const [x, y] = [box.x + box.width * 0.1, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + (box.height * 90) / 65, y, { steps: 5 });
  await page.mouse.up();
  await view.click();
  await expect(shelf).toBeVisible();

  // Turned away from it, a click in the middle meets something else.
  await page.keyboard.press("Escape");
  for (let i = 0; i < 12; i++) await view.press("ArrowRight");
  await view.click();
  await expect(shelf).toBeHidden();
});

test("a link opens the tour in a given room", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}?view=tour&room=bath`);
  await expect(page.getByRole("application", { name: "Rundgang, Bad" })).toBeVisible();
});

test("walk through a door and back", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan: withDoor } });
  await page.goto(`/projects/${project.id}?view=tour&room=bath`);
  await expect(page.getByRole("application", { name: "Rundgang, Bad" })).toBeVisible();
  await page.getByRole("button", { name: "Zu Wohnzimmer" }).click();
  const living = page.getByRole("application", { name: "Rundgang, Wohnzimmer" });
  await expect(living).toBeVisible();
  // Only rooms behind a door are offered as a way.
  await expect(page.getByRole("button", { name: "Zu Bad" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Zu Arbeitszimmer" })).toBeHidden();
  // One looks into the room, so the door is behind: the arrow key leads back out.
  await living.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("application", { name: "Rundgang, Bad" })).toBeVisible();
});

test("the map leads to every room, also without a door", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan: withDoor } });
  await page.goto(`/projects/${project.id}?view=tour&room=bath`);
  const map = page.getByRole("group", { name: "Karte" });
  await expect(map.getByRole("button", { name: "Bad, hier bist du" })).toBeVisible();
  await map.getByRole("button", { name: "Arbeitszimmer, hingehen" }).click();
  await expect(page.getByRole("application", { name: "Rundgang, Arbeitszimmer" })).toBeVisible();
  // The panel follows, and the missing door is pointed out.
  await expect(
    page.getByRole("heading", { name: "Arbeitszimmer", exact: true, level: 2 }),
  ).toBeVisible();
  await expect(page.getByText("Von hier führt noch keine Tür weiter")).toBeVisible();

  // The room one stands in is selected, but the delete key does not remove it.
  await page.keyboard.press("Delete");
  await page.getByRole("button", { name: /^Wohnzimmer.*m²$/ }).click();
  await expect(page.getByRole("application", { name: "Rundgang, Wohnzimmer" })).toBeVisible();
  await expect(page.getByText("Von hier führt noch keine Tür weiter")).toBeHidden();
  await expect(map.getByRole("button")).toHaveCount(3);

  await map.getByRole("button", { name: "Arbeitszimmer, hingehen" }).press("Enter");
  await page.getByRole("button", { name: "Tür einsetzen" }).click();
  await expect(page.getByRole("application", { name: "Grundriss" })).toBeVisible();
});

test("with reduced motion one is there at once", async ({ page, project }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan: withDoor } });
  await page.goto(`/projects/${project.id}?view=tour&room=bath`);
  await page.getByRole("button", { name: "Zu Wohnzimmer" }).click();
  // The next ways are on offer without any walk in between.
  await expect(page.getByRole("button", { name: "Zu Bad" })).toBeVisible({ timeout: 1000 });
});

test("a shared link opens the tour on a phone, without an account", async ({
  page,
  project,
  browser,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan: withDoor } });
  await page.goto(`/projects/${project.id}?view=tour&room=bath`);
  await page.getByRole("button", { name: "Teilen", exact: true }).click();
  const viewing = page
    .getByRole("dialog", { name: "Teilen" })
    .locator("section", { has: page.getByRole("heading", { name: "Ansehen" }) });
  await viewing.getByRole("button", { name: "Link erstellen" }).click();
  await viewing.getByRole("button", { name: "Link zum Rundgang kopieren" }).click();
  await expect(viewing.getByRole("button", { name: "Rundgang kopiert" })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  const guest = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const phone = await guest.newPage();
  await phone.goto(link);
  // It starts where the sender stood, and the rooms have the screen to themselves.
  await expect(phone.getByRole("application", { name: "Rundgang, Bad" })).toBeVisible();
  await expect(phone.getByText("Nur ansehen")).toBeVisible();
  await expect(phone.getByRole("complementary")).toBeHidden();
  await phone.getByRole("button", { name: "Zu Wohnzimmer" }).tap();
  await expect(phone.getByRole("application", { name: "Rundgang, Wohnzimmer" })).toBeVisible();
  // Rooms without a door are no concern of someone who only looks.
  await phone.getByRole("button", { name: "Arbeitszimmer, hingehen" }).tap();
  await expect(phone.getByRole("application", { name: "Rundgang, Arbeitszimmer" })).toBeVisible();
  await expect(phone.getByText("Von hier führt noch keine Tür weiter")).toBeHidden();
  await guest.close();
});
