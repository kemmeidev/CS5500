import { describe, expect, it } from "@jest/globals";
import request from "supertest";
import app from "../../app.js";

// setup.ts sets CLIENT_ORIGIN to exactly this origin.
const ALLOWED = "https://app.campushub.test";
const OTHER = "https://evil.example";

describe("CORS allowlist (CLIENT_ORIGIN)", () => {
  it("adds Access-Control-Allow-Origin for the allowed origin", async () => {
    const res = await request(app).get("/api/v1/health").set("Origin", ALLOWED);

    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe(ALLOWED);
    expect(res.headers["vary"]).toMatch(/Origin/);
  });

  it("sends no CORS headers to an origin that is not listed", async () => {
    const res = await request(app).get("/api/v1/health").set("Origin", OTHER);

    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    expect(res.headers["vary"]).toMatch(/Origin/);
  });

  it("serves requests without an Origin header unchanged", async () => {
    const res = await request(app).get("/api/v1/health");

    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("answers a preflight from the allowed origin with 204", async () => {
    const res = await request(app)
      .options("/api/v1/reservations")
      .set("Origin", ALLOWED)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "authorization, content-type");

    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe(ALLOWED);
    expect(res.headers["access-control-allow-methods"]).toContain("POST");
    expect(res.headers["access-control-allow-methods"]).toContain("PATCH");
    expect(res.headers["access-control-allow-headers"]).toContain(
      "Authorization",
    );
  });

  it("gives a preflight from another origin no CORS approval", async () => {
    const res = await request(app)
      .options("/api/v1/reservations")
      .set("Origin", OTHER)
      .set("Access-Control-Request-Method", "POST");

    expect(res.status).not.toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    expect(res.headers["access-control-allow-methods"]).toBeUndefined();
  });
});
