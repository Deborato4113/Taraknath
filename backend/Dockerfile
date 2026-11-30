# Backend API image (Express + Prisma). Three targets in one file:
#   migrate → has the Prisma CLI; used by the one-shot `db push` job and seeding
#   prod    → slim runtime image (the API and the MQTT worker both run from it)
# Build:  docker build -t taraknath-backend --target prod backend

# ── base: all dependencies + generated Prisma client ─────────────────
FROM node:20-alpine AS base
WORKDIR /app
RUN apk add --no-cache openssl
# The schema is copied BEFORE installing so the package's postinstall hook
# (`prisma generate`) works, and Prisma downloads its engines (query engine +
# schema engine) now, at build time, as root — not at runtime as "node".
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY src ./src

# ── migrate: schema sync + seeding tool ──────────────────────────────
# `db push` only ADDS/ALTERS to match schema.prisma and refuses to drop data
# without an explicit flag. Never add --force-reset / --accept-data-loss here.
FROM base AS migrate
USER node
CMD ["npx", "prisma", "db", "push", "--skip-generate"]

# ── prod: runtime image ──────────────────────────────────────────────
FROM node:20-alpine AS prod
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
# The generated client (and its query engine, built for this Alpine image)
COPY --from=base /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=base /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY prisma ./prisma
COPY src ./src
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/health >/dev/null || exit 1
CMD ["node", "src/server.js"]
