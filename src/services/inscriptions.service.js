import * as inscriptionsRepository from "../repositories/inscriptions.repository.js";
import * as eventsRepository from "../repositories/events.repository.js";
import { toPublicInscription } from "../models/Inscription.js";
import { httpError } from "../utils/httpError.js";

export async function createInscription(eventId, userId) {
  // Verificar que el evento existe
  const event = await eventsRepository.findById(eventId);
  if (!event) {
    throw httpError(404, "Evento no encontrado");
  }

  // Verificar inscripción duplicada
  const existing = await inscriptionsRepository.findByEventAndUser(eventId, userId);
  if (existing) {
    throw httpError(409, "El usuario ya está inscrito en este evento");
  }

  // Contar inscripciones confirmadas actuales
  const confirmedCount = await inscriptionsRepository.countConfirmedByEvent(eventId);

  // Determinar estado según cupo disponible
  const status = confirmedCount < event.capacity ? "CONFIRMADA" : "EN_LISTA_DE_ESPERA";

  const inscription = await inscriptionsRepository.createInscription({
    event: eventId,
    user: userId,
    status,
  });

  return toPublicInscription(inscription);
}

export async function getMyInscriptions(userId, query = {}) {
  const { limit = 20, offset = 0 } = query;
  const inscriptions = await inscriptionsRepository.findByUser(userId, { limit, offset });
  return inscriptions.map(toPublicInscription);
}

export async function cancelInscription(inscriptionId, userId) {
  const inscription = await inscriptionsRepository.findById(inscriptionId);
  if (!inscription) {
    throw httpError(404, "Inscripción no encontrada");
  }

  // Verificar que la inscripción pertenece al usuario
  if (String(inscription.user._id ?? inscription.user) !== String(userId)) {
    throw httpError(403, "No tenés permisos para cancelar esta inscripción");
  }

  // Solo se puede cancelar si no está ya cancelada
  if (inscription.status === "CANCELADA") {
    throw httpError(400, "La inscripción ya está cancelada");
  }

  const updated = await inscriptionsRepository.updateInscription(inscriptionId, {
    status: "CANCELADA",
  });

  return toPublicInscription(updated);
}