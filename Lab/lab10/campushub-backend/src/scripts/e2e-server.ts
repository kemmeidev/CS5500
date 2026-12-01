import { MongoMemoryServer } from "mongodb-memory-server";

// API server for the Playwright E2E suite: a throwaway in-memory MongoDB, seeded
// with the fixed resources, so every run starts from the same data and never
// touches a developer's database.
const mongo = await MongoMemoryServer.create();

// src/config/env.config.ts validates at import time, so the environment must be
// set before anything imports it; hence the dynamic imports below.
process.env["MONGODB_URI"] = mongo.getUri();
process.env["NODE_ENV"] = "test";
process.env["PORT"] ??= "3000";
// playwright.config.ts passes the secret it mints the client's token with.
process.env["JWT_SECRET"] ??= "e2e-only-jwt-secret-0123456789abcdef";

const { connectDatabase, disconnectDatabase } =
  await import("../config/database.config.js");
const { seedDatabase } = await import("../services/seed.service.js");
const { config } = await import("../config/env.config.js");
const { default: app } = await import("../app.js");

await connectDatabase();
await seedDatabase();

const server = app.listen(config.port, (): void => {
  console.warn(`campushub-backend (e2e) listening on port ${config.port}`);
});

function shutdown(signal: NodeJS.Signals): void {
  console.warn(`${signal} received, shutting down e2e server`);
  server.close((): void => {
    disconnectDatabase()
      .then((): Promise<boolean> => mongo.stop())
      .catch((err: unknown): void => {
        console.error(err);
        process.exitCode = 1;
      });
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
