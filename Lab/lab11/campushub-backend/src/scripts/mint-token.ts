import { USER_ROLES } from "@campushub/shared";
import type { UserRole } from "@campushub/shared";
import { issueAccessToken } from "../services/auth.service.js";

// Dev-only stand-in for a login flow: prints a signed access token for the client's
// VITE_AUTH_TOKEN. Usage: npm run token -- <userId> [STUDENT|STAFF|ADMIN]
const EIGHT_HOURS = 8 * 60 * 60;

function parseRole(raw: string | undefined): UserRole {
  const role = USER_ROLES.find((known) => known === (raw ?? "STUDENT"));
  if (role === undefined) {
    throw new Error(
      `Unknown role "${raw}": use one of ${USER_ROLES.join(" | ")}`,
    );
  }
  return role;
}

const [userId, rawRole] = process.argv.slice(2);
if (userId === undefined || userId.trim() === "") {
  console.error("Usage: npm run token -- <userId> [STUDENT|STAFF|ADMIN]");
  process.exitCode = 1;
} else {
  // stdout carries only the token, so it can be piped into an env file.
  process.stdout.write(
    `${issueAccessToken(userId, parseRole(rawRole), EIGHT_HOURS)}\n`,
  );
}
