import { Router } from "express";
import {
  createEvent,
  getEventById,
  listEvents,
  updateEvent,
  updateEventStatus,
} from "../controllers/events.controller.js";
import { auth } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";
import { methodNotAllowed } from "../middlewares/methodNotAllowed.js";

const router = Router();

router.get("/", listEvents);
router.post("/", auth, authorize("organizer", "admin"), createEvent);
router.all("/", methodNotAllowed(["GET", "HEAD", "POST"]));

router.get("/:id", getEventById);
router.put("/:id", auth, authorize("organizer", "admin"), updateEvent);
router.patch(
  "/:id/status",
  auth,
  authorize("organizer", "admin"),
  updateEventStatus,
);
router.all("/:id/status", methodNotAllowed(["PATCH"]));
router.all("/:id", methodNotAllowed(["GET", "HEAD", "PUT"]));

export default router;
