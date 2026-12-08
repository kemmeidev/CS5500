import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../services/domain.errors.js";
import { assertActsFor, verifyAccessToken } from "../services/auth.service.js";
import type { IAuthUser } from "../services/auth.service.js";
import { getReservationOwner } from "../services/reservation.service.js";

declare module "express-serve-static-core" {
  interface Request {
    /** Set by `authenticate` once the bearer token has been verified. */
    auth?: IAuthUser;
  }
}

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*)$/;

/** The verified caller. Throws 401 if `authenticate` did not run first. */
export function requireAuth(req: Request): IAuthUser {
  if (req.auth === undefined) {
    throw new UnauthorizedError("A valid bearer token is required.");
  }
  return req.auth;
}

/** Verifies `Authorization: Bearer <jwt>` and sets `req.auth`, or answers 401. */
export function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const match = BEARER.exec(req.get("authorization") ?? "");
  if (match?.[1] === undefined) {
    throw new UnauthorizedError("A valid bearer token is required.");
  }
  req.auth = verifyAccessToken(match[1]);
  next();
}

/** `:userId` must be the caller (or the caller an ADMIN), else 403. */
export function authorizeSelf(
  req: Request<{ userId: string }>,
  _res: Response,
  next: NextFunction,
): void {
  assertActsFor(requireAuth(req), req.params.userId);
  next();
}

/**
 * The reservation at `:id` must belong to the caller (or the caller be an ADMIN),
 * else 403. A malformed id is 400 and a missing one 404, before ownership is known.
 */
export async function authorizeReservationOwner(
  req: Request<{ id: string }>,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const actor = requireAuth(req);
  assertActsFor(actor, await getReservationOwner(req.params.id));
  next();
}
