import jwt from "jsonwebtoken";
import { USER_ROLES } from "@campushub/shared";
import type { UserRole } from "@campushub/shared";
import { config } from "../config/env.config.js";
import { ForbiddenError, UnauthorizedError } from "./domain.errors.js";

/** The caller, as proven by a verified access token. */
export interface IAuthUser {
  userId: string;
  role: UserRole;
}

// Pinning the algorithm rejects alg "none" and RS/HS key-confusion tokens.
const ALGORITHM = "HS256";

function isUserRole(value: unknown): value is UserRole {
  return USER_ROLES.some((role) => role === value);
}

export function issueAccessToken(
  userId: string,
  role: UserRole,
  expiresInSeconds: number,
): string {
  return jwt.sign({ role }, config.jwtSecret, {
    algorithm: ALGORITHM,
    subject: userId,
    expiresIn: expiresInSeconds,
  });
}

export function verifyAccessToken(token: string): IAuthUser {
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: [ALGORITHM] });
  } catch {
    // One message for every failure, so a caller cannot probe why a token failed.
    throw new UnauthorizedError("A valid bearer token is required.");
  }
  if (
    typeof payload === "string" ||
    typeof payload.sub !== "string" ||
    payload.sub.trim() === "" ||
    !isUserRole(payload["role"])
  ) {
    throw new UnauthorizedError("A valid bearer token is required.");
  }
  return { userId: payload.sub, role: payload["role"] };
}

/** Throws unless `actor` is `ownerId` or an ADMIN. */
export function assertActsFor(actor: IAuthUser, ownerId: string): void {
  if (actor.role !== "ADMIN" && actor.userId !== ownerId) {
    throw new ForbiddenError("You may only act on your own reservations.");
  }
}
