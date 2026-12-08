import { USER_ROLES } from "@campushub/shared";
import type { UserRole } from "@campushub/shared";
import { issueAccessToken } from "../services/auth.service.js";

// Dev-only stand-in for a login flow: prints a signed access token for the client's
// VITE_AUTH_TOKEN. Usage: npm run token -- <userId> [STUDENT|STAFF|ADMIN] [hours]
// The lifetime defaults to 8 h. A deployed demo bakes the token into its bundle, so
// it needs a longer one (e.g. 2160 = 90 days); the cap bounds a leaked token's life.
const DEFAULT_HOURS = 8;
const MAX_HOURS = 24 * 120;

function parseRole(raw: string | undefined): UserRole {
  const role = USER_ROLES.find((known) => known === (raw ?? "STUDENT"));
  if (role === undefined) {
    throw new Error(
      `Unknown role "${raw}": use one of ${USER_ROLES.join(" | ")}`,
    );
  }
  return role;
}

function parseHours(raw: string | undefined): number {
  const hours = Number(raw ?? DEFAULT_HOURS);
  if (!Number.isInteger(hours) || hours < 1 || hours > MAX_HOURS) {
    throw new Error(
      `Invalid lifetime "${raw}": use whole hours between 1 and ${MAX_HOURS}`,
    );
  }
  return hours;
}

const [userId, rawRole, rawHours] = process.argv.slice(2);
if (userId === undefined || userId.trim() === "") {
  console.error(
    "Usage: npm run token -- <userId> [STUDENT|STAFF|ADMIN] [hours]",
  );
  process.exitCode = 1;
} else {
  // stdout carries only the token, so it can be piped into an env file.
  process.stdout.write(
    `${issueAccessToken(userId, parseRole(rawRole), parseHours(rawHours) * 60 * 60)}\n`,
  );
}
