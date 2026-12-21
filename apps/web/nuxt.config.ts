// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2026-12-01",
  devtools: { enabled: true },
  // Headless components: behaviour, a11y and structural CSS only; all visuals are ours.
  modules: ["akaza-ui/nuxt"],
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
      ],
    },
  },
  runtimeConfig: {
    public: {
      // Base URL of the API as seen by the browser. Native builds set an absolute URL.
      apiBase: "/api",
    },
  },
  routeRules: {
    // Forward /api to the API service in dev and when served by Nuxt's server.
    "/api/**": { proxy: `${process.env.API_URL ?? "http://localhost:3000"}/api/**` },
  },
  typescript: {
    strict: true,
  },
});
