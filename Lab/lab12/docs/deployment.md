# CampusHub: Deployment (Lab 11)

## Live production URLs

| What                  | URL                                                    |
| --------------------- | ------------------------------------------------------ |
| Live application      | https://campushub-web-3y5o.onrender.com (Render static site `campushub-web`)  |
| Live API health check | https://campushub-api-ghsb.onrender.com/api/v1/health (Render `campushub-api`) |

The API runs on Render's free plan, which sleeps after about 15 minutes without
traffic. The first request after that takes up to a minute while it wakes up; open
the health check URL first.

## Architecture

```mermaid
flowchart LR
  user([Browser]) -->|HTTPS| web["campushub-web<br/>Render static site<br/>(Vite build, CDN)"]
  user -->|"HTTPS + Bearer token<br/>CORS: CLIENT_ORIGIN"| api["campushub-api<br/>Render web service<br/>(Docker, node:20-alpine)"]
  api -->|"mongodb+srv (TLS)"| db[("MongoDB Atlas<br/>M0 cluster")]
```

Locally, `docker-compose.yml` runs the same API image with `mongo:latest` and serves
the SPA from nginx. nginx proxies `/api` to the API, so in compose the browser only
ever talks to one origin:

```mermaid
flowchart LR
  browser([Browser]) -->|":3000"| nginx["frontend<br/>nginx:alpine"]
  nginx -->|"/api → backend:5000"| backend["backend<br/>campushub-backend image"]
  backend -->|"mongo:27017"| mongo[("mongo<br/>mongo:latest")]
  seed["seed (one-off)"] --> mongo
```

## Container images

| Image               | Dockerfile                     | Stages                                                                                           |
| ------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------ |
| `campushub-backend` | `campushub-backend/Dockerfile` | build: `tsc` for shared + backend → `dist/`; runtime: `node:20-alpine`, `npm ci --omit=dev`, non-root `node` user, HEALTHCHECK |
| `campushub-client`  | `client/Dockerfile`            | build: Vite bundle; runtime: `nginx:alpine` with SPA fallback and `/api` proxy                   |

Both build from the workspace root, because they depend on the
`@campushub/shared` package:

```bash
docker build -f campushub-backend/Dockerfile -t campushub-backend .
docker build -f client/Dockerfile -t campushub-client --build-arg VITE_AUTH_TOKEN=<token> .
```

`npm ci --omit=dev` is npm's current spelling of the `--only=production` flag that
the lab names.

## Local stack (docker compose)

```bash
cp .env.example .env
# JWT_SECRET: openssl rand -hex 32
# VITE_AUTH_TOKEN: JWT_SECRET=<same value> npm run token -w campushub-backend -- user-456
docker compose up --build
```

- App: http://localhost:3000
- API health: http://localhost:5000/api/v1/health. On macOS, AirPlay Receiver holds
  port 5000. Either switch it off (System Settings → General → AirDrop & Handoff) or
  set `API_HOST_PORT=5050` in `.env`.
- `seed` runs once before `backend` starts. It loads the catalogue and clears old
  reservations.
- Verified on 2026-12-14: all four services healthy, seed exited 0, and the Playwright
  suite passed 5/5 through nginx → backend → mongo. The evidence is in
  [`deployment/compose-verification.txt`](deployment/compose-verification.txt).

## Cloud deployment (Render Blueprint + MongoDB Atlas)

`render.yaml` defines both services. Render rebuilds them on every push to `lab11`.

1. **Atlas:**
   - Create an M0 cluster (AWS, us-west-2) and a database user.
   - Network Access: allow `0.0.0.0/0`. Render's free plan has no fixed outbound IPs.
   - Copy the `mongodb+srv://…/campushub` URI.
2. **Render:**
   - New → Blueprint → `kemmeidev/CS5500`, branch `lab11`, Blueprint path `Lab/lab11/render.yaml`.
   - Fill in the `sync: false` values when Render prompts for them.
3. **Seed Atlas once** from a workstation. The seed refuses `NODE_ENV=production`, so it runs as development:
   ```bash
   cd campushub-backend
   NODE_ENV=development MONGODB_URI='<atlas uri>' npm run seed
   ```
4. **Close the CORS loop:**
   - Set `CLIENT_ORIGIN` on the API to the static site's URL.
   - Set `VITE_API_BASE_URL` on the static site to `<api url>/api/v1`.
   - Redeploy both.

### Production environment variables

| Service         | Variable            | Value                                                     |
| --------------- | ------------------- | --------------------------------------------------------- |
| `campushub-api` | `NODE_ENV`          | `production` (set in `render.yaml`)                       |
| `campushub-api` | `MONGODB_URI`       | Atlas connection string (secret)                          |
| `campushub-api` | `JWT_SECRET`        | `openssl rand -hex 32` (secret, at least 32 characters)   |
| `campushub-api` | `CLIENT_ORIGIN`     | `https://campushub-web-3y5o.onrender.com`: an exact origin with no trailing slash |
| `campushub-api` | `PORT`              | Injected by Render                                        |
| `campushub-web` | `VITE_API_BASE_URL` | `https://campushub-api-ghsb.onrender.com/api/v1` |
| `campushub-web` | `VITE_AUTH_TOKEN`   | `npm run token -- user-456 STUDENT 2160`, signed with the API's `JWT_SECRET` |
| `campushub-web` | `NODE_VERSION`      | `20` (set in `render.yaml`)                               |

## CORS and environment audit

- The API sends `Access-Control-Allow-Origin` only to origins listed in
  `CLIENT_ORIGIN` (`src/middleware/cors.ts`). It never sends `*` and never reflects an
  unlisted origin. Preflights cover `GET, POST, PATCH` with `Authorization, Content-Type`.
- Unit coverage: `src/routes/__tests__/cors.routes.test.ts` tests an allowed origin, an
  unlisted origin, a request without an Origin header, and preflights from both kinds of origin.
- Live checks against the deployed API (full output in
  [`deployment/live-verification.txt`](deployment/live-verification.txt)):

| Request                                                     | Result                                                       |
| ----------------------------------------------------------- | ------------------------------------------------------------ |
| `GET /api/v1/health` with `Origin:` the live app            | `200`, `access-control-allow-origin: https://campushub-web-3y5o.onrender.com` |
| `GET /api/v1/health` with `Origin: https://evil.example`    | `200`, **no** `access-control-allow-origin`: the browser blocks it |
| `OPTIONS /api/v1/reservations` preflight from the live app  | `204`, methods `GET, POST, PATCH, OPTIONS`, headers `Authorization, Content-Type` |
| `POST /api/v1/reservations` without a token                 | `401 UNAUTHORIZED`: CORS opens the browser path, not the auth |
| `GET /api/v1/health`                                        | `"environment":"production"`: `NODE_ENV` is set           |

- Secrets live only in the Render dashboard (`sync: false`) and in git-ignored `.env`
  files. `.dockerignore` keeps every `.env` out of the build context.

## Live end-to-end confirmation

The Playwright suite from Lab 9 runs unchanged against the deployed stack:

```bash
LIVE_APP_URL=https://campushub-web-3y5o.onrender.com \
E2E_API_URL=https://campushub-api-ghsb.onrender.com/api/v1 \
E2E_JWT_SECRET=<the API's JWT_SECRET> \
npm run test:e2e:live
```

```text
Running 5 tests using 1 worker

  ✓  1 [chromium] › e2e/reservation.spec.ts:61:3 › Feature: Campus Resource Reservation Engine › Scenario: Student successfully reserves an available study room (1.6s)
  ✓  2 [chromium] › e2e/reservation.spec.ts:101:3 › Feature: Campus Resource Reservation Engine › Scenario: Student receives conflict alert on double-booking (1.5s)
  ✓  3 [chromium] › e2e/reservation.spec.ts:142:3 › Feature: Campus Resource Reservation Engine › Scenario: Student cancels an existing reservation (1.6s)
  ✓  4 [chromium] › e2e/reservation.spec.ts:176:3 › Feature: Campus Resource Reservation Engine › Scenario: Student cannot submit a booking that ends before it starts (691ms)
  ✓  5 [chromium] › e2e/reservation.spec.ts:206:3 › Feature: Campus Resource Reservation Engine › Scenario: Student cannot select an unavailable resource (586ms)

  5 passed (6.5s)
```

Scenario 1 books Study Room 302 through the public web interface, and the API stores it
in MongoDB Atlas. The screenshot shows the confirmation on the live site:

![Reservation created on the live site](deployment/live-reservation-created.png)

The double-booking scenario shows the API's 409 conflict on the live site as well:
[`deployment/live-conflict-alert.png`](deployment/live-conflict-alert.png). Every test
cancels what it booked, so the live data is left clean.

## Known limitations

- **No login flow.** The SPA signs in with the one `VITE_AUTH_TOKEN` baked into its
  bundle, so anyone who opens the site can read that token and act as `user-456`
  until it expires (90 days at most; the minting script allows up to 120). The token is
  a STUDENT token, so the API's ownership checks still limit it to that user's data.
  To end its access early, rotate `JWT_SECRET`. The fix is a real identity provider.
- **Node 20** is the image base the lab names. It reached end-of-life in April 2026;
  `node:22-alpine` is the drop-in upgrade.
- **Cold starts** on Render's free plan (see above).
