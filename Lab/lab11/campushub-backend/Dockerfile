# syntax=docker/dockerfile:1
# Production image for the CampusHub API.
# The build context is the workspace root (Lab/lab11), because the API depends on the
# @campushub/shared workspace package:
#   docker build -f campushub-backend/Dockerfile -t campushub-backend .

# ---- Stage 1: compile TypeScript (shared + backend) to plain JavaScript ----
FROM node:20-alpine AS build
WORKDIR /app

# Manifests first, so the dependency layer is reused until a manifest changes.
# client/package.json is needed only because the lockfile lists every workspace.
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY campushub-backend/package.json campushub-backend/
COPY client/package.json client/
# --ignore-scripts: the root postinstall builds shared/, whose sources are not copied yet.
RUN npm ci --ignore-scripts -w @campushub/shared -w campushub-backend

COPY shared/ shared/
COPY campushub-backend/ campushub-backend/
RUN npm run build -w @campushub/shared \
 && npm run build -w campushub-backend

# ---- Stage 2: minimal runtime with production dependencies only ----
FROM node:20-alpine AS runtime
ENV NODE_ENV=production \
    PORT=5000
WORKDIR /app

COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY campushub-backend/package.json campushub-backend/
COPY client/package.json client/
# --omit=dev is npm's current spelling of --only=production.
RUN npm ci --omit=dev --ignore-scripts -w @campushub/shared -w campushub-backend \
 && npm cache clean --force \
 && rm -rf client

COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/campushub-backend/dist campushub-backend/dist

WORKDIR /app/campushub-backend
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/v1/health" > /dev/null || exit 1
# Plain node, not `npm start`: npm would swallow SIGTERM and skip graceful shutdown.
CMD ["node", "dist/server.js"]
