# ── Build stage ───────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Copy local source (no internet clone needed)
COPY . .

RUN npm ci && \
    node patch.js && \
    npx browserify -t brfs app/core/entry/entry.js -p [ glslify-require ] -o dist/bundle.js && \
    npx uglifyjs dist/bundle.js -m -o dist/bundle.js

# ── Runtime stage ─────────────────────────────────────────────────────────────
FROM node:20-alpine

WORKDIR /app

RUN npm install -g http-server

COPY --from=builder /app .

EXPOSE 3333

CMD ["http-server", ".", "-p", "3333", "-c-1"]