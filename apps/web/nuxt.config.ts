import { version } from "./package.json";
import { DATA_CACHE } from "./app/utils/offline";

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2026-12-01",
  devtools: { enabled: true },
  // Headless components: behaviour, a11y and structural CSS only; all visuals are ours.
  modules: ["akaza-ui/nuxt", "@vite-pwa/nuxt"],
  // Client-side app: the editor needs no server rendering, and a static build
  // (`nuxt generate`) is what native iOS/Android shells will wrap later.
  ssr: false,
  css: ["~/assets/css/main.css"],
  app: {
    head: {
      htmlAttrs: { lang: "de" },
      title: "zuhause",
      meta: [
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { name: "theme-color", content: "#ffffff" },
        { name: "apple-mobile-web-app-title", content: "zuhause" },
      ],
      link: [
        { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      ],
    },
  },
  runtimeConfig: {
    public: {
      // Base URL of the API as seen by the browser. Native builds set an absolute URL.
      apiBase: "/api",
      version,
    },
  },
  routeRules: {
    // Forward /api to the API service in dev and when served by Nuxt's server.
    "/api/**": { proxy: `${process.env.API_URL ?? "http://localhost:3000"}/api/**` },
    // Browsers must always ask for the current service worker, or updates would never arrive.
    "/sw.js": { headers: { "cache-control": "no-cache" } },
  },
  // Installable app that also opens without a connection. Only in production builds: in dev a
  // service worker would keep serving old code.
  pwa: {
    // A new version waits until the person agrees (see AppUpdate.vue) instead of reloading a plan.
    registerType: "prompt",
    client: { installPrompt: true, periodicSyncForUpdates: 60 * 60 },
    manifest: {
      id: "/",
      name: "zuhause",
      short_name: "zuhause",
      description: "Räume zeichnen, Möbel mit echten Maßen hineinstellen und sehen, ob sie passen.",
      lang: "de",
      start_url: "/",
      display: "standalone",
      theme_color: "#ffffff",
      background_color: "#f4f4f1",
      categories: ["lifestyle", "productivity"],
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
      shortcuts: [{ name: "Katalog", url: "/catalog" }],
    },
    // Every address opens the same page; it is rendered by the server, so it is not a file.
    additionalManifestEntries: [{ url: "/", revision: Date.now().toString(36) }],
    generateSW: {
      globPatterns: ["**/*.{js,css,woff2,svg,png}"],
      // Reading PDFs takes a large library that is only needed to upload one, which is online.
      globIgnores: ["**/pdf*"],
      navigateFallback: "/",
      navigateFallbackDenylist: [/^\/api\//],
      cleanupOutdatedCaches: true,
      runtimeCaching: [
        {
          // What was last loaded can still be read without a connection. Changes always go to
          // the server. The cache is personal: useSession empties it when someone signs out.
          urlPattern: /\/api\/(projects|catalog|palettes|shared|auth\/get-session)(\/|\?|$)/,
          method: "GET",
          handler: "NetworkFirst",
          options: {
            cacheName: DATA_CACHE,
            networkTimeoutSeconds: 6,
            cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
          },
        },
      ],
    },
  },
  typescript: {
    strict: true,
  },
});
