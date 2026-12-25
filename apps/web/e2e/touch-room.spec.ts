import type { Page } from "@playwright/test";
import { API, areaM2, expect, savedProject, test } from "./support/app.ts";
import { fingers, openPhone, type Finger } from "./support/phone.ts";

/** Drawing and changing rooms with a finger. */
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
  furniture: [],
};

let page: Page;
test.beforeEach(async ({ browser, page: signedIn }) => {
  page = await openPhone(browser, signedIn);
});
test.afterEach(() => page.context().close());

const tap = (at: Finger) => fingers(page, [at], [at]);
/** From the bar: leave the room just drawn, then draw another. */
async function draw() {
  const done = page.getByRole("button", { name: "Fertig" });
  if (await done.isVisible()) await done.tap();
  await page.getByRole("button", { name: /^Räume/ }).tap();
  await page.getByRole("button", { name: "Raum zeichnen" }).tap();
}
const corners = () => page.locator(".draft-point");

test("draw a room with a finger, taking a corner back", async ({ project }) => {
  await page.goto(`/projects/${project.id}`);
  await page.getByRole("button", { name: "Raum zeichnen" }).tap();
  await expect(page.getByText("Tipp die erste Ecke des Raums an.")).toBeVisible();
  await expect(page.getByText("Esc bricht ab")).toBeHidden();

  const stage = (await page.getByRole("application", { name: "Grundriss" }).boundingBox())!;
  const at = (fx: number, fy: number): Finger => [
    stage.x + stage.width * fx,
    stage.y + stage.height * fy,
  ];
  const close = page.getByRole("button", { name: "Raum schließen" });
  const back = page.getByRole("button", { name: "Ecke zurück" });
  await expect(back).toBeDisabled();
  await tap(at(0.2, 0.45));
  await tap(at(0.7, 0.45));
  await expect(close).toBeDisabled();
  await tap(at(0.9, 0.7));
  await expect(corners()).toHaveCount(3);
  await back.tap();
  await expect(corners()).toHaveCount(2);
  await tap(at(0.7, 0.75));
  await tap(at(0.2, 0.75));
  // Next to the first corner is close enough for a finger.
  const first = (await corners().first().boundingBox())!;
  await tap([first.x + first.width / 2 + 14, first.y + first.height / 2 + 14]);
  await expect(page.getByRole("heading", { name: "Raum 1" })).toBeVisible();
  const saved = await savedProject(page, project.id);
  expect(saved.plan.rooms[0]!.outline).toHaveLength(4);
  expect(areaM2(saved.plan.rooms[0]!.outline)).toBeGreaterThan(1);

  // Closing by button, and leaving a drawing.
  await draw();
  await tap(at(0.3, 0.5));
  await tap(at(0.6, 0.5));
  await tap(at(0.6, 0.7));
  await close.tap();
  await expect(page.getByRole("heading", { name: "Raum 2" })).toBeVisible();
  await draw();
  await tap(at(0.3, 0.5));
  await page.getByRole("button", { name: "Abbrechen" }).tap();
  await expect(corners()).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Abbrechen" })).toBeHidden();
  expect((await savedProject(page, project.id)).plan.rooms).toHaveLength(2);
});

test("a finger moves a wall at its grip only", async ({ project }) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}?room=living`);
  const room = page.locator("polygon.room[data-id=living]");
  const grip = async (index: number) => {
    const box = (await page
      .locator(`[data-kind=wall][data-index='${index}'] .grip`)
      .boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as Finger;
  };

  // Next to the grip the wall stays and the plan moves.
  const before = (await room.boundingBox())!;
  const [x, y] = await grip(3);
  await fingers(page, [[x, y + 30]], [[x + 40, y + 30]]);
  await expect.poll(async () => (await room.boundingBox())!.x).toBeCloseTo(before.x + 40, 0);
  expect((await savedProject(page, project.id)).plan.rooms).toEqual(plan.rooms);

  // The top wall's grip lies free below the switches.
  // The browser swallows a tap that comes right after a quick swipe.
  await expect(async () => {
    await page.getByRole("button", { name: "Fertig" }).tap({ timeout: 500 });
    await expect(page.getByRole("button", { name: "Fertig" })).toBeHidden({ timeout: 500 });
  }).toPass();
  await page.getByRole("button", { name: /^Räume/ }).tap();
  await page.getByRole("button", { name: /^Wohnzimmer/ }).tap();
  const [tx, ty] = await grip(0);
  await fingers(page, [[tx, ty]], [[tx, ty + 30]]);
  await expect
    .poll(async () => (await savedProject(page, project.id)).plan.rooms[0]!.outline[0]!.y)
    .toBeGreaterThan(200);
});
