# syntax=docker/dockerfile:1
# Production image for the CampusHub SPA: Vite build served by nginx.
# The build context is the workspace root (Lab/lab12):
#   docker build -f client/Dockerfile -t campushub-client .

# ---- Stage 1: build the static bundle ----
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY campushub-backend/package.json campushub-backend/
COPY client/package.json client/
RUN npm ci --ignore-scripts -w @campushub/shared -w client

COPY shared/ shared/
COPY client/ client/

# Vite inlines VITE_* at build time. The default /api/v1 is same-origin: nginx below
# proxies it to the API. VITE_AUTH_TOKEN is a dev stand-in for login and ends up in
# the public bundle (see docs/deployment.md, "Known limitations").
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_AUTH_TOKEN
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_AUTH_TOKEN=${VITE_AUTH_TOKEN}
RUN npm run build -w @campushub/shared \
 && npm run build -w client

# ---- Stage 2: static file server ----
FROM nginx:alpine AS runtime
# The official image renders /etc/nginx/templates/*.template with envsubst at start.
ENV API_UPSTREAM=http://backend:5000
COPY client/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/client/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ > /dev/null || exit 1
