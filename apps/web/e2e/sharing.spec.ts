import type { Page } from "@playwright/test";
import {
  API,
  expect,
  invitationLink,
  register,
  removeAccount,
  savedProject,
  test,
} from "./support/app.ts";

const sofa = {
  id: "sofa",
  name: "Sofa",
  dimensions: { width: 2000, depth: 900, height: 800 },
  position: { x: 2000, y: 1500 },
  rotation: 0,
  source: { type: "manual" },
};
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
  furniture: [sofa],
};

const share = async (page: Page, kind: "Ansehen" | "Mitplanen") => {
  await page.getByRole("button", { name: "Teilen", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Teilen" });
  await dialog
    .locator("section", { has: page.getByRole("heading", { name: kind }) })
    .getByRole("button", { name: "Link erstellen" })
    .click();
  const link = await dialog.getByRole("textbox", { name: `Link: ${kind}` }).inputValue();
  await dialog.getByRole("button", { name: "Schließen" }).click();
  return link;
};

test("create an account by invitation, sign out and sign in again", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const account = {
    name: "Carla",
    email: `e2e-${crypto.randomUUID()}@example.com`,
    password: "nur-fuer-die-tests",
  };
  // Without an account every page leads to signing in, and back afterwards.
  await page.goto("/catalog");
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(page.getByRole("button", { name: "Konto anlegen" })).toHaveCount(0);
  const invitation = invitationLink();
  await page.goto(`${invitation}?next=/catalog`);
  const form = page.locator("form");
  await form.getByLabel("Name").fill(account.name);
  await form.getByLabel("E-Mail-Adresse").fill(account.email);
  await form.getByLabel("Passwort").fill("kurz");
  await form.getByRole("button", { name: "Konto anlegen" }).click();
  await expect(page.getByRole("alert")).toContainText("mindestens 10 Zeichen");
  await form.getByLabel("Passwort").fill(account.password);
  await form.getByRole("button", { name: "Konto anlegen" }).click();
  await expect(page.getByRole("heading", { name: "Dein Katalog" })).toBeVisible();

  await page.getByRole("link", { name: "Carla" }).click();
  await expect(page.getByRole("button", { name: "Personen einladen" })).toHaveCount(0);
  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(invitation);
  await expect(page.getByText("Diese Einladung gilt nicht mehr.")).toBeVisible();
  await page.goto("/login");
  await form.getByLabel("E-Mail-Adresse").fill(account.email);
  await form.getByLabel("Passwort").fill("falsches-passwort");
  await form.getByRole("button", { name: "Anmelden" }).click();
  await expect(page.getByRole("alert")).toContainText("stimmt nicht");
  await form.getByLabel("Passwort").fill(account.password);
  await form.getByRole("button", { name: "Anmelden" }).click();
  await expect(page.getByRole("heading", { name: "Deine Wohnungen" })).toBeVisible();

  await page.goto("/account");
  await page.getByRole("button", { name: "Konto löschen …" }).click();
  await page.getByLabel("Zur Bestätigung dein Passwort").fill(account.password);
  await page.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await context.close();
});

test("an admin invites someone and can withdraw an invitation", async ({ browser }) => {
  const context = await browser.newContext();
  const admin = await register(context.request, "Chefin", "admin");
  const page = await context.newPage();
  await page.goto("/account");
  await page.getByRole("button", { name: "Personen einladen" }).click();

  const name = `Mama ${crypto.randomUUID().slice(0, 8)}`;
  await page.getByLabel("Einladung für").fill(name);
  await page.getByRole("button", { name: "Link erstellen" }).click();
  const link = page.getByRole("textbox", { name: `Link für ${name}` });
  const invitation = await link.inputValue();

  const other = await browser.newContext();
  const guest = await other.newPage();
  await guest.goto(invitation);
  await expect(guest.getByRole("button", { name: "Konto anlegen" })).toBeVisible();

  await page
    .getByRole("listitem")
    .filter({ hasText: name })
    .getByRole("button", { name: "Zurückziehen" })
    .click();
  await expect(link).toHaveCount(0);
  await guest.reload();
  await expect(guest.getByText("Diese Einladung gilt nicht mehr.")).toBeVisible();
  await removeAccount(context.request, admin);
  await context.close();
  await other.close();
});

test("a view link shows the plan without an account and without editing", async ({
  page,
  project,
  browser,
}) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}`);
  const link = await share(page, "Ansehen");

  const context = await browser.newContext();
  const guest = await context.newPage();
  await guest.goto(link);
  await expect(guest.getByText("Nur ansehen")).toBeVisible();
  await expect(guest.getByText("von Anna")).toBeVisible();
  await guest.getByRole("button", { name: "Sofa", exact: true }).click();
  await expect(guest.getByText("200 × 90 × 80 cm")).toBeVisible();
  await expect(guest.getByRole("button", { name: "Entfernen" })).toHaveCount(0);
  await guest.locator("body").press("Delete");
  await expect(guest.getByRole("button", { name: "Sofa", exact: true })).toBeVisible();
  await guest.goto(`/projects/${project.id}`);
  await expect(guest).toHaveURL(/\/login/);
  await context.close();
});

test("two people plan together without overwriting each other", async ({
  page,
  project,
  browser,
}) => {
  await page.request.patch(`${API}/projects/${project.id}`, { data: { plan } });
  await page.goto(`/projects/${project.id}`);
  const link = await share(page, "Mitplanen");

  const context = await browser.newContext();
  const ben = await register(context.request, "Ben");
  const other = await context.newPage();
  await other.goto(link);
  await other.getByRole("button", { name: "Mitplanen" }).click();
  await expect(other).toHaveURL(new RegExp(`/projects/${project.id}`));
  await expect(other.getByRole("button", { name: "Geteilt" })).toBeVisible();

  // Ben renames the sofa, Anna turns it, starting from the same state: both changes stay.
  await other.getByRole("button", { name: "Sofa", exact: true }).click();
  await other.getByRole("textbox", { name: "Name", exact: true }).first().fill("Bens Couch");
  await other.getByRole("textbox", { name: "Name", exact: true }).first().press("Tab");
  await savedProject(other, project.id);
  await page
    .getByRole("button", { name: /Sofa|Bens Couch/, exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Drehen 90°" }).click();
  await expect(page.getByRole("heading", { name: "Bens Couch" })).toBeVisible();
  const merged = await savedProject(page, project.id);
  expect(merged.plan.furniture[0]).toMatchObject({ name: "Bens Couch", rotation: 90 });

  // Both turn it in different ways: Anna decides.
  await expect(async () => {
    const stored = await savedProject(other, project.id);
    expect(stored.plan.furniture[0]).toMatchObject({ rotation: 90 });
  }).toPass();
  await page.request.patch(`${API}/projects/${project.id}`, {
    data: { plan: { ...plan, furniture: [{ ...sofa, name: "Bens Couch", rotation: 45 }] } },
  });
  await page.getByRole("button", { name: "+15°" }).click();
  await expect(page.getByRole("alert")).toContainText("Ihr habt dasselbe geändert.");
  await page.getByRole("button", { name: "Meinen Stand behalten" }).click();
  expect((await savedProject(page, project.id)).plan.furniture[0]).toMatchObject({ rotation: 105 });

  // Taken out of the project, Ben no longer finds it.
  await page.getByRole("button", { name: "Teilen", exact: true }).click();
  await page.getByRole("button", { name: "Ben entfernen" }).click();
  await expect(page.getByRole("button", { name: "Ben entfernen" })).toHaveCount(0);
  await other.goto("/");
  await expect(other.getByText("Noch kein Projekt.")).toBeVisible();
  await removeAccount(context.request, ben);
  await context.close();
});
