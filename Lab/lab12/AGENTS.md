# AGENTS.md — CampusHub (Lab 12 root)

Rules shared by every package in `lab12/`. Each package adds its own rules:
`campushub-backend/AGENTS.md` (Express + Mongoose API) and `client/AGENTS.md`
(React + Vite SPA). **These files are authoritative.** If a request conflicts with a
rule, stop and say so; if a rule is wrong, propose an amendment instead of working
around it.

## Layout

```
lab12/                   # npm workspace root: run `npm install` here, once
├── shared/              # @campushub/shared: API contract types + enums, built to dist/
├── campushub-backend/   # REST API under /api/v1 — contract: docs/openapi.yaml
├── client/              # SPA that calls the API through the Vite /api proxy
├── e2e/                 # Playwright E2E suite (see "End-to-end tests" below)
│   ├── scenarios/       # Gherkin acceptance criteria (*.feature)
│   ├── support/         # API test-data helpers and date helpers
│   └── *.spec.ts        # one spec per feature file
├── playwright.config.ts       # boots the E2E API server and the Vite client
├── playwright.live.config.ts  # same suite against the deployed stack
├── docker-compose.yml         # local stack: mongo + seed + backend + nginx frontend
├── render.yaml                # Render Blueprint: Docker API + static site
└── docs/
    ├── deployment.md               # live URLs, env vars, deploy steps, CORS audit
    ├── audit.md                    # Lab 12 four-layer audit (evidence in audit/)
    └── prompt-trajectory-report.md # how the context files steered Labs 1–12
```

Root scripts run every workspace: `npm run build`, `npm run typecheck` (which also
type checks `e2e/` through the root `tsconfig.json`), `npm run lint`. `npm test` runs
every suite: backend Jest with the coverage gate, then the Playwright E2E suite.
`npm install` builds `shared/` (postinstall). After editing `shared/src/`, run
`npm run build -w @campushub/shared` before the other packages will see the change.

## Containers and deployment

- Both Dockerfiles (`campushub-backend/Dockerfile`, `client/Dockerfile`) build from
  this folder, because both need `shared/`. Run `docker build -f <pkg>/Dockerfile .`,
  never from inside the package.
- Secrets never go in an image, `docker-compose.yml` or `render.yaml`. They come from
  the git-ignored `.env` here (`.env.example` lists them) or from Render's `sync: false`
  prompts. A new variable goes into `.env.example` and `docs/deployment.md`.
- The API listens on 5000 in dev and in containers; Render injects its own `PORT`.

## Where to look

Work from source: `*/src/**`, the package configs, and
`campushub-backend/docs/openapi.yaml`. Do not open or search build output
(`dist/`, `build/`, `coverage/`, `*.map`, `*.tsbuildinfo`), `node_modules/`,
lockfiles, logs, `.env`, or the earlier labs' write-ups (`.ignore` lists all of them).
They cost tokens and say nothing about the current code.

## TypeScript rules (all packages)

- `strict` mode. No `any`, `as any`, `@ts-ignore`, `@ts-expect-error`, or an
  `eslint-disable` for a typing rule. Use `unknown` and narrow it.
- Every function declares explicit parameter and return types (`Promise<T>` for async).
- `import type` for type-only imports (`verbatimModuleSyntax` is on).
- No floating promises: await or return them, or `void` a call that handles its own errors.
- No `console.log` in committed code; `console.warn`/`console.error` only.
- No dead code, commented-out blocks, or placeholder `TODO`s. Comment only the
  reasoning that isn't obvious from the code.
- No new dependency without stating why and getting approval.

## Git

Conventional Commits, imperative mood, lowercase subject under 72 characters, no
trailing period. The scope is the feature or package touched, e.g.
`feat(client): add booking form`, `refactor(backend): extract error middleware`.

PR descriptions have two short parts: **What** (the change and the layers it touches)
and **Why / rules applied** (which AGENTS.md rules shaped it, and any rule that was
bent). Do not claim a check passed unless you ran it.

Never commit `.env`, `node_modules/` or build output, and never `git add -f` past
`.gitignore`.

## End-to-end tests

`npm run test:e2e` (headless) or `npm run test:e2e:ui` from this folder. Playwright
starts both servers itself and never reuses running ones, so stop any `npm run dev`
on ports 3000 and 5173 first. The API is `campushub-backend`'s `npm run e2e:server`:
a seeded in-memory MongoDB, so no local mongod is needed and every run starts clean.
It listens on 3000 (not the dev API's 5000), and the config points the Vite proxy
there through `API_PROXY_TARGET`. `npm run test:e2e:live` runs the same suite against
the deployed stack (`playwright.live.config.ts`; see `docs/deployment.md`).
After a fresh clone: `npx playwright install chromium`.

- `e2e/scenarios/*.feature` is the acceptance criteria and changes before the spec.
  Each Gherkin line maps to one `test.step` with the same text.
- Locate elements the way a user perceives them: `getByRole`, `getByLabel`,
  `getByText`. No CSS or XPath selectors and no `data-testid`. If an element cannot
  be reached that way, fix its semantics in the client (label, role, accessible name).
- Wait with web-first `await expect(locator)…` assertions only, never
  `waitForTimeout`.
- Set up and check data through the public `/api/v1` endpoints (`e2e/support/api.ts`),
  never the database. Each test leaves no active reservation behind (`afterEach`).

## Verification

Static checks are not enough: a change is done only once it has been run. Each
package's AGENTS.md lists its gates. Report which checks you ran, and paste the real
output of runtime checks. A check you did not run counts as failed.
