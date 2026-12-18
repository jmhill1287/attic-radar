# ── Build the app (web/) ──────────────────────────────────────────────────────
FROM node:24-alpine AS web

WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# ── Server dependencies ───────────────────────────────────────────────────────
FROM node:24-alpine AS server-deps

WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

# ── Runtime: the app at /, home at /config.json, keyed forecasts at /api ──────
FROM node:24-alpine

ENV NODE_ENV=production \
    PORT=3333 \
    WEB_ROOT=/app/web/dist

WORKDIR /app
COPY server/package.json ./server/
COPY server/src ./server/src
COPY --from=server-deps /app/server/node_modules ./server/node_modules
COPY --from=web /app/web/dist ./web/dist

USER node
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:3333/healthz || exit 1

CMD ["node", "server/src/node.js"]
