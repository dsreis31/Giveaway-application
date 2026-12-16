# Production image. The database lives in /data: mount a persistent volume there.
# Full image for building: it includes python3/make/g++ in case the SQLite driver compiles from source.
FROM node:22-bookworm AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data PORT=3000
# No VOLUME/USER lines: hosts like Railway mount their own volume at /data (root-owned).
RUN mkdir -p /data
COPY --from=build /app ./
EXPOSE 3000
# Hosts like Railway/Render pass the port in $PORT.
CMD ["sh", "-c", "npx next start -p ${PORT:-3000}"]
