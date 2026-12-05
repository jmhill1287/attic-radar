# ── Build stage: the new app (web/) ───────────────────────────────────────────
FROM node:24-alpine AS web

WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# ── Build stage: bundle the classic radar app ─────────────────────────────────
FROM node:24-alpine AS builder

WORKDIR /app

# build tools are regular dependencies; --omit=dev skips Electron and ESLint
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .
RUN npx browserify -t brfs app/core/entry/entry.js -p [ glslify-require ] -o dist/bundle.js && \
    npx uglifyjs dist/bundle.js -m -o dist/bundle.js && \
    rm -rf node_modules web

# ── Server dependencies ───────────────────────────────────────────────────────
FROM node:24-alpine AS server-deps

WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

# ── Runtime: new app at /, classic radar at /classic/, proxy at /proxy ────────
FROM node:24-alpine

ENV NODE_ENV=production \
    PORT=3333 \
    STATIC_ROOT=/app \
    WEB_ROOT=/app/web/dist

WORKDIR /app
COPY --from=builder /app ./
COPY --from=web /app/web/dist ./web/dist
COPY --from=server-deps /app/server/node_modules ./server/node_modules

USER node
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:3333/healthz || exit 1

CMD ["node", "server/src/node.js"]
