import { devices, type BrowserContext, type Page } from "@playwright/test";
import { API, expect, savedProject, test } from "./support/app.ts";

/** Two fingers on a phone, in the 2D plan, the 3D view and the room tour. */
type Finger = [x: number, y: number];

/** Puts fingers down one after the other, moves them in steps and lifts them. */
async function fingers(page: Page, from: Finger[], to: Finger[]) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at: Finger[]) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: at.map(([x, y], id) => ({ x, y, id })),
    });
  for (let n = 1; n <= from.length; n++) await send("touchStart", from.slice(0, n));
  for (let step = 1; step <= 5; step++)
    await send(
      "touchMove",
      from.map(([x, y], i): Finger => [
        x + ((to[i]![0] - x) * step) / 5,
        y + ((to[i]![1] - y) * step) / 5,
      ]),
    );
  await send("touchEnd", []);
}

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
  ],
  furniture: [
    {
      id: "table",
      name: "Tisch",
      dimensions: { width: 1600, depth: 1600, height: 750 },
      position: { x: 2500, y: 2000 },
      rotation: 0,
      source: { type: "manual" },
    },
  ],
};

let phone: BrowserContext;
let page: Page;
test.beforeEach(async ({ browser, page: signedIn, project }) => {
  await signedIn.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  const { viewport, userAgent, deviceScaleFactor } = devices["iPhone 14"];
  phone = await browser.newContext({
    storageState: await signedIn.context().storageState(),
    viewport,
    userAgent,
    deviceScaleFactor,
    hasTouch: true,
    isMobile: true,
  });
  page = await phone.newPage();
});
test.afterEach(() => phone.close());

test("zoom the plan with two fingers without moving what lies under them", async ({ project }) => {
  await page.goto(`/projects/${project.id}`);
  const table = page.locator('[data-kind="furniture"][data-id="table"]').first();
  const before = (await table.boundingBox())!;
  const [x, y] = [before.x + before.width / 2, before.y + before.height / 2];
  // The first finger lands on the table and would move it on its own.
  await fingers(
    page,
    [
      [x - 15, y],
      [x + 15, y],
    ],
    [
      [x - 30, y],
      [x + 30, y],
    ],
  );
  await expect
    .poll(async () => (await table.boundingBox())!.width / before.width)
    .toBeGreaterThan(1.7);
  const after = (await table.boundingBox())!;
  expect(after.width / before.width).toBeLessThan(2.3);
  expect(Math.abs(after.x + after.width / 2 - x)).toBeLessThan(5);

  // One finger alone moves the table.
  await fingers(page, [[x, y]], [[x + 40, y]]);
  await expect
    .poll(
      async () =>
        (
          (await savedProject(page, project.id)).plan
            .furniture as unknown as (typeof plan)["furniture"]
        )[0]!.position,
    )
    .toEqual({ x: expect.any(Number), y: 2000 });
});

test("two fingers leave no corner behind while drawing", async ({ project }) => {
  await page.goto(`/projects/${project.id}`);
  await page.getByRole("button", { name: "Raum", exact: true }).click();
  const box = (await page.getByRole("application", { name: "Grundriss" }).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const corners = page.locator("circle.draft-point, rect.draft-point");
  await fingers(
    page,
    [
      [x - 60, y],
      [x + 60, y],
    ],
    [
      [x - 30, y],
      [x + 30, y],
    ],
  );
  await expect(corners).toHaveCount(0);
  await fingers(page, [[x, y]], [[x, y]]);
  await expect(corners).toHaveCount(1);
});

test("zoom in the room tour, also with a finger on a marker", async ({ project }) => {
  const door = {
    id: "door",
    kind: "door",
    room: "living",
    edge: 1,
    at: 2000,
    width: 900,
    height: 2000,
    sill: 0,
  };
  const kitchen = {
    id: "kitchen",
    name: "Küche",
    outline: [
      { x: 5000, y: 0 },
      { x: 8000, y: 0 },
      { x: 8000, y: 4000 },
      { x: 5000, y: 4000 },
    ],
  };
  await page.request.patch(`${API}/projects/${project.id}`, {
    data: { plan: { rooms: [plan.rooms[0], kitchen], furniture: [], openings: [door] } },
  });
  await page.goto(`/projects/${project.id}?view=tour&room=living`);
  const stage = page.getByRole("application", { name: "Rundgang, Wohnzimmer" });
  const marker = page.locator(".marker").first();
  await expect(marker).toBeVisible();
  const across = () =>
    marker.evaluate((el) => parseFloat((el as HTMLElement).style.getPropertyValue("--across")));
  const before = await across();
  const spot = (await marker.boundingBox())!;
  const [x, y] = [spot.x + spot.width / 2, spot.y + spot.height / 2];
  await fingers(
    page,
    [
      [x, y],
      [x, y - 80],
    ],
    [
      [x, y],
      [x, y - 112],
    ],
  );
  await expect.poll(across).toBeGreaterThan(before * 1.2);
  // Zooming on a marker does not go there, a tap on it does.
  await expect(stage).toBeVisible();
});
