# Lab 10 — CampusHub Security Audit

Scope: the Lab 9 CampusHub API (`campushub-backend/`, Express 5 + Mongoose 9), its
dependency tree, and the client/E2E code that calls it. I scanned it with tools, audited the
reservation service, routes and controller against the OWASP Top 10 (2021), and patched
every finding in `lab10/`. Raw evidence is in [`security/`](security/).

## 1. Automated scanning

### 1.1 `npm audit` (dependencies)

| Package                                         | Severity     | Advisory                                                                                                               | Reaches production?                        | Action                                               |
| ----------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------- |
| `cross-spawn` 7.0.0–7.1.0                       | **Critical** | GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f: command/argument injection when spawning on Windows | No (build/test tooling)                    | `npm audit fix` → 7.1.2                              |
| `mongoose` 9.0.0–9.12.1                         | **High**     | GHSA-25v4-hrwm-qj9f: `sanitizeFilter` bypass via `$_internal…` operators; GHSA-xfcm-rmv3-crmq: `sanitizeProjection` bypass | **Yes** (runtime ODM)                      | `npm audit fix` → 9.13.2                             |
| `minimatch`, `glob` (via jest 30, eslint 10, typescript-eslint) | Moderate (×18) | ReDoS via glob-part amplification; AbortSignal traversal bypass                                                        | No (dev-only, inputs are our own globs)    | Accepted: the fix needs a semver-major `--force` downgrade of jest |

Before: `28 vulnerabilities (26 moderate, 1 high, 1 critical)`
([npm-audit-before.txt](security/npm-audit-before.txt)).
After: `18 moderate severity vulnerabilities`, **0 high / 0 critical**
([npm-audit-after.txt](security/npm-audit-after.txt)).

### 1.2 `eslint-plugin-security` (source)

I installed `eslint-plugin-security@4.2.1` and enabled `configs.recommended` for `src/**/*.ts` in
`campushub-backend/eslint.config.js`. `npm run lint` now uses `--max-warnings 0`, so a new
security warning fails the gate. First run
([eslint-security-before.txt](security/eslint-security-before.txt)):

| Location                                  | Rule                      | Verdict                                                                                                                         |
| ----------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `config/env.config.ts:12` `process.env[name]` | `detect-object-injection` | False positive: `name` is always a literal from `loadConfig()`                                                                 |
| `services/reservation.service.ts:49` `body[field]` | `detect-object-injection` | False positive: `field` is typed `keyof CreateReservationRequest` from a const list, never a request key                       |
| `services/reservation.service.ts:25` `ISO_DATE_TIME` | `detect-unsafe-regex`     | False positive: anchored, and each quantifier is followed by a distinct literal. Measured 0.8 ms on a 1 MB adversarial input (linear) |
| `services/__tests__/reservation.service.test.ts:298` | `detect-object-injection` | Test-only literal key                                                                                                          |

Each one has a targeted `eslint-disable-next-line security/<rule> -- <reason>`. After that, the
lint run is clean.

## 2. Threat model and prioritized vulnerability report

Assets: reservations (who booked what, when), resource availability. Actors: an
unauthenticated client, an authenticated student acting on someone else's data, a
malicious JSON body or query string. Trust boundary: the HTTP request entering
`app.ts`.

Severity follows impact × ease. Every "Exploit" was reproduced: the Jest suite
[`security.routes.test.ts`](../campushub-backend/src/routes/__tests__/security.routes.test.ts)
was written first and **failed 19 of 24 cases against the unpatched code**
([security-tests-before-fix.txt](security/security-tests-before-fix.txt)).

| #  | Sev          | OWASP                         | Location (lab9)                                                                     | Finding and exploit                                                                                                                                                                                                                  | Fix (lab10)                                                                                                             |
| -- | ------------ | ----------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| V1 | **Critical** | A01 Broken Access Control (IDOR) | `routes/reservation.routes.ts:13`, `controllers/reservation.controller.ts:30`, `services/reservation.service.ts:225` | Any caller can cancel **any** reservation by id: `PATCH /reservations/{id}/cancel` with no credentials → `200` (test: *forbids cancelling another user's reservation* received 200)                                                     | `authenticate` + `authorizeReservationOwner` (`middleware/auth.ts`): owner or ADMIN only, else 403                      |
| V2 | **Critical** | A07 Identification & Auth Failures | `app.ts`, all reservation routes                                                     | No authentication exists. Identity is whatever `userId` the client sends. All 7 bad-credential cases (none, Basic, wrong key, expired, `alg:none`, bad role, no `sub`) received 201                                         | HS256 JWT verification, algorithm pinned, `sub` + `role` validated (`services/auth.service.ts`), 401 on any failure    |
| V3 | **High**     | A01 Broken Access Control       | `controllers/reservation.controller.ts:16`, `services/reservation.service.ts:191`    | Booking on behalf of another user: `POST` with `userId: "student-1"` as anyone → 201 (blocks their slot under their name)                                                                                                             | `createReservation(body, actor)` → `assertActsFor`: 403 unless `userId` is the token subject or ADMIN                  |
| V4 | **High**     | A01 / A04 Info disclosure       | `routes/reservation.routes.ts:12`, `controllers/reservation.controller.ts:23`        | Anyone can list any student's whole booking history (`GET /reservations/user/{userId}` → 200)                                                                                                                                         | `authorizeSelf`: 403 unless `:userId` is the caller or ADMIN                                                            |
| V5 | **High**     | A06 Vulnerable Components       | `package-lock.json`                                                                  | mongoose 9.10.2 `sanitizeFilter` bypass (runtime); cross-spawn critical (tooling)                                                                                                                                                      | `npm audit fix` (§1.1)                                                                                                  |
| V6 | Medium       | A03 Injection (NoSQL)           | `services/reservation.service.ts:97–119, 216`, `services/resource.service.ts:55`     | **Mitigated in lab9, but only per field.** Every body field is type-checked as a string, unknown keys are rejected, ids pass `isObjectIdString`, `strictQuery` is on, and Express 5's simple query parser builds no nested objects. `{"userId":{"$ne":null}}` already got 400, though only because it was not a string. `?$where=1` reached the service (200). There was no boundary control, so the next endpoint written without that care would be injectable | `middleware/sanitize.ts`: app-wide 400 for any `$`-prefixed or dotted key in body/query; `$`-prefixed path params rejected |
| V7 | Medium       | A03 / A04 HTTP Parameter Pollution | `controllers/resource.controller.ts:13`                                              | `?type=ROOM&type=LAB` arrives as an array. lab9 rejected it only by accident (the "non-empty string" check)                                                                                                                         | `sanitizeRequest` rejects every non-string query value with an explicit message                                         |
| V8 | Low          | A05 Security Misconfiguration   | `app.ts:12`                                                                          | `X-Powered-By: Express` advertised. The default 100 kB JSON limit is hundreds of times the largest valid body (~300 B)                                                                                                                                         | `app.disable("x-powered-by")`, `express.json({ limit: "10kb" })` → 413 `PAYLOAD_TOO_LARGE`                             |
| V9 | Low          | A04 / A09 Unhandled exceptions  | `server.ts`                                                                          | Request-path errors are safe: Express 5 forwards rejections, and `errorHandler` returns a generic 500 with no stack (an existing test proves it). Errors **outside** a request (e.g. a dropped DB connection event) had no process-level handler | `unhandledRejection` / `uncaughtException` handlers log, set exit code 1, and shut down gracefully                     |
| V10 | Info        | A02 / A05 Secrets               | `config/env.config.ts`                                                               | No hard-coded secrets found; `.env` is git-ignored. The new `JWT_SECRET` must not weaken this                                                                                                                                       | `JWT_SECRET` required, ≥ 32 chars, validated at startup (verified: `Invalid JWT_SECRET: must be at least 32 characters`) |

### 2.1 Per-file audit notes

**`services/reservation.service.ts` (NoSQL injection).**
- Every user value that reaches a query goes through a typed parser first.
- `resourceId` and `id` become `new Types.ObjectId(...)` only after the 24-hex check.
- `userId` and the dates are verified primitives.
- The cancel uses a single conditional `findOneAndUpdate`, which is race-free.
- No `$where`, `$expr` or raw-filter passthrough exists.

Verdict: not injectable. The patch adds a boundary layer (V6) and a lookup for the
reservation's owner (`getReservationOwner`). That lookup is race-free, because `userId`
is immutable after creation.

**`routes/reservation.routes.ts` (RBAC / IDOR).** All three routes were mounted with no
guard (V1–V4). Each is now `authenticate` (401) → authorization guard (403) →
controller. Ownership always comes from the verified token (`req.auth`), never from
the request. STAFF has no override, and only ADMIN may act for another user.

**`controllers/reservation.controller.ts` (exceptions, HPP, access control).**
- Unhandled exceptions: safe. There's no try/catch, and Express 5 forwards rejections to
  `errorHandler`, which never leaks driver text (V9 covers the process level).
- Parameter pollution: query and path values were assumed to be strings (V7).
- Access control: `postReservation` passed the body straight through, so the client chose
  the owner (V3). It now passes `requireAuth(req)` as the acting user.

## 3. Remediation

| Change                                                                    | Files                                                                                     |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Contract first: `bearerAuth` scheme, `security` on reservation operations, 401 / 403 / 413 responses, v1.3.0 | `campushub-backend/docs/openapi.yaml` (`npm run lint:openapi` ✔)                           |
| JWT verification (HS256 pinned) + `assertActsFor` ownership rule          | `src/services/auth.service.ts` (new), `src/services/domain.errors.ts` (`UnauthorizedError`, `ForbiddenError`) |
| Authorization middleware                                                  | `src/middleware/auth.ts` (new): `authenticate`, `authorizeSelf`, `authorizeReservationOwner`, `requireAuth` |
| Sanitization middleware (no new dependency)                               | `src/middleware/sanitize.ts` (new): `sanitizeRequest`, `sanitizeParams`                    |
| Error mapping                                                             | `src/middleware/errorHandler.ts`: 401 / 403 / 413                                          |
| Hardening                                                                 | `src/app.ts`, `src/server.ts`, `src/config/env.config.ts` (`JWT_SECRET`), `.env-example`  |
| Dev token minting (no login flow yet)                                     | `src/scripts/mint-token.ts`, `npm run token -- <userId> [ROLE]`                           |
| Client sends `Authorization: Bearer`; current user = token `sub`          | `client/src/api/campushubApi.ts`, `client/src/config/{env,currentUser}.ts`, `.env.example` |
| E2E mints its own tokens; cleanup uses an ADMIN token                     | `e2e/support/{auth,api}.ts`, `playwright.config.ts`                                       |
| Rules updated so future agent changes keep these controls                 | `campushub-backend/AGENTS.md` (§ Security, Errors, Dependencies), `client/AGENTS.md`     |

Why `express-mongo-sanitize` was not used: it reassigns `req.query`, which is a
re-evaluated getter in Express 5, so it throws or silently does nothing. Rejecting with
400 also beats silently stripping keys: the client learns its request was refused.

New dependencies (approved): `jsonwebtoken` + `@types/jsonwebtoken` (JWT verification),
`eslint-plugin-security` (dev).

## 4. Verification

All of these were run on the final code.

| Check                                                                      | Result                                                                                    |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `npm run typecheck && npm run lint && npm run lint:openapi && npm run build` | all exit 0; lint clean with the security plugin at `--max-warnings 0`                    |
| `npm run test:coverage`                                                    | **6 suites, 120 tests passed**; 100 % statements / branches / functions / lines ([jest-coverage-after.txt](security/jest-coverage-after.txt)) |
| `security.routes.test.ts` before → after the fix                           | 19 failed / 5 passed → 24 / 24 passed                                                     |
| `npm run test:e2e` (Playwright, real browser + token)                      | **5 / 5 scenarios passed** ([e2e-after.txt](security/e2e-after.txt))                      |
| `npm audit`                                                                | 0 critical, 0 high (18 moderate, dev-only)                                                |
| Live `curl` against `npm run dev` + local MongoDB                          | [curl-verification.txt](security/curl-verification.txt), summarised below                 |

```
POST   /reservations              no token                         → 401 UNAUTHORIZED
POST   /reservations              user-456 token                   → 201 Created
POST   /reservations              user-789 token, userId user-456  → 403 FORBIDDEN
GET    /reservations/user/user-456 user-789 token                  → 403 FORBIDDEN
PATCH  /reservations/{id}/cancel  no token / tampered signature    → 401 UNAUTHORIZED
PATCH  /reservations/{id}/cancel  user-789 token (not owner)       → 403 FORBIDDEN
POST   /reservations              body userId {"$ne":null}         → 400 "Request key userId.$ne is not allowed…"
GET    /resources?type=ROOM&type=LAB                               → 400 "Query parameter type must be given exactly once."
PATCH  /reservations/{id}/cancel  user-456 token (owner)           → 200 status CANCELLED
GET    /reservations/user/user-456 admin-1 ADMIN token             → 200
```

The final scan output is in [security-scan-results.md](security-scan-results.md). The
same scans (`npm audit --audit-level=high`, the security lint, and the Jest suite) run in
CI on every push or PR touching `Lab/lab10/**`, through
[`.github/workflows/security.yml`](../../../.github/workflows/security.yml). That workflow also
carries lab8's Claude auto-heal job forward, with extra security guardrails.

## 5. Residual risk / out of scope

- **No login flow.** Tokens come from `npm run token` (backend). The client's
  `VITE_AUTH_TOKEN` is baked into the dev bundle, so it's a dev stand-in, not a
  production auth design. A real deployment needs an identity provider or a
  `POST /auth/login` endpoint issuing short-lived tokens (with refresh tokens and
  revocation).
- **No rate limiting or brute-force protection** (A07) and no security-header suite
  (helmet/CSP). Both need a dependency decision; the API serves JSON only, which
  limits the CSP benefit.
- **18 moderate dev-only advisories** remain until jest 30 / eslint 10 ship fixed
  `minimatch`/`glob`. They are not reachable from request input.
- **Per-process booking lock** (`withResourceLock`): a multi-instance deployment still
  needs a MongoDB transaction to prevent double-booking. This was already noted in Lab 9
  and is unchanged.
