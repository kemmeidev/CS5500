# CampusHub

CampusHub is a campus resource reservation system. Students browse study rooms,
equipment and labs, book a time slot, and cancel bookings. Double-booking is rejected
with a clear conflict message. It was built over twelve CS5500 labs as an
agent-assisted, test-driven TypeScript project. The current code is in
[`Lab/lab12/`](Lab/lab12/); each earlier lab is kept in its own folder.

| | |
| --- | --- |
| **Screencast** | [Watch the walkthrough video](https://northeastern-my.sharepoint.com/:v:/g/personal/nakamoto_k_northeastern_edu/IQBM1zha0xlITbq5i8zTHMEQAbn2ME--Oet77l-L18K5mtY) |
| **Live application** | https://campushub-web-3y5o.onrender.com |
| **Live API health check** | https://campushub-api-ghsb.onrender.com/api/v1/health |
| API contract | [`Lab/lab12/campushub-backend/docs/openapi.yaml`](Lab/lab12/campushub-backend/docs/openapi.yaml) (OpenAPI 3.0) |
| Deployment guide | [`Lab/lab12/docs/deployment.md`](Lab/lab12/docs/deployment.md) |
| Final audit | [`Lab/lab12/docs/audit.md`](Lab/lab12/docs/audit.md) |

The API runs on Render's free plan and sleeps after about 15 idle minutes. The first
request after that can take up to a minute, so open the health check URL first.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    spa["React 19 SPA<br/>(Vite, TypeScript)"]
  end
  subgraph Render
    web["campushub-web<br/>static site (CDN)"]
    api["campushub-api<br/>Express 5 in Docker<br/>(node:20-alpine)"]
  end
  db[("MongoDB Atlas<br/>M0 cluster")]

  web -- serves bundle --> spa
  spa -- "HTTPS /api/v1 + Bearer JWT<br/>(CORS: CLIENT_ORIGIN)" --> api
  api -- "Mongoose (TLS)" --> db
```

The backend follows a strict three-tier design. Imports flow one way only:

```mermaid
flowchart LR
  r["routes/<br/>paths + guards"] --> c["controllers/<br/>req → one service → res"] --> s["services/<br/>business rules, Mongoose"] --> m["models/<br/>schemas"]
  mw["middleware/<br/>auth · CORS · sanitize · errors"] -.-> r
```

| Package | Role |
| --- | --- |
| `shared/` (`@campushub/shared`) | API contract types and enums, declared once and used by both sides |
| `campushub-backend/` | REST API under `/api/v1`: JWT authentication and ownership checks, reservation conflict detection, NoSQL-injection guard, CORS allowlist |
| `client/` | React SPA. Components use hooks, hooks call one typed API module (`src/api/campushubApi.ts`) |
| `e2e/` | Playwright BDD suite; Gherkin scenarios in `e2e/scenarios/*.feature` |

## Local setup

Prerequisites:
- Node.js 20.19 or later (22 recommended)
- Docker Desktop, for option A

All commands run from `Lab/lab12/`.

### Option A: Docker (full stack, closest to production)

```bash
cd Lab/lab12
cp .env.example .env
# Fill in .env:
#   JWT_SECRET=$(openssl rand -hex 32)
#   VITE_AUTH_TOKEN: JWT_SECRET=<that value> npm run token -w campushub-backend -- user-456
#   (minting the token needs `npm install` once)
docker compose up --build
```

| Service | URL |
| --- | --- |
| App (nginx; proxies `/api` to the API) | http://localhost:3000 |
| API | http://localhost:5000/api/v1/health |
| MongoDB | `mongodb://localhost:27017/campushub` |

A one-off `seed` container loads the resource catalogue before the API starts. Stop
the stack with `docker compose down`; add `-v` to also delete the database volume.

On macOS, **AirPlay Receiver uses port 5000**. Either turn it off (System Settings →
General → AirDrop & Handoff), or set `API_HOST_PORT=5050` in `.env`.

### Option B: Node (hot reload for development)

```bash
cd Lab/lab12
npm install                                   # one install for all workspaces; builds shared/
cp campushub-backend/.env-example campushub-backend/.env   # then set JWT_SECRET
brew services start mongodb-community         # or: docker compose up -d mongo
npm run seed -w campushub-backend
npm run token -w campushub-backend -- user-456 # paste into client/.env.local as VITE_AUTH_TOKEN=…
npm run dev -w campushub-backend              # API on :5000
npm run dev -w client                         # SPA on :5173, proxies /api to :5000
```

### Tests and quality gates

```bash
npm test                 # backend Jest with coverage gate (≥80%) + Playwright E2E
npm run typecheck        # every workspace + e2e/
npm run lint             # ESLint (incl. eslint-plugin-security) + oxlint
npm run test:e2e:ui      # Playwright UI mode
npx playwright install chromium   # once, after a fresh clone
```

The E2E suite starts its own API on an in-memory MongoDB, so it needs no database and
never touches your data. Ports 3000 and 5173 must be free.

## Environment variables

Secrets are never committed. Each place that needs them has a git-ignored file with a
committed `*.example` template:

| Variable | Where | Required | Purpose |
| --- | --- | --- | --- |
| `PORT` | backend `.env` | yes | API port (5000 locally; Render injects its own) |
| `NODE_ENV` | backend `.env` | yes | `development` \| `test` \| `production`. The seed script refuses `production` |
| `MONGODB_URI` | backend `.env` | yes | Mongo connection string (`mongodb://127.0.0.1:27017/campushub` locally; Atlas `mongodb+srv://…` in production) |
| `JWT_SECRET` | backend `.env`, root `.env` (compose) | yes | HS256 key, at least 32 characters: `openssl rand -hex 32` |
| `CLIENT_ORIGIN` | backend `.env` | no | Comma-separated exact origins allowed by CORS. Empty locally (same-origin proxy); the live app URL in production |
| `VITE_API_BASE_URL` | client build | no | API base URL; default `/api/v1` (same origin). The full `https://…/api/v1` in production |
| `VITE_AUTH_TOKEN` | `client/.env.local`, root `.env` (compose) | yes | The signed-in user's token, from `npm run token -- <userId> [ROLE] [hours]` |
| `API_HOST_PORT`, `WEB_HOST_PORT` | root `.env` (compose) | no | Host ports for the API (default 5000) and the app (default 3000) |

Files: `campushub-backend/.env-example`, `Lab/lab12/.env.example`. The Vite client
reads `client/.env.local`.

`VITE_*` values are compiled into the public bundle. There is no login flow yet, so the
demo token is visible to anyone who opens the site. It is a STUDENT token, so the API's
ownership checks limit it to that user's own data. See "Known limitations" in
[`deployment.md`](Lab/lab12/docs/deployment.md).

## Deployment

`render.yaml` is a Render Blueprint with two services:
- `campushub-api`: the Docker image from `campushub-backend/Dockerfile`
- `campushub-web`: the Vite build as a static site with SPA rewrites

The database is MongoDB Atlas (M0), accessed by a user with `readWrite` on `campushub`
only. Render redeploys on every push to the deploy branch. Secrets (`MONGODB_URI`,
`JWT_SECRET`, `VITE_AUTH_TOKEN`) and the two cross-service URLs are `sync: false`
values set in the Render dashboard. Step-by-step instructions, the CORS audit and the
live E2E evidence are in [`Lab/lab12/docs/deployment.md`](Lab/lab12/docs/deployment.md).

## Repository map

| Folder | Lab | What it added |
| --- | --- | --- |
| `Lab/lab1` | 1 | Express + TypeScript skeleton, `AGENTS.md` context rules |
| `Lab/lab2` | 2 | Design-first OpenAPI contract and tooling |
| `Lab/lab3` | 3 | MongoDB persistence (Mongoose), seed data |
| `Lab/lab4` | 4 | Filters, cancellation, conflict rules; prompt steering log |
| `Lab/lab5` | 5 | React client with explicit loading and error states |
| `Lab/lab6` | 6 | Context pruning, npm workspace, shared contract types, refactors |
| `Lab/lab7` | 7 | Jest + Supertest with in-memory MongoDB, 80% coverage gate |
| `Lab/lab8` | 8 | GitHub Actions CI with an agent auto-heal job |
| `Lab/lab9` | 9 | Playwright BDD end-to-end suite |
| `Lab/lab10` | 10 | OWASP security audit: JWT authorization, sanitization, security lint |
| `Lab/lab11` | 11 | Docker images, docker compose, Render + Atlas deployment, CORS |
| `Lab/lab12` | 12 | Final audit, prompt trajectory report, this README |

Contributor rules (coding standards, layer boundaries, verification steps) live in
`Lab/lab12/AGENTS.md` and each package's `AGENTS.md`; read them before changing code.
How those rules evolved is described in
[`Lab/lab12/docs/prompt-trajectory-report.md`](Lab/lab12/docs/prompt-trajectory-report.md).
