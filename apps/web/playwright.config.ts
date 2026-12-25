import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: the web app and the API against a real Postgres.
 * Locally they reuse `bun run dev` if it is running and drive the installed Google Chrome;
 * CI builds the web app, starts both servers and uses Playwright's Chromium.
 */
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3001",
    trace: "retain-on-failure",
    locale: "de-DE",
    // Only pwa.spec.ts is about the service worker; elsewhere it would answer for the server.
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        // Developers use their installed Chrome instead of downloading Playwright's browsers.
        ...(CI ? {} : { channel: "chrome" }),
      },
    },
  ],
  webServer: [
    {
      command: "bun run --cwd ../../services/api start",
      url: "http://localhost:3000/health",
      reuseExistingServer: !CI,
      // Uploaded floor plans go to a throwaway folder, not the developer's images.
      env: { IMAGE_DIR: "../../apps/web/test-results/images" },
    },
    {
      command: CI ? "bun run build && PORT=3001 bun run preview" : "bun run dev",
      url: "http://localhost:3001",
      reuseExistingServer: !CI,
      timeout: 180_000,
    },
  ],
});
