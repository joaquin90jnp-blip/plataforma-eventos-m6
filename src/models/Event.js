import mongoose from "mongoose";

export const EVENT_STATUSES = ["draft", "published", "cancelled", "finished"];

/**
 * Evento de dominio inmutable: representa un hecho que ya ocurrió.
 * No se puede modificar tras su creación.
 */
export class EventPublished {
  constructor({ eventId, title, date, publishedAt }) {
    Object.freeze(this);
    this.eventId = eventId;
    this.title = title;
    this.date = date;
    this.publishedAt = publishedAt;
  }
}

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    date: { type: Date, required: true },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "La capacidad debe ser un número entero",
      },
    },
    location: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    price: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: EVENT_STATUSES,
      default: "draft",
      required: true,
    },
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    domainEvents: {
      type: [
        {
          eventId: String,
          title: String,
          date: Date,
          publishedAt: Date,
        },
      ],
      default: [],
      select: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    methods: {
      /**
       * Publica el evento si cumple las reglas de negocio.
       * - Solo desde DRAFT a PUBLISHED
       * - La fecha del evento debe ser futura
       * Genera EventPublished como evento de dominio.
       */
      publish() {
        if (this.status === "published") {
          throw new Error("El evento ya está publicado");
        }
        if (this.status !== "draft") {
          throw new Error(`No se puede publicar desde estado ${this.status}`);
        }
        const now = new Date();
        if (this.date <= now) {
          throw new Error("No se puede publicar un evento cuya fecha ya ha pasado");
        }

        this.status = "published";

        const domainEvent = new EventPublished({
          eventId: String(this._id),
          title: this.title,
          date: this.date,
          publishedAt: now,
        });

        this.domainEvents.push(domainEvent);
        return domainEvent;
      },

      /**
       * Obtiene los eventos de dominio no procesados y los limpia.
       * Útil para publicarlos en el message bus tras guardar.
       */
      pullDomainEvents() {
        const events = [...this.domainEvents];
        this.domainEvents = [];
        return events;
      },
    },
  },
);

eventSchema.index({ date: 1 });
eventSchema.index({ status: 1, date: 1 });
eventSchema.index({ category: 1, date: 1 });

export function toPublicEvent(event) {
  return {
    id: String(event._id ?? event.id),
    title: event.title,
    description: event.description,
    category: event.category,
    date: event.date instanceof Date ? event.date.toISOString() : event.date,
    location: event.location,
    capacity: event.capacity,
    price: event.price,
    status: event.status,
    organizer: event.organizer ? String(event.organizer) : null,
  };
}

const Event = mongoose.model("Event", eventSchema);

export default Event;