# CampusHub: Final System & Codebase Audit (Lab 12, Part 1)

This audit covers all four layers of the application. Every result below comes from
a command that was run; its raw output is in [`audit/`](audit/).

| Layer                                   | Verdict                                                                 | Evidence                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Architecture & separation of concerns   | **Pass**: no layer violations                                            | greps below                                                              |
| Test coverage integrity                 | **Pass**: `npm test` 125 + 5 passed, 0 failed; gated coverage 100%     | [`audit/npm-test.txt`](audit/npm-test.txt), [`audit/coverage-all-src.txt`](audit/coverage-all-src.txt) |
| Security & containerization             | **Pass**: compose builds and runs clean; no secret in git or in an image | [`audit/docker-compose.txt`](audit/docker-compose.txt), [`audit/secret-scan.txt`](audit/secret-scan.txt) |
| Live system status                      | **Pass**: app and API up on Render, data from Atlas                     | [`audit/live-status.txt`](audit/live-status.txt)                         |

## 1. Architecture & separation of concerns

### Backend: Routes → Controllers → Services (→ Models)

`campushub-backend/AGENTS.md` defines the layers and the one-way import direction.
I checked each rule against `src/` with greps, not by reading:

| Rule                                                        | Check                                                                     | Result |
| ----------------------------------------------------------- | ------------------------------------------------------------------------- | ------ |
| Routes hold no handler bodies                               | `grep -n "=>" src/routes/*.ts` (non-test)                                 | 0 hits: every route is `router.<verb>(path, guards…, controller)` |
| Routes import only express, controllers, middleware        | `grep -n import src/routes/*.ts`                                          | Pass |
| Controllers make no DB calls, use no `try/catch` or `next` | `grep -nE "mongoose\|models/\|try \{\|next" src/controllers/*.ts`         | 0 hits |
| Each controller handler calls exactly one service          | Read the 5 handlers (`health`, `resource`, three `reservation`)           | Pass: one `await <service>(…)`, then `res.status().json()` |
| Services know nothing of HTTP                               | `grep -nE "express\|res\.\|status\(\|req\." src/services/*.ts`            | 0 hits |
| Models never import upward                                  | `grep -nE 'from "\.\./(services\|controllers\|routes)' src/models/*.ts`   | 0 hits |
| Middleware never touches models                             | `grep -n "models/" src/middleware/*.ts`                                   | 0 hits |
| No `any` / `@ts-ignore` / `@ts-expect-error`                | `grep -rnE ": any\b\|as any\|@ts-ignore\|@ts-expect-error" src` (non-test) | 0 hits; ESLint enforces it too (`npm run lint`, `--max-warnings 0`) |

Cross-cutting concerns sit in `middleware/`, outside the three tiers:
- `errorHandler.ts` is the only place errors become HTTP responses.
- `auth.ts` handles authentication and ownership checks.
- `sanitize.ts` rejects NoSQL operator injection and repeated query parameters.
- `cors.ts` (Lab 11) enforces the `CLIENT_ORIGIN` allowlist.

The reservation controller reads the verified user through `requireAuth(req)` from
`middleware/auth.ts`. That is a documented exception: it is how ownership comes from
the token, never from the request body.

### Client: components consume a typed API

| Rule                                         | Check                                                                    | Result |
| -------------------------------------------- | ------------------------------------------------------------------------ | ------ |
| One HTTP entry point                         | `grep -rn "fetch(" client/src`                                           | 1 hit, in `api/campushubApi.ts` |
| Components never call the API module         | `grep -ln campushubApi client/src/components/*.tsx`                      | 0 hits: they go through `hooks/` (`useResources`, `useReservations`, …) |
| Typed contract shared with the backend       | `grep -rl @campushub/shared client/src`                                  | 9 files; `Resource`, `Reservation`, `CreateReservationRequest` and `ErrorResponse` are declared once in `shared/` |
| Every API function has a typed return        | `api/campushubApi.ts`                                                    | `fetchResources(): Promise<Resource[]>`, `createReservation(): Promise<Reservation>`, etc. |
| Errors parsed once                           | `toApiError` → `ApiError`, mapped in `api/errorMessages.ts`             | Pass |

## 2. Test coverage integrity

`npm test` at the workspace root runs every suite, in this order:
1. backend Jest with coverage: unit tests for services, Supertest integration tests for routes
2. the Playwright BDD E2E suite

```text
Test Suites: 7 passed, 7 total
Tests:       125 passed, 125 total
All files    | 100 | 100 | 100 | 100   (gate: services/ + controllers/, ≥80% each)
  5 passed (2.8s)                       (Playwright: 5 Gherkin scenarios)
```

The gate in `jest.config.ts` covers the two layers that hold the logic. To check that
nothing hides behind that scope, I also measured **all** backend source (excluding
only CLI entry points and the test harness): **93.4% statements, 92.9% branches,
95.8% functions, 93.3% lines**, all above 80%. The few uncovered lines:

| File                               | Uncovered                                          | Assessment |
| ---------------------------------- | -------------------------------------------------- | ---------- |
| `config/database.config.ts`        | all of it                                          | Tests connect through the in-memory server in `test/setup.ts`; this path runs at every startup, which `docker compose up` and Render exercise |
| `config/env.config.ts`             | failure branches (bad PORT, NODE_ENV, CLIENT_ORIGIN) | Fail-fast startup errors. Worth a small test, see findings |
| `middleware/errorHandler.ts` 51-52 | the generic 500 fallback                           | Covered by the manual DB-down test (Lab 4), not by Jest |
| `models/User.model.ts`             | all of it                                          | **Dead code**, see findings |

The Playwright suite runs in three places with the same 5 scenarios:
- `npm test` (in-memory API + Vite)
- the Docker stack (`audit/docker-compose.txt`)
- the live site (Lab 11, `docs/deployment/live-verification.txt`)

## 3. Security & containerization

- **`docker compose up --build`:**
  - both images build
  - `mongo`, `backend` and `frontend` report **healthy**
  - `seed` exits 0
  - the Playwright suite passes 5/5 through nginx → backend → mongo
- **Secrets are externalized:**
  - `JWT_SECRET` and `VITE_AUTH_TOKEN` come from the git-ignored `.env`. Compose
    refuses to start without them (`${JWT_SECRET:?…}`).
  - In production, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN` and
    `VITE_AUTH_TOKEN` are Render `sync: false` values, so they live only in the dashboard.
  - `process.env` is read only in `src/config/env.config.ts`, which validates at
    startup (`JWT_SECRET` ≥ 32 chars, `CLIENT_ORIGIN` exact origins).
- **No secret in an image:**
  - no `.env*` file in either image
  - no secret in the image config
  - the backend image runs as the non-root `node` user, with production dependencies only
- **No secret in git:**
  - every commit on every branch (92) was scanned for committed `.env` files,
    credentialed MongoDB URIs, JWTs, `JWT_SECRET` values and common API-key shapes
    (`audit/secret-scan.txt`): 0 matches
  - a control search for the fixed E2E test secret, which is committed on purpose,
    is found, so the scan works
- **Existing controls still hold** (Lab 10): JWT authentication on every reservation
  route (live `POST /reservations` without a token → `401`), ownership checks, request
  sanitization, `eslint-plugin-security` with zero warnings.

## 4. Live system status

| Check                                                 | Result |
| ----------------------------------------------------- | ------ |
| https://campushub-api-ghsb.onrender.com/api/v1/health | `200`, `"environment":"production"` (0.22 s while awake) |
| https://campushub-web-3y5o.onrender.com/              | `200` |
| `GET /api/v1/resources` (live API → Atlas)            | 4 seeded resources |
| Deep link `/any/deep/link`                            | `200` (SPA rewrite to `index.html`) |
| CORS from the live app / an unlisted origin           | allowed / no `Access-Control-Allow-Origin` (Lab 11 evidence) |

The API runs on Render's free plan and sleeps after about 15 idle minutes; the first
request after that takes up to a minute.

## Findings and recommendations

| # | Finding                                                                                     | Severity | Recommendation |
| - | ------------------------------------------------------------------------------------------- | -------- | -------------- |
| 1 | **No login flow.** The SPA uses one `VITE_AUTH_TOKEN` (STUDENT, user-456, 90 days) that is readable in the public bundle. | High for a real product, accepted for the demo | Add an identity provider (e.g. OAuth / university SSO) and issue short-lived tokens per user. Until then, rotating `JWT_SECRET` revokes the token. |
| 2 | Atlas network access is `0.0.0.0/0`, because Render's free plan has no fixed outbound IP. | Medium | The database user is least-privilege (`readWrite` on `campushub` only). On a paid plan, allowlist Render's static IPs. |
| 3 | `node:20-alpine` reached end-of-life in April 2026 (the lab names Node 20).                | Medium | Change the two `FROM` lines to `node:22-alpine`. No code changes are needed: the dependencies require Node ≥ 20.19. |
| 4 | `models/User.model.ts` is unused (0 imports since Lab 3).                                   | Low | Delete it, or use it when the login flow arrives. |
| 5 | `env.config.ts` failure branches have no unit test.                                        | Low | Export the parsers and test bad PORT / NODE_ENV / CLIENT_ORIGIN values. |
| 6 | The client has no component unit tests; its behaviour is covered by the 5 E2E scenarios.  | Low | Add Vitest + Testing Library for hooks if the UI grows (new dependencies need approval under AGENTS.md). |
| 7 | CI (`ci.yml`, `security.yml`) watches only `Lab/lab8/**` and `Lab/lab10/**`.               | Low | Point the workflows at the current lab folder, so pushes to the deployed code are tested before Render rebuilds. |

None of these blocks the release. Findings 1–3 are documented trade-offs of the free
deployment and are listed in `docs/deployment.md`, "Known limitations".
