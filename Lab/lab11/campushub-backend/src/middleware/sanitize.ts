import type { NextFunction, Request, Response } from "express";
import { ValidationError } from "../services/domain.errors.js";

// MongoDB reads a `$` key as an operator and a dotted key as a path, so neither
// may come from a client. Requests are rejected, not stripped: Express 5's
// req.query is a getter re-parsed on every read, so mutating it has no effect
// (which is also why express-mongo-sanitize fails on Express 5).
function isOperatorKey(key: string): boolean {
  return key.startsWith("$") || key.includes(".");
}

function rejectOperatorKeys(value: unknown, path: string): void {
  if (Array.isArray(value)) {
    value.forEach((item: unknown, index: number): void => {
      rejectOperatorKeys(item, `${path}.${index}`);
    });
    return;
  }
  if (typeof value !== "object" || value === null) {
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const childPath = path === "" ? key : `${path}.${key}`;
    if (isOperatorKey(key)) {
      throw new ValidationError(
        `Request key ${childPath} is not allowed: keys must not start with $ or contain a dot.`,
      );
    }
    rejectOperatorKeys(child, childPath);
  }
}

// A repeated parameter (?type=a&type=b) arrives as an array: HTTP parameter
// pollution. Every query parameter of this API is a single string.
function rejectNonStringQuery(query: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(query)) {
    if (typeof value !== "string") {
      throw new ValidationError(
        `Query parameter ${key} must be given exactly once.`,
      );
    }
  }
}

/** App-level guard against NoSQL operator injection and parameter pollution. */
export function sanitizeRequest(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  rejectOperatorKeys(req.body, "");
  rejectOperatorKeys(req.query, "");
  rejectNonStringQuery(req.query);
  next();
}

/**
 * Path parameters exist only once a route matches, so routers apply this per route.
 * Only a `$` prefix is refused: a dot is legitimate in a value such as a user id.
 */
export function sanitizeParams(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  for (const [name, value] of Object.entries(req.params)) {
    if (typeof value === "string" && value.startsWith("$")) {
      throw new ValidationError(
        `Path parameter ${name} must not start with $.`,
      );
    }
  }
  next();
}
