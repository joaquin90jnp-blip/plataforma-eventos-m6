import mongoose from "mongoose";

export const INSCRIPTION_STATUSES = ["CONFIRMADA", "CANCELADA", "EN_LISTA_DE_ESPERA"];

const inscriptionSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: INSCRIPTION_STATUSES,
      default: "CONFIRMADA",
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// Índice único compuesto para evitar inscripciones duplicadas
inscriptionSchema.index({ event: 1, user: 1 }, { unique: true });

/**
 * Representación pública de una inscripción.
 */
export function toPublicInscription(inscription) {
  return {
    id: String(inscription._id ?? inscription.id),
    event: inscription.event,
    user: inscription.user,
    status: inscription.status,
    createdAt: inscription.createdAt,
    updatedAt: inscription.updatedAt,
  };
}

const Inscription = mongoose.model("Inscription", inscriptionSchema);

export default Inscription;