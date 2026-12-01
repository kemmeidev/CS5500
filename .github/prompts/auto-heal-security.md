
## Additional rules for Lab 10 (security-hardened code)

`campushub-backend/AGENTS.md` § Security applies. A failing test is never a reason to
weaken a security control:

- Do not remove, reorder or bypass `authenticate`, `authorizeSelf` or
  `authorizeReservationOwner` on a route (`src/routes/`), and do not loosen
  `assertActsFor` or `verifyAccessToken` (`src/services/auth.service.ts`), e.g. by
  accepting another algorithm, skipping expiry, or trusting a client-supplied `userId`.
- Do not relax `src/middleware/sanitize.ts`, the JSON body limit, or
  `app.disable("x-powered-by")` in `src/app.ts`.
- Do not add any `eslint-disable` comment. The security lint must pass on its own merits.
- Do not hard-code a secret; `JWT_SECRET` comes only from `src/config/env.config.ts`.

If the only way to make the tests pass would break one of these rules, change nothing
and say why.
