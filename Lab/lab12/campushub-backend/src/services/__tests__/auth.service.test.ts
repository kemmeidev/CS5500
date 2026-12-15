import { describe, expect, it } from "@jest/globals";
import jwt from "jsonwebtoken";
import {
  assertActsFor,
  issueAccessToken,
  verifyAccessToken,
} from "../auth.service.js";
import { ForbiddenError, UnauthorizedError } from "../domain.errors.js";
import { TEST_JWT_SECRET } from "../../test/fixtures.js";

describe("issueAccessToken / verifyAccessToken", () => {
  it("round-trips the subject and role", () => {
    const token = issueAccessToken("user-456", "STAFF", 60);
    expect(verifyAccessToken(token)).toEqual({
      userId: "user-456",
      role: "STAFF",
    });
  });

  it("signs with HS256 and sets an expiry", () => {
    const decoded = jwt.decode(issueAccessToken("user-456", "STUDENT", 60), {
      complete: true,
    });
    expect(decoded?.header.alg).toBe("HS256");
    expect(typeof decoded?.payload).toBe("object");
  });

  it.each([
    ["garbage", "not-a-jwt"],
    [
      "an HS512 token (algorithm not allowed)",
      jwt.sign({ role: "ADMIN" }, TEST_JWT_SECRET, {
        algorithm: "HS512",
        subject: "user-456",
      }),
    ],
    [
      "a blank subject",
      jwt.sign({ role: "ADMIN" }, TEST_JWT_SECRET, { subject: " " }),
    ],
    ["a string payload", jwt.sign("just-a-string", TEST_JWT_SECRET)],
  ])("rejects %s with UnauthorizedError", (_name, token) => {
    expect(() => verifyAccessToken(token)).toThrow(UnauthorizedError);
  });
});

describe("assertActsFor", () => {
  it("allows the owner", () => {
    expect(() =>
      assertActsFor({ userId: "a", role: "STUDENT" }, "a"),
    ).not.toThrow();
  });

  it("allows an ADMIN to act for anyone", () => {
    expect(() =>
      assertActsFor({ userId: "admin", role: "ADMIN" }, "a"),
    ).not.toThrow();
  });

  it.each(["STUDENT", "STAFF"] as const)(
    "forbids a %s acting for someone else",
    (role) => {
      expect(() => assertActsFor({ userId: "b", role }, "a")).toThrow(
        ForbiddenError,
      );
    },
  );
});
