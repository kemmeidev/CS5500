# Prompt Trajectory Log: How the Context Files Steered CampusHub (Lab 12, Part 2)

CampusHub was built over twelve labs with an AI coding agent writing nearly all the
syntax. This report traces how the context files (`CLAUDE.md`, which only imports
`AGENTS.md`, and the `AGENTS.md` files themselves) changed along the way, and how they
steered the agent. Sources are the files in each `Lab/labN/` folder, the git
history, and the logs written at the time:
- `lab4/campushub-backend/docs/lab4-steering-log.md`
- `lab9/docs/lab9-e2e-log.md`
- `lab9/docs/lab6-bloat-audit.md`

## 1. Context rules evolution

### Lab 1 vs. final

| Aspect                | Lab 1 (`lab1/campushub-backend/`)                                                     | Final (`lab12/`)                                                                     |
| --------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Files                 | `CLAUDE.md` (9 lines, `@AGENTS.md` only) + one `AGENTS.md`, backend only               | `CLAUDE.md` + `AGENTS.md` at the root and in each package (root, backend, client)     |
| Size                  | 352 lines                                                                             | ~420 lines across three files (peak: 563 in Lab 5, cut to 329 in Lab 6)              |
| Scope                 | Express API skeleton: stack, layers, TypeScript, ESM, git, verification               | Workspace of three packages plus E2E, security, containers and deployment            |
| Contract              | Implicit                                                                              | `docs/openapi.yaml` is authoritative and changes first; types live once in `@campushub/shared` |
| Verification          | Static gates + `npm run dev` + a real `curl`, pasted verbatim                          | The same, plus Jest with an 80% coverage gate, Playwright BDD, `docker compose`, a live E2E run |
| What the agent reads  | Everything                                                                            | `.ignore` + `permissions.deny`: no `dist/`, lockfiles, `.env` or old write-ups        |

Three Lab 1 rules never changed, and they did the most work:

1. **"Paste the real output; never write a response you did not observe."** Every
   later verification protocol builds on it. It turned guessing into a rule violation,
   which is how the Lab 4 timeout hallucination was caught (section 2).
2. **"A failing documented command is a bug, not an obstacle."** The ESM `.js`-extension
   rule came with its own warning ("do not 'correct' this"), because the obvious
   agent fix for `ERR_MODULE_NOT_FOUND` breaks the runtime. That loop never happened.
3. **"No dependency without approval."** It kept the stack small for twelve labs.
   In Lab 11 it was the reason CORS became a 37-line middleware instead of the `cors`
   package.

### Rules added to stop failure loops

| Lab | Rule added                                                                                                  | Failure it prevents |
| --- | ----------------------------------------------------------------------------------------------------------- | ------------------- |
| 2   | `docs/openapi.yaml` is authoritative and **design-first**: the spec changes before the code.                  | Code and contract drifting apart; endpoints the spec never declared. |
| 3   | The DB must be running before `dev`/`seed` (fail fast); the `_id` ⇄ `id` mapping happens only in services; `scripts/` never import models. | Silent 500s on a dead DB; `ObjectId`s leaking into controllers and the contract. |
| 4   | (Steering log.) A remediation prompt states the requirement, the exact files, what **not** to touch, and acceptance criteria with real output. | The agent "satisfying" a new requirement by pointing at old code (Incident 1). |
| 5   | Client: explicit `isLoading`/`error` state for every async flow; a 409 must show its specific message.       | Frozen spinners and generic "something went wrong" errors. |
| 6   | Root `AGENTS.md` for shared rules (−36% base context tokens); `.ignore` + Read deny rules; **controllers have no `try/catch` and take no `next`**; contract types only in `@campushub/shared`. | Rules contradicting each other across files; the agent reading lockfiles and build output; copied error handling; the same types declared twice and drifting (`CreateReservationRequest` vs `CreateReservationDTO`). |
| 7   | Jest under ESM needs `--experimental-vm-modules` (set once in `.npmrc`); `ts-node`'s ESM loader is broken on Node 24+, so never use it in a script; real Mongoose against an in-memory server, mocks only to force failures. | Repeated attempts to "fix" Jest by rewriting imports or switching loaders. |
| 9   | E2E: feature file first; `getByRole`/`getByLabel` only (no CSS, XPath or `data-testid`); never `waitForTimeout`; test data through the public API only; servers never reused. | Brittle selectors, flaky sleeps, tests depending on a developer's local data. |
| 10  | Security: `authenticate` + an authorization guard on every user-data route; ownership comes from the token, never the body; a `security/*` lint disable needs a same-line reason. | The agent adding a new route without auth, or trusting a client-supplied `userId`. |
| 11  | Containers build from the workspace root; secrets only in `.env` / Render `sync: false`; CORS answers only `CLIENT_ORIGIN`, **never `*` or a reflected origin**. | Broken Docker contexts; secrets baked into images; the common "allow all origins" fix. |

The general pattern: a rule entered the file **after** a concrete failure, or the
first time a predictable one appeared. Lab 6 then removed nearly half the text.
Length had become a failure mode of its own: duplicated rules disagreed with each
other, and every request paid for them in tokens.

## 2. Steering efficiency analysis

### Feature A: reservation listing, cancellation and the conflict rule (Lab 4)

**Initial prompt.** It was short and feature-shaped: add the `type`/`isAvailable`
filters, "list all bookings for a student", and `PATCH …/cancel`. It worked for most
of the feature: the filter, the 404 mapping and an atomic cancel, with static gates
green on the first try.

**Failure 1: anchoring on existing code.** "List all bookings" was left as Lab 3's
active-only query (`status: { $ne: "CANCELLED" }`). The agent reported it as
"already working" and even edited the spec text to match. The effect: a reservation
vanished from the user's list right after it was cancelled. The root cause was
ambiguity the prompt did not resolve. The function name, the spec summary and the
passing tests all pointed toward keeping the old behaviour. The trap was that the
same clause also sits in the **overlap (conflict) query**, where it must stay; a naive
"remove the CANCELLED filter" would have made cancelled slots impossible to rebook.

**Failure 2: hallucinated behaviour.** While documenting the DB-down test, the agent
wrote that the request fails "after about 10 s". It recalled Mongoose's
`bufferTimeoutMS` from memory, but for a lost connection the 30 s
`serverSelectionTimeoutMS` applies.

**Correction without writing syntax.**
- The remediation prompt for Failure 1 restated the requirement ("ALL bookings,
  CANCELLED included"), ordered the work design-first (spec → service → controller →
  docs), and named the one thing **not** to touch, the overlap query in `insertIfFree`.
- It ended with runnable acceptance criteria: cancel, then the list must show
  `"status":"CANCELLED"`, then rebooking the freed slot must return `201`.
- Failure 2 was corrected by re-applying the Lab 1 rule as an instruction: "Do not
  state a timing you have not observed; time it with `curl` and write the measured
  value." The measured value was 30.03 s.
- Neither fix needed a line of code from me. Both were specifications plus a way to
  prove them.

**Result.** The agent's server and the committed implementation produced identical
output on all 38 regression cases. The conflict rule survived, and it still holds
today: the "conflict alert on double-booking" Playwright scenario passes locally, in
Docker and on the live site.

### Feature B: Playwright BDD end-to-end suite (Lab 9)

**Initial prompt.** The prompt was much better prepared than Lab 4's:
- The acceptance criteria came first, as a Gherkin feature file.
- `AGENTS.md` gained the E2E rules **before** the suite was written: role-based
  locators, web-first waits, data only through the public API, and servers never
  reused.

**Failures avoided, and one that was caught.**
- **Avoided:** the agent did not copy the lab handout's example wording ("Reservation
  Confirmed", "Resource unavailable…"). It used the app's real text, because
  `client/AGENTS.md` had pinned the 409 message since Lab 5.
- **Avoided:** it skipped the interactive `npm init playwright`, which would have
  hung the session, and installed `@playwright/test` and Chromium directly.
- **Result:** all 5 scenarios passed on the first headless run with **no app changes**.
  Every locator resolved through accessibility semantics built in Labs 5–7 (labelled
  regions, `aria-pressed`, `role="alert"`), and `--repeat-each=3` gave 15/15 with no
  flakes.
- **Caught:** the failure loop showed up later, in Lab 11. Moving the dev API to port
  5000 silently pointed the Vite proxy away from the E2E server on 3000, and the next
  `npm run test:e2e` failed 5/5.

**Correction.**
- The Lab 11 regression was caught only because the verification rule forces the
  suite to **run**, not just type-check. The type checker and linter were both green.
- The fix kept the rules intact. Instead of hard-coding a port or sleeping in tests,
  the proxy target became configurable (`API_PROXY_TARGET`), the Playwright config
  sets it, and `AGENTS.md` documents why. The suite went back to 5/5, and the same
  spec later ran unchanged against Docker and production.

**Comparison.** Lab 4 needed two corrective rounds because the prompt described a
feature. Lab 9 needed none for the feature itself, because the context already
described **how the work is checked**. Effort moved from correcting output to writing
acceptance criteria.

## 3. Agentic SDLC reflection

When I started Lab 1, I assumed the hard part would be writing good prompts. The first
`AGENTS.md` was mostly a list of things the agent wasn't allowed to do. That file did more
for the project than any prompt I wrote, and after it I barely wrote TypeScript myself.

What changed was where my time went. At first I reviewed by reading the generated
code. Lab 4 showed me that wasn't enough. The list endpoint compiled and the tests
passed, but it was still wrong: a reservation disappeared from the student's list
right after they cancelled it. Then the agent confidently wrote that a request times
out after about 10 seconds. When it was actually measured, it took 30.03. Neither
mistake was visible in the code; both showed up only when it ran. After that I
stopped asking "does this look right?" and started asking "what would prove it?"
Pasted `curl` output, the coverage gate and, later, the Playwright suite became how I
reviewed work.

Lab 6 surprised me. I expected more rules to mean better behaviour, but the 563-line
context had started to contradict itself. Cutting it almost in half made the agent
more reliable, not less. That's when it clicked that the context files are part of the
architecture, not just instructions.

By the last labs I felt more like a reviewer than a programmer. In Lab 11, the E2E
suite failed all five scenarios after a port change that type-checked fine. The first
deploy also failed until I found that Atlas was only allowing my home IP. No prompt would have caught either one; running the system did.

I'm not sure "syntax writer to architect" is quite the right description. I still had
to understand every line I approved. But the work that mattered most was deciding what
"done" means, and building the checks that prove it.
