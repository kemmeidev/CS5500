import { Router } from "express";
import {
  getUserReservations,
  patchCancelReservation,
  postReservation,
} from "../controllers/reservation.controller.js";
import {
  authenticate,
  authorizeReservationOwner,
  authorizeSelf,
} from "../middleware/auth.js";
import { sanitizeParams } from "../middleware/sanitize.js";

// Paths mirror docs/openapi.yaml; mounted under the spec's /api/v1 server URL.
// Every reservation route is authenticated (401) before it is authorized (403).
const router: Router = Router();

router.post("/reservations", authenticate, postReservation);
router.get(
  "/reservations/user/:userId",
  authenticate,
  sanitizeParams,
  authorizeSelf,
  getUserReservations,
);
router.patch(
  "/reservations/:id/cancel",
  authenticate,
  authorizeReservationOwner,
  patchCancelReservation,
);

export default router;
