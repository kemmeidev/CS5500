# Security Scan Results — CampusHub Lab 10

Scanned on 2026-11-30 from `Lab/lab10` (Node v26.10.0, npm 11.19.1), on the final
lab10 code after remediation. The before/after context and how each finding was fixed
are in [security-audit.md](security-audit.md).

## Result: 0 high and 0 critical vulnerabilities

| Scan                                         | Command                                           | Exit | Result                                         |
| -------------------------------------------- | ------------------------------------------------- | ---- | ---------------------------------------------- |
| Dependencies, production only                | `npm audit --omit=dev`                            | 0    | **found 0 vulnerabilities**                    |
| Dependencies, full tree, high-severity gate  | `npm audit --audit-level=high`                    | 0    | 0 critical, 0 high; 18 moderate severity vulnerabilities (dev tooling)    |
| Static analysis (`eslint-plugin-security`)   | `npm run lint` (`eslint --max-warnings 0 src`)    | 0    | **0 errors, 0 warnings** across 15 security rules |

For comparison, the unpatched lab9 tree reported `28 vulnerabilities (26 moderate, 1 high,
1 critical)`: critical `cross-spawn` and high `mongoose`, both fixed by `npm audit fix`.
See [security/npm-audit-before.txt](security/npm-audit-before.txt).

## 1. `npm audit --omit=dev` (what ships to production)

```text
found 0 vulnerabilities
```

## 2. `npm audit --audit-level=high` (full tree, including dev tooling)

The exit code is 0, so no advisory is high or critical. The remaining moderate
advisories are `minimatch` (ReDoS via glob-part amplification) and `glob`
(AbortSignal traversal bypass). Both are pulled in only by jest 30 and eslint 10 /
typescript-eslint. They match the project's own glob patterns, never request input.
`npm audit fix --force` would downgrade jest across a semver major, so they are
accepted until upstream releases a fix.

<details>
<summary>Full output</summary>

```text
# npm audit report

glob  <=14.0.5
Severity: moderate
Glob: AbortSignal cancellation bypass allows post-timeout filesystem traversal - https://github.com/advisories/GHSA-3g3m-2fjr-6pw4
Glob : `ignore` patterns lack the braceExpandMax limit applied to `pattern` - https://github.com/advisories/GHSA-qxr8-q827-836c
Glob: Absolute `ignore` pattern silently bypassed when `root`/`cwd` path contains braces - https://github.com/advisories/GHSA-c6wh-w8c3-cv3g
Depends on vulnerable versions of minimatch
fix available via `npm audit fix --force`
Will install jest@30.4.2, which is a breaking change
node_modules/glob
node_modules/test-exclude/node_modules/glob
  @jest/reporters  >=30.5.0
  Depends on vulnerable versions of @jest/transform
  Depends on vulnerable versions of glob
  node_modules/@jest/reporters
    @jest/core  >=30.5.0
    Depends on vulnerable versions of @jest/reporters
    Depends on vulnerable versions of @jest/transform
    Depends on vulnerable versions of jest-config
    Depends on vulnerable versions of jest-resolve-dependencies
    Depends on vulnerable versions of jest-runner
    Depends on vulnerable versions of jest-runtime
    Depends on vulnerable versions of jest-snapshot
    node_modules/@jest/core
      jest  >=30.5.0
      Depends on vulnerable versions of @jest/core
      Depends on vulnerable versions of jest-cli
      node_modules/jest
      jest-cli  >=30.5.0
      Depends on vulnerable versions of @jest/core
      Depends on vulnerable versions of jest-config
      node_modules/jest-cli
  jest-config  >=30.5.0
  Depends on vulnerable versions of babel-jest
  Depends on vulnerable versions of glob
  Depends on vulnerable versions of jest-circus
  Depends on vulnerable versions of jest-runner
  node_modules/jest-config
  jest-runtime  >=30.5.0
  Depends on vulnerable versions of @jest/globals
  Depends on vulnerable versions of @jest/transform
  Depends on vulnerable versions of glob
  Depends on vulnerable versions of jest-snapshot
  node_modules/jest-runtime
    jest-circus  >=30.5.0
    Depends on vulnerable versions of @jest/expect
    Depends on vulnerable versions of jest-runtime
    Depends on vulnerable versions of jest-snapshot
    node_modules/jest-circus
    jest-runner  >=30.5.0
    Depends on vulnerable versions of @jest/transform
    Depends on vulnerable versions of jest-runtime
    node_modules/jest-runner
  test-exclude  >=7.0.0
  Depends on vulnerable versions of glob
  Depends on vulnerable versions of minimatch
  node_modules/test-exclude
    babel-plugin-istanbul  >=8.0.0
    Depends on vulnerable versions of test-exclude
    node_modules/babel-plugin-istanbul
      @jest/transform  >=30.5.0
      Depends on vulnerable versions of babel-plugin-istanbul
      node_modules/@jest/transform
        babel-jest  >=30.5.0
        Depends on vulnerable versions of @jest/transform
        Depends on vulnerable versions of babel-plugin-istanbul
        node_modules/babel-jest
        jest-snapshot  >=30.5.0
        Depends on vulnerable versions of @jest/transform
        node_modules/jest-snapshot
          @jest/expect  >=30.5.0
          Depends on vulnerable versions of jest-snapshot
          node_modules/@jest/expect
            @jest/globals  >=30.5.0
            Depends on vulnerable versions of @jest/expect
            node_modules/@jest/globals
          jest-resolve-dependencies  >=30.5.0
          Depends on vulnerable versions of jest-snapshot
          node_modules/jest-resolve-dependencies

minimatch  7.0.0 - 11.0.7
Severity: moderate
minimatch has potential denial of service via globparts amplification - https://github.com/advisories/GHSA-g3hv-75wg-m249
minimatch: minimatch.escape() output matches more or less than the literal input - https://github.com/advisories/GHSA-c859-jr93-m5j4
fix available via `npm audit fix --force`
Will install jest@30.4.2, which is a breaking change
node_modules/minimatch
node_modules/test-exclude/node_modules/glob/node_modules/minimatch

18 moderate severity vulnerabilities

To address all issues (including breaking changes), run:
  npm audit fix --force
```

</details>

## 3. `eslint-plugin-security` static scan

Active rules (`configs.recommended`, applied to `src/**/*.ts`): `security/detect-bidi-characters`, `security/detect-buffer-noassert`, `security/detect-child-process`, `security/detect-disable-mustache-escape`, `security/detect-eval-with-expression`, `security/detect-invisible-characters`, `security/detect-new-buffer`, `security/detect-no-csrf-before-method-override`, `security/detect-non-literal-fs-filename`, `security/detect-non-literal-regexp`, `security/detect-non-literal-require`, `security/detect-object-injection`, `security/detect-possible-timing-attacks`, `security/detect-pseudoRandomBytes`, `security/detect-unsafe-regex`.

```text
$ npm run lint -w campushub-backend
> eslint --max-warnings 0 src

(no output: 0 problems, exit 0)
```

The first run flagged 4 warnings, all false positives. Each now has a same-line
justification (see [security-audit.md §1.2](security-audit.md#12-eslint-plugin-security-source)
and [security/eslint-security-before.txt](security/eslint-security-before.txt)).

## 4. Regression tests for the remediated vulnerabilities

```text
Test Suites: 6 passed, 6 total
Tests:       120 passed, 120 total
```

`src/routes/__tests__/security.routes.test.ts` covers authentication (401), IDOR
(403), NoSQL operator injection and parameter pollution (400), oversized bodies (413)
and the `X-Powered-By` header. Against the unpatched code it failed 19 of 24 cases
([security/security-tests-before-fix.txt](security/security-tests-before-fix.txt)).

## 5. Automated in CI

`.github/workflows/security.yml` is the lab8 CI pipeline carried forward to `Lab/lab10`,
with the security scans added. It runs on every push or pull request touching
`Lab/lab10/**`:

1. **`test` job:** `npm audit --audit-level=high` (and `--omit=dev`), `npm run lint`
   with `eslint-plugin-security`, and the Jest suite with coverage thresholds. Every
   check runs even if an earlier one fails. The build fails on any high or critical
   advisory, any security lint warning, or any test failure. The audit and Jest logs
   are uploaded as artifacts, and an audit summary appears on the run page.
2. **`auto-fix` job (from lab8):** when Jest fails on a PR, the Claude Code agent
   patches non-test `src/` code and CI opens a `fix/auto-heal-*` PR with a
   human-review Audit Log. Lab 10 tightens it in four ways:
   - The prompt adds security rules (`.github/prompts/auto-heal-security.md`): never
     weaken the auth guards, the sanitizer or the token checks.
   - A guardrail rejects any patch that adds an `eslint-disable`.
   - The patch must also pass `npm audit` and the security lint.
   - Audit or lint failures alone never start the agent; those are left to a human.
