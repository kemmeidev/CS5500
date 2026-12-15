import type { NextFunction, Request, Response } from "express";
import { config } from "../config/env.config.js";

// Every method and request header the /api/v1 routes accept from a browser.
const ALLOWED_METHODS = "GET, POST, PATCH, OPTIONS";
const ALLOWED_HEADERS = "Authorization, Content-Type";
const PREFLIGHT_MAX_AGE_SECONDS = "600";

/**
 * CORS for the deployed SPA: only origins listed in CLIENT_ORIGIN get the
 * Access-Control-* headers. Any other origin gets none, so the browser blocks the
 * response. Same-origin and non-browser callers (no Origin header) are unaffected.
 */
export function corsPolicy(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // The response depends on Origin, so a shared cache must key on it.
  res.vary("Origin");
  const origin = req.get("Origin");
  if (origin === undefined || !config.clientOrigins.includes(origin)) {
    next();
    return;
  }
  res.set("Access-Control-Allow-Origin", origin);
  if (req.method === "OPTIONS") {
    res.set({
      "Access-Control-Allow-Methods": ALLOWED_METHODS,
      "Access-Control-Allow-Headers": ALLOWED_HEADERS,
      "Access-Control-Max-Age": PREFLIGHT_MAX_AGE_SECONDS,
    });
    res.status(204).end();
    return;
  }
  next();
}
