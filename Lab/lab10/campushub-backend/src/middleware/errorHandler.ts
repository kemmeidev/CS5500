import type { NextFunction, Request, Response } from "express";
import {
  ConflictError,
  DomainError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../services/domain.errors.js";
import type { ErrorResponse } from "@campushub/shared";

function statusFor(err: DomainError): number {
  if (err instanceof ValidationError) {
    return 400;
  }
  if (err instanceof UnauthorizedError) {
    return 401;
  }
  if (err instanceof ForbiddenError) {
    return 403;
  }
  if (err instanceof NotFoundError) {
    return 404;
  }
  if (err instanceof ConflictError) {
    return 409;
  }
  return 500;
}

// express.json() tags its errors with a `type`: entity.parse.failed for malformed
// JSON, entity.too.large for a body over the configured limit.
function hasBodyParserType(err: unknown, type: string): boolean {
  return err instanceof Error && "type" in err && err.type === type;
}

export function notFound(req: Request, res: Response<ErrorResponse>): void {
  res.status(404).json({
    code: "NOT_FOUND",
    message: `Cannot ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response<ErrorResponse>,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof DomainError) {
    res.status(statusFor(err)).json({ code: err.code, message: err.message });
    return;
  }
  if (hasBodyParserType(err, "entity.too.large")) {
    res.status(413).json({
      code: "PAYLOAD_TOO_LARGE",
      message: "Request body exceeds the 10 kB limit.",
    });
    return;
  }
  if (
    err instanceof SyntaxError &&
    hasBodyParserType(err, "entity.parse.failed")
  ) {
    res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Request body is not valid JSON.",
    });
    return;
  }
  console.error(err);
  // Generic body only: driver errors and stack traces must never reach a client.
  res
    .status(500)
    .json({ code: "INTERNAL_ERROR", message: "Internal Server Error" });
}
