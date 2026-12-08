import express from "express";
import type { Express } from "express";
import { corsPolicy } from "./middleware/cors.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { sanitizeRequest } from "./middleware/sanitize.js";
import healthRoutes from "./routes/health.routes.js";
import reservationRoutes from "./routes/reservation.routes.js";
import resourceRoutes from "./routes/resource.routes.js";

// Assembly only: no database connection and no listen, so tests can drive the app
// through Supertest. src/server.ts is the runtime entry point.
const app: Express = express();

// Do not advertise the framework (OWASP A05).
app.disable("x-powered-by");
// Before every parser, so a preflight is answered without touching the body.
app.use(corsPolicy);
// The largest valid body is a few hundred bytes; the cap bounds parser work.
app.use(express.json({ limit: "10kb" }));
app.use(sanitizeRequest);

app.use("/api/v1", healthRoutes);
app.use("/api/v1", resourceRoutes);
app.use("/api/v1", reservationRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
