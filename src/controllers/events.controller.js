import {
  createEvent as createEventService,
  getEventById as getEventByIdService,
  getEvents,
  updateEvent as updateEventService,
  updateEventStatus as updateEventStatusService,
} from "../services/events.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const listEvents = asyncHandler(async (req, res) => {
  const payload = await getEvents(req.query);
  res.status(200).json({ status: "success", ...payload });
});

export const getEventById = asyncHandler(async (req, res) => {
  const payload = await getEventByIdService(req.params.id);
  res.status(200).json({ status: "success", payload });
});

export const createEvent = asyncHandler(async (req, res) => {
  const payload = await createEventService(req.body, req.user);
  res.status(201).json({ status: "success", payload });
});

export const updateEvent = asyncHandler(async (req, res) => {
  const payload = await updateEventService(
    req.params.id,
    req.body,
    req.user,
  );
  res.status(200).json({ status: "success", payload });
});

export const updateEventStatus = asyncHandler(async (req, res) => {
  const payload = await updateEventStatusService(
    req.params.id,
    req.body,
    req.user,
  );
  res.status(200).json({ status: "success", payload });
});
