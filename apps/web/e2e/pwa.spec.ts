import { createServer, request as forward } from "node:http";
import type { AddressInfo } from "node:net";
import { API, expect, savedProject, signIn, test } from "./support/app.ts";

test.use({ serviceWorkers: "allow" });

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
      id: "sofa",
      name: "Sofa",
      dimensions: { width: 2000, depth: 900, height: 800 },
      position: { x: 2000, y: 1500 },
      rotation: 0,
      source: { type: "manual" },
    },
  ],
};

test.beforeEach(async ({ page }) => {
  const type = (await page.request.get("/sw.js")).headers()["content-type"];
  test.skip(
    !type?.includes("javascript"),
    "The service worker only exists in a production build (CI=1).",
  );
});

test("open a plan without a connection and keep the changes made there", async ({
  page,
  project,
  context,
  account,
}) => {
  const worker = await page.request.get("/sw.js");
  expect(worker.headers()["cache-control"]).toContain("no-cache");
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });

  await page.goto("/");
  const manifest = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(await (await page.request.get(manifest!)).json()).toMatchObject({
    name: "zuhause",
    display: "standalone",
  });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  // From the second visit on the worker answers, and keeps what it sees.
  await page.reload();
  await page.getByRole("link", { name: project.name }).click();
  await expect(page.getByRole("button", { name: "Sofa", exact: true })).toBeVisible();

  await context.setOffline(true);
  await page.goto("/");
  await expect(page.getByText("Du bist offline")).toBeVisible();
  await page.getByRole("link", { name: project.name }).click();
  await page.getByRole("button", { name: "Sofa", exact: true }).click();
  await page.getByRole("button", { name: "Drehen 90°" }).click();
  await expect(page.getByText("Offline, wird später gespeichert")).toBeVisible();

  // Closed and opened again, still offline: the change is there, and is sent once online.
  await page.reload();
  await expect(page.getByText("Offline, wird später gespeichert")).toBeVisible();
  await context.setOffline(false);
  expect((await savedProject(page, project.id)).plan.furniture[0]).toMatchObject({ rotation: 90 });

  // Signing out leaves nothing personal on the device.
  await page.goto("/account");
  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(
    await page.evaluate(async () => {
      const cache = await caches.open("zuhause-data");
      const kept = (await cache.keys()).map((r) => new URL(r.url).pathname);
      return [...kept.filter((p) => !p.endsWith("get-session")), ...Object.keys(localStorage)];
    }),
  ).toEqual([]);
  // The fixture deletes the account and has to be signed in for that.
  await signIn(context.request, account);
});

/** The app behind a server that can change its service worker, as a release does. */
async function releasableApp() {
  let released = false;
  const server = createServer((req, res) => {
    const headers = { ...req.headers, "if-none-match": "" };
    const upstream = forward({ port: 3001, path: req.url, method: req.method, headers }, (from) => {
      if (req.url !== "/sw.js") {
        res.writeHead(from.statusCode!, from.headers);
        return from.pipe(res);
      }
      const { "content-length": _, ...rest } = from.headers;
      res.writeHead(from.statusCode!, rest);
      from.on("end", () => res.end(released ? "\n// next release" : ""));
      return from.pipe(res, { end: false });
    });
    req.pipe(upstream);
  });
  await new Promise<void>((done) => server.listen(0, done));
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    release: () => (released = true),
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

test("a new version waits until the person updates", async ({ page }) => {
  const app = await releasableApp();
  await page.goto(`${app.url}/account`);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  const upToDate = page.getByText("Neue Versionen werden dir hier angeboten.");
  await expect(upToDate).toBeVisible();

  // The app looks for a new version when it comes back to the front.
  app.release();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const notice = page.getByRole("status").filter({ hasText: "Es gibt eine neue Version." });
  await expect(notice).toBeVisible();

  // Put off, it stays available on the account page.
  await notice.getByRole("button", { name: "Später" }).click();
  await expect(notice).toHaveCount(0);
  const reloaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Aktualisieren" }).click();
  await reloaded;
  await expect(upToDate).toBeVisible();
  app.close();
});
