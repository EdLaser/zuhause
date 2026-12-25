import { devices, type Browser, type Page } from "@playwright/test";

/** A phone signed in as whoever is signed in on `page`. Close its context when done. */
export async function openPhone(browser: Browser, page: Page, device = "iPhone 14") {
  const { viewport, userAgent, deviceScaleFactor } = devices[device]!;
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
    viewport,
    userAgent,
    deviceScaleFactor,
    hasTouch: true,
    isMobile: true,
  });
  return context.newPage();
}

export type Finger = [x: number, y: number];

/** Puts fingers down one after the other, moves them in steps and lifts them. */
export async function fingers(page: Page, from: Finger[], to: Finger[]) {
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
