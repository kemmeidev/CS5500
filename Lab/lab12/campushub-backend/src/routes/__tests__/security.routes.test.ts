import { describe, expect, it } from "@jest/globals";
import jwt from "jsonwebtoken";
import request from "supertest";
import type { Response } from "supertest";
import type { ErrorResponse, Reservation } from "@campushub/shared";
import app from "../../app.js";
import {
  MISSING_ID,
  TEST_JWT_SECRET,
  authHeader,
  createResource,
  reservationBody,
} from "../../test/fixtures.js";

// Lab 10 security regression suite: each case maps to a finding in
// ../../../../docs/security-audit.md and fails against the unpatched lab9 API.

const OWNER = "student-1";
const ATTACKER = "student-2";

function errorOf(res: Response): ErrorResponse {
  return res.body as ErrorResponse;
}
function reservationOf(res: Response): Reservation {
  return res.body as Reservation;
}

async function createOwnedReservation(): Promise<Reservation> {
  const resourceId = await createResource();
  const res = await request(app)
    .post("/api/v1/reservations")
    .set("Authorization", authHeader(OWNER))
    .send(reservationBody(resourceId));
  expect(res.status).toBe(201);
  return reservationOf(res);
}

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

describe("authentication (A07: identification and authentication failures)", () => {
  const cases: [string, () => Promise<string>][] = [
    ["no Authorization header", (): Promise<string> => Promise.resolve("")],
    [
      "a non-Bearer scheme",
      (): Promise<string> => Promise.resolve("Basic dXNlcjpwYXNz"),
    ],
    [
      "a token signed with the wrong secret",
      (): Promise<string> =>
        Promise.resolve(
          `Bearer ${jwt.sign({ role: "STUDENT" }, "wrong-secret-wrong-secret-wrong-secret", { subject: OWNER })}`,
        ),
    ],
    [
      "an expired token",
      (): Promise<string> =>
        Promise.resolve(
          `Bearer ${jwt.sign({ role: "STUDENT", exp: Math.floor(Date.now() / 1000) - 60 }, TEST_JWT_SECRET, { subject: OWNER })}`,
        ),
    ],
    [
      'an unsigned alg "none" token',
      (): Promise<string> =>
        Promise.resolve(
          `Bearer ${base64url({ alg: "none", typ: "JWT" })}.${base64url({ sub: OWNER, role: "ADMIN" })}.`,
        ),
    ],
    [
      "a token whose role is not a known role",
      (): Promise<string> =>
        Promise.resolve(
          `Bearer ${jwt.sign({ role: "ROOT" }, TEST_JWT_SECRET, { subject: OWNER })}`,
        ),
    ],
    [
      "a token without a subject",
      (): Promise<string> =>
        Promise.resolve(
          `Bearer ${jwt.sign({ role: "STUDENT" }, TEST_JWT_SECRET)}`,
        ),
    ],
  ];

  it.each(cases)(
    "rejects %s with 401 on every reservation route",
    async (_name, header) => {
      const value = await header();
      const resourceId = await createResource();
      const withAuth = (req: request.Test): request.Test =>
        value === "" ? req : req.set("Authorization", value);

      const responses = [
        await withAuth(request(app).post("/api/v1/reservations")).send(
          reservationBody(resourceId, undefined, undefined, OWNER),
        ),
        await withAuth(request(app).get(`/api/v1/reservations/user/${OWNER}`)),
        await withAuth(
          request(app).patch(`/api/v1/reservations/${MISSING_ID}/cancel`),
        ),
      ];
      for (const res of responses) {
        expect(res.status).toBe(401);
        expect(res.body).toEqual({
          code: "UNAUTHORIZED",
          message: expect.any(String) as unknown,
        });
      }
    },
  );

  it("keeps GET /resources public", async () => {
    const res = await request(app).get("/api/v1/resources");
    expect(res.status).toBe(200);
  });
});

describe("authorization / IDOR (A01: broken access control)", () => {
  it("forbids cancelling another user's reservation and leaves it intact", async () => {
    const reservation = await createOwnedReservation();
    const res = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}/cancel`)
      .set("Authorization", authHeader(ATTACKER));
    expect(res.status).toBe(403);
    expect(errorOf(res).code).toBe("FORBIDDEN");

    const list = await request(app)
      .get(`/api/v1/reservations/user/${OWNER}`)
      .set("Authorization", authHeader(OWNER));
    expect((list.body as Reservation[])[0]?.status).toBe("CONFIRMED");
  });

  it("lets the owner cancel their own reservation", async () => {
    const reservation = await createOwnedReservation();
    const res = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}/cancel`)
      .set("Authorization", authHeader(OWNER));
    expect(res.status).toBe(200);
    expect(reservationOf(res).status).toBe("CANCELLED");
  });

  it("lets an ADMIN cancel any reservation", async () => {
    const reservation = await createOwnedReservation();
    const res = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}/cancel`)
      .set("Authorization", authHeader("admin-1", "ADMIN"));
    expect(res.status).toBe(200);
  });

  it("does not let STAFF cancel another user's reservation", async () => {
    const reservation = await createOwnedReservation();
    const res = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}/cancel`)
      .set("Authorization", authHeader("staff-1", "STAFF"));
    expect(res.status).toBe(403);
  });

  it("returns 404 (not 403) for a missing reservation", async () => {
    const res = await request(app)
      .patch(`/api/v1/reservations/${MISSING_ID}/cancel`)
      .set("Authorization", authHeader(ATTACKER));
    expect(res.status).toBe(404);
  });

  it("forbids listing another user's reservations", async () => {
    await createOwnedReservation();
    const res = await request(app)
      .get(`/api/v1/reservations/user/${OWNER}`)
      .set("Authorization", authHeader(ATTACKER));
    expect(res.status).toBe(403);
    expect(errorOf(res).code).toBe("FORBIDDEN");
  });

  it("lets an ADMIN list any user's reservations", async () => {
    await createOwnedReservation();
    const res = await request(app)
      .get(`/api/v1/reservations/user/${OWNER}`)
      .set("Authorization", authHeader("admin-1", "ADMIN"));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it("forbids creating a reservation on behalf of another user", async () => {
    const resourceId = await createResource();
    const res = await request(app)
      .post("/api/v1/reservations")
      .set("Authorization", authHeader(ATTACKER))
      .send(reservationBody(resourceId, undefined, undefined, OWNER));
    expect(res.status).toBe(403);
    expect(errorOf(res).code).toBe("FORBIDDEN");
  });
});

describe("NoSQL injection and parameter pollution (A03: injection)", () => {
  it("rejects a $-operator object in the body with 400", async () => {
    const resourceId = await createResource();
    const res = await request(app)
      .post("/api/v1/reservations")
      .set("Authorization", authHeader(OWNER))
      .send({ ...reservationBody(resourceId), userId: { $ne: null } });
    expect(res.status).toBe(400);
    expect(errorOf(res)).toEqual({
      code: "VALIDATION_ERROR",
      message:
        "Request key userId.$ne is not allowed: keys must not start with $ or contain a dot.",
    });
  });

  it("rejects a dotted key in the body with 400", async () => {
    const resourceId = await createResource();
    const res = await request(app)
      .post("/api/v1/reservations")
      .set("Authorization", authHeader(OWNER))
      .send({ ...reservationBody(resourceId), "status.x": "CANCELLED" });
    expect(res.status).toBe(400);
    expect(errorOf(res).message).toMatch(
      /must not start with \$ or contain a dot/,
    );
  });

  it("rejects a nested $-operator inside an array in the body", async () => {
    const res = await request(app)
      .post("/api/v1/reservations")
      .set("Authorization", authHeader(OWNER))
      .send({ resourceId: [{ $gt: "" }] });
    expect(res.status).toBe(400);
    expect(errorOf(res).message).toMatch(/resourceId\.0\.\$gt/);
  });

  it("rejects a $-prefixed query key", async () => {
    const res = await request(app).get("/api/v1/resources?$where=1");
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe("VALIDATION_ERROR");
  });

  it("rejects a repeated query parameter (HTTP parameter pollution)", async () => {
    const res = await request(app).get("/api/v1/resources?type=ROOM&type=LAB");
    expect(res.status).toBe(400);
    expect(errorOf(res)).toEqual({
      code: "VALIDATION_ERROR",
      message: "Query parameter type must be given exactly once.",
    });
  });

  it("rejects a $-prefixed path parameter on the list route", async () => {
    const res = await request(app)
      .get("/api/v1/reservations/user/$where")
      .set("Authorization", authHeader("$where"));
    expect(res.status).toBe(400);
  });

  it("rejects an oversized JSON body with 413", async () => {
    const res = await request(app)
      .post("/api/v1/reservations")
      .set("Authorization", authHeader(OWNER))
      .send({ userId: "x".repeat(20_000) });
    expect(res.status).toBe(413);
    expect(errorOf(res).code).toBe("PAYLOAD_TOO_LARGE");
  });
});

describe("security headers (A05: security misconfiguration)", () => {
  it("does not advertise the framework in X-Powered-By", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});
