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
  // Dragging the picture turns the head by about 90 degrees, there and back again.
  const box = (await view.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const quarter = (box.height * 90) / 65;
  const drag = async (by: number) => {
    await page.mouse.move(x - by / 2, y);
    await page.mouse.down();
    await page.mouse.move(x + by / 2, y, { steps: 5 });
    await page.mouse.up();
  };
  await drag(quarter / 2);
  await drag(quarter / 2);
  await drag(-quarter / 2);
  await drag(-quarter / 2);
  await view.click();
  await expect(shelf).toBeVisible();

  // Turned away from it, a click in the middle meets something else.
  await page.keyboard.press("Escape");
  await drag(quarter / 2);
  await drag(quarter / 2);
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
  await page.getByRole("button", { name: "Zu Bad" }).click();
  await expect(page.getByRole("application", { name: "Rundgang, Bad" })).toBeVisible();
});

/** Two narrow rooms in a row, open to each other. */
const row = {
  rooms: ["Flur", "Diele"].map((name, i) => ({
    id: name,
    name,
    outline: [
      { x: 0, y: i * 3000 },
      { x: 1500, y: i * 3000 },
      { x: 1500, y: (i + 1) * 3000 },
      { x: 0, y: (i + 1) * 3000 },
    ],
  })),
  furniture: [],
  openings: [
    {
      id: "passage",
      kind: "passage",
      room: "Flur",
      edge: 2,
      at: 750,
      width: 1200,
      height: 2100,
      sill: 0,
    },
  ],
};

test("walk freely with the keyboard, as far as the walls allow", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan: row } });
  await page.goto(`/projects/${project.id}?view=tour&room=Flur`);
  const hall = page.getByRole("application", { name: "Rundgang, Flur" });
  const lobby = page.getByRole("application", { name: "Rundgang, Diele" });
  await expect(hall).toBeVisible();
  await expect(page.getByText("Gehen mit")).toBeVisible();

  // One looks at the far end; backwards leads out through the opening, along the side wall.
  await page.keyboard.down("s");
  await expect(lobby).toBeVisible({ timeout: 15_000 });
  await page.keyboard.up("s");
  await expect(page.getByText("Gehen mit")).toBeHidden();
  // Signs and map carry on from there, and D has not started drawing a room.
  await expect(page.getByRole("button", { name: "Zu Flur" })).toBeVisible();
  await page.keyboard.press("d");
  await expect(lobby).toBeVisible();

  // Against the wall one stays in the room, however long one walks.
  await page.keyboard.down("w");
  await expect(hall).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2500);
  await page.keyboard.up("w");
  await expect(hall).toBeVisible();
  await expect(page.getByRole("button", { name: "Zu Diele" })).toBeVisible();
});

test("walk through three rooms in one go", async ({ page, project }) => {
  // Walls of 20 cm between the rooms; the first door stands open into the way.
  const names = ["Flur", "Diele", "Bad"];
  const three = {
    rooms: names.map((name, i) => ({
      id: name,
      name,
      outline: [
        { x: 0, y: i * 1900 },
        { x: 1500, y: i * 1900 },
        { x: 1500, y: i * 1900 + 1700 },
        { x: 0, y: i * 1900 + 1700 },
      ],
    })),
    furniture: [],
    openings: names.slice(0, 2).map((room) => ({
      id: `door-${room}`,
      kind: "door",
      room,
      edge: 2,
      at: 750,
      width: 900,
      height: 2000,
      sill: 0,
      hinge: "start",
      swing: "in",
    })),
  };
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan: three } });
  await page.goto(`/projects/${project.id}?view=tour&room=Flur`);
  const stage = page.getByRole("application", { name: /^Rundgang/ });
  await expect(stage).toHaveAccessibleName("Rundgang, Flur");
  // Every name the stage takes on the way, to notice jumping back in the thickness of a wall.
  await stage.evaluate((el) => {
    const seen: (string | null)[] = [el.ariaLabel];
    Object.assign(window, { seen });
    new MutationObserver(() => seen.push(el.ariaLabel)).observe(el, {
      attributeFilter: ["aria-label"],
    });
  });
  await page.keyboard.down("s");
  await expect(stage).toHaveAccessibleName("Rundgang, Bad", { timeout: 15_000 });
  await page.keyboard.up("s");
  await page.keyboard.down("w");
  await expect(stage).toHaveAccessibleName("Rundgang, Flur", { timeout: 15_000 });
  await page.keyboard.up("w");
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen.map((name) => name.replace("Rundgang, ", ""))).toEqual([
    "Flur",
    "Diele",
    "Bad",
    "Diele",
    "Flur",
  ]);
});

test("the person can be made taller or smaller", async ({ page, project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, {
    data: { plan: { ...row, ceilingHeight: 1800 } },
  });
  await page.goto(`/projects/${project.id}?view=tour&room=Flur`);
  await page.getByRole("button", { name: "170 cm groß" }).click();
  const field = page.getByRole("spinbutton", { name: "Körpergröße in Zentimetern" });
  await field.fill("120");
  await field.press("Tab");
  await expect(page.getByRole("button", { name: "120 cm groß" })).toBeVisible();
  await field.fill("195");
  await field.press("Tab");
  // Taller than the room is high.
  await expect(page.getByRole("button", { name: "195 cm groß, gebückt" })).toBeVisible();
  // It stays that way on the next visit.
  await page.reload();
  await expect(page.getByRole("button", { name: "195 cm groß, gebückt" })).toBeVisible();
});

test("on a touch screen a joystick walks", async ({ page, project, browser }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan: row } });
  const touch = await browser.newContext({
    storageState: await page.context().storageState(),
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const phone = await touch.newPage();
  await phone.goto(`/projects/${project.id}?view=tour&room=Flur`);
  const stick = phone.getByRole("group", { name: /^Joystick/ });
  const box = (await stick.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await phone.mouse.move(x, y);
  await phone.mouse.down();
  await phone.mouse.move(x, y + box.height / 2, { steps: 4 });
  await expect(phone.getByRole("application", { name: "Rundgang, Diele" })).toBeVisible({
    timeout: 15_000,
  });
  await phone.mouse.up();
  await expect(phone.getByRole("button", { name: "Zu Flur" })).toBeVisible();
  await touch.close();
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
