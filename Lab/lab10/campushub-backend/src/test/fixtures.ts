import jwt from "jsonwebtoken";
import type { UserRole } from "@campushub/shared";
import type { IAuthUser } from "../services/auth.service.js";
import { ResourceModel } from "../models/Resource.model.js";
import type { IResource } from "../models/Resource.model.js";

export const MISSING_ID = "66f0000000000000000009ff";

// setup.ts installs this as JWT_SECRET, so tokens signed here verify in the app.
export const TEST_JWT_SECRET = "test-only-jwt-secret-0123456789abcdef";

export function tokenFor(userId: string, role: UserRole = "STUDENT"): string {
  return jwt.sign({ role }, TEST_JWT_SECRET, {
    algorithm: "HS256",
    subject: userId,
    expiresIn: "5m",
  });
}

/** Service-level caller allowed to act for any user, for tests not about ownership. */
export const ADMIN_ACTOR: IAuthUser = { userId: "admin-1", role: "ADMIN" };

/** `Authorization` header value for Supertest's `.set("Authorization", …)`. */
export function authHeader(userId: string, role: UserRole = "STUDENT"): string {
  return `Bearer ${tokenFor(userId, role)}`;
}

export async function createResource(
  overrides: Partial<IResource> = {},
): Promise<string> {
  const doc = await ResourceModel.create({
    name: "Study Room 302",
    type: "ROOM",
    location: "Snell Library, 3rd Floor",
    isAvailable: true,
    ...overrides,
  });
  return doc._id.toHexString();
}

export interface IReservationBody {
  resourceId: string;
  userId: string;
  startTime: string;
  endTime: string;
}

export function reservationBody(
  resourceId: string,
  startTime = "2026-12-01T10:00:00.000Z",
  endTime = "2026-12-01T11:00:00.000Z",
  userId = "student-1",
): IReservationBody {
  return { resourceId, userId, startTime, endTime };
}
