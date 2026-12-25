import { API, expect, test } from "./support/app.ts";
import { openPhone } from "./support/phone.ts";

/** A keyboard takes the lower part of a phone's screen. The browser has none here, so the window shrinks. */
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

test("the room stays in view while its size is typed", async ({
  browser,
  page: owner,
  project,
}) => {
  await owner.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  const page = await openPhone(browser, owner);
  await page.goto(`/projects/${project.id}?room=living`);
  const room = page.locator("polygon.room[data-id=living]");
  const width = page.getByRole("spinbutton", { name: "Breite des Raums in Zentimetern" });
  const toolbar = page.getByRole("button", { name: "Teilen" });
  const { width: screen, height } = page.viewportSize()!;
  await page.getByRole("button", { name: "Größe", exact: true }).tap();
  await expect(width).toHaveValue("500");
  // The room moves clear of the fields first.
  const place = async () => {
    const box = (await room.boundingBox())!;
    return [box.x, box.y, box.width, box.height].map(Math.round);
  };
  let before: number[] = [];
  await expect(async () => {
    before = await place();
    await page.waitForTimeout(250);
    expect(await place()).toEqual(before);
  }).toPass();

  await width.tap();
  await expect(toolbar).toBeVisible();
  await page.setViewportSize({ width: screen, height: 330 });
  await expect(toolbar).toBeHidden();
  await expect(width).toBeInViewport({ ratio: 1 });
  await expect(room).toBeInViewport({ ratio: 1 });

  // Afterwards the plan stands where it was.
  await page.setViewportSize({ width: screen, height });
  await expect(toolbar).toBeVisible();
  await expect.poll(place).toEqual(before);
  await page.setViewportSize({ width: screen, height: 330 });
  await expect(toolbar).toBeHidden();

  // On to the next field, and to a size the strip has to make room for.
  await width.fill("900");
  await width.press("Tab");
  await expect(page.getByRole("spinbutton", { name: "Tiefe des Raums" })).toBeFocused();
  await expect(room).toBeInViewport({ ratio: 1 });
  await expect(toolbar).toBeHidden();

  await page.context().close();
});
