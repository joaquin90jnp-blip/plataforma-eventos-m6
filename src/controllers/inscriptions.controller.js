import * as inscriptionsService from "../services/inscriptions.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const createInscription = asyncHandler(async (req, res) => {
  const { event_id } = req.body;
  const userId = req.user.id;

  if (!event_id) {
    return res.status(400).json({
      status: "error",
      message: "event_id es obligatorio",
    });
  }

  const inscription = await inscriptionsService.createInscription(event_id, userId);
  res.status(201).json({ status: "success", payload: inscription });
});

export const getMyInscriptions = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const inscriptions = await inscriptionsService.getMyInscriptions(userId, req.query);
  res.json({ status: "success", payload: inscriptions });
});

export const cancelInscription = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  const inscription = await inscriptionsService.cancelInscription(id, userId);
  res.json({ status: "success", payload: inscription });
});