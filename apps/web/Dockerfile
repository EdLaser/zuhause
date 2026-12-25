# The web app. Build from the repository root: docker build -f apps/web/Dockerfile .
FROM oven/bun:1.4.5-alpine AS bun

# Nuxt builds with Node, as in development; Bun installs the dependencies.
FROM node:24-alpine AS build
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app

# Dependencies first, so they are only installed again when they change.
COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
COPY services/api/package.json services/api/
RUN bun install --frozen-lockfile --ignore-scripts --filter @zuhause/web

COPY tsconfig.base.json ./
COPY packages/core packages/core
COPY apps/web apps/web

# Where the web app's server finds the API. Nuxt writes it into the build, so changing it later
# needs a new build, not just a restart.
ARG API_URL=http://zuhause-api:3000
ENV API_URL=$API_URL NUXT_TELEMETRY_DISABLED=1
RUN cd apps/web && bun run postinstall && bun run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build --chown=node:node /app/apps/web/.output ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=6 \
  CMD wget -qO- "http://127.0.0.1:$PORT/icon.svg" >/dev/null || exit 1
CMD ["node", "server/index.mjs"]
