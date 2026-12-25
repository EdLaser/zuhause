# The API. Build from the repository root: docker build -f services/api/Dockerfile .
FROM oven/bun:1.4.5-alpine
WORKDIR /app
ENV NODE_ENV=production

# Dependencies first, so they are only installed again when they change.
COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
COPY services/api/package.json services/api/
RUN bun install --frozen-lockfile --production --ignore-scripts --filter @zuhause/api

COPY tsconfig.base.json ./
COPY packages/core packages/core
COPY services/api services/api

# Uploaded floor plans; mount a volume here. It takes over this owner when it is created.
ENV IMAGE_DIR=/data/images
RUN mkdir -p "$IMAGE_DIR" && chown -R bun:bun /data
USER bun

ENV PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=6 \
  CMD wget -qO- "http://127.0.0.1:$PORT/health" >/dev/null || exit 1

WORKDIR /app/services/api
# Migrations run before every start. If one fails, the API does not start on a wrong schema.
CMD ["sh", "-c", "bun src/db/migrate.ts && exec bun src/index.ts"]
