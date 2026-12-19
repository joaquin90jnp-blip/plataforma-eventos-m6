import * as eventsRepository from "../repositories/events.repository.js";
import { EVENT_STATUSES, toPublicEvent } from "../models/Event.js";
import { httpError } from "../utils/httpError.js";
import { isEmptyValue } from "../utils/validation.js";

export const DEFAULT_PAGE = 1;
export const DEFAULT_EVENTS_LIMIT = 20;
export const MAX_EVENTS_LIMIT = 100;
const PAGINATION_ERROR = "Parámetros de paginación inválidos";
const SORT_ERROR = "Parámetros de ordenamiento inválidos";
const DATE_RANGE_ERROR = "Rango de fechas inválido";

export const EVENT_SORT_FIELDS = ["date", "price", "title", "createdAt"];

/**
 * Transiciones permitidas para PATCH /api/events/:id/status.
 * cancelled y finished son terminales: un evento cancelado no se modifica.
 */
export const STATUS_TRANSITIONS = {
  draft: ["published", "cancelled"],
  published: ["draft", "finished", "cancelled"],
  finished: [],
  cancelled: [],
};

function parseInteger(value, { min, max }) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw httpError(400, PAGINATION_ERROR);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw httpError(400, PAGINATION_ERROR);
  }
  return parsed;
}

/**
 * Normaliza `page` y `limit` desde el query string.
 * Valores ausentes usan 1 y 20; los inválidos producen 400.
 */
export function parsePagination({ page, limit } = {}) {
  return {
    page:
      page === undefined || page === ""
        ? DEFAULT_PAGE
        : parseInteger(page, { min: 1, max: Number.MAX_SAFE_INTEGER }),
    limit:
      limit === undefined || limit === ""
        ? DEFAULT_EVENTS_LIMIT
        : parseInteger(limit, { min: 1, max: MAX_EVENTS_LIMIT }),
  };
}

/**
 * Traduce `sort` (por ejemplo `date`, `-date`, `price,-date`) a un objeto
 * de ordenamiento de Mongoose. Por defecto ordena por fecha ascendente.
 */
export function parseSort(sort, order) {
  if (sort === undefined || sort === "") {
    if (order === undefined || order === "") return { date: 1 };
    sort = "date";
  }
  if (typeof sort !== "string") throw httpError(400, SORT_ERROR);
  if (order !== undefined && order !== "" && !["asc", "desc"].includes(order)) {
    throw httpError(400, SORT_ERROR);
  }

  const result = {};
  for (const raw of sort.split(",")) {
    const token = raw.trim();
    const descending = token.startsWith("-");
    const field = descending ? token.slice(1) : token;
    if (!EVENT_SORT_FIELDS.includes(field)) {
      throw httpError(400, SORT_ERROR);
    }
    const effectiveDescending = descending || order === "desc";
    result[field] = effectiveDescending ? -1 : 1;
  }
  return Object.keys(result).length > 0 ? result : { date: 1 };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseDateBoundary(value, { endOfDay = false } = {}) {
  if (typeof value !== "string" || value.trim() === "") {
    throw httpError(400, DATE_RANGE_ERROR);
  }
  const trimmed = value.trim();
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  const date = new Date(
    dateOnly
      ? `${trimmed}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`
      : trimmed,
  );
  if (Number.isNaN(date.getTime())) {
    throw httpError(400, DATE_RANGE_ERROR);
  }
  return date;
}

/**
 * Construye el filtro de Mongo a partir del query string:
 * status, category, location, dateFrom y dateTo.
 */
export function parseFilters({ status, category, location, dateFrom, dateTo } = {}) {
  const filter = {};

  if (status !== undefined && status !== "") {
    if (!EVENT_STATUSES.includes(status)) {
      throw httpError(400, "Estado inválido");
    }
    filter.status = status;
  }

  if (!isEmptyValue(category)) {
    filter.category = new RegExp(`^${escapeRegex(String(category).trim())}$`, "i");
  }

  if (!isEmptyValue(location)) {
    filter.location = new RegExp(escapeRegex(String(location).trim()), "i");
  }

  if (!isEmptyValue(dateFrom) || !isEmptyValue(dateTo)) {
    const date = {};
    if (!isEmptyValue(dateFrom)) {
      date.$gte = parseDateBoundary(dateFrom);
    }
    if (!isEmptyValue(dateTo)) {
      date.$lte = parseDateBoundary(dateTo, { endOfDay: true });
    }
    if (date.$gte && date.$lte && date.$gte > date.$lte) {
      throw httpError(400, DATE_RANGE_ERROR);
    }
    filter.date = date;
  }

  return filter;
}

/**
 * Listado público con filtros, ordenamiento y paginación.
 */
export async function getEvents(query = {}) {
  const { page, limit } = parsePagination(query);
  const sort = parseSort(query.sort, query.order);
  const filter = parseFilters(query);

  const { data, total } = await eventsRepository.findPage({
    filter,
    sort,
    skip: (page - 1) * limit,
    limit,
  });

  return {
    data: data.map(toPublicEvent),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

function isOwner(event, actor) {
  return (
    event.organizer !== null &&
    event.organizer !== undefined &&
    String(event.organizer) === String(actor.id)
  );
}

export function assertCanManageEvent(event, actor) {
  if (actor?.role === "admin") return;
  if (!isOwner(event, actor)) {
    throw httpError(403, "No tenés permisos para realizar esta acción");
  }
}

async function findEventOr404(id) {
  const event = await eventsRepository.findById(id);
  if (!event) {
    throw httpError(404, "Evento no encontrado");
  }
  return event;
}

/**
 * Consulta pública de un evento por id.
 */
export async function getEventById(id) {
  const event = await findEventOr404(id);
  return toPublicEvent(event);
}

const TEXT_FIELDS = {
  title: "El título",
  description: "La descripción",
  category: "La categoría",
  location: "La ubicación",
};

function assertRequiredText(data, { partial = false } = {}) {
  for (const [field, label] of Object.entries(TEXT_FIELDS)) {
    if (partial && data[field] === undefined) continue;
    if (isEmptyValue(data[field])) {
      throw httpError(400, `${label} es obligatorio`);
    }
  }
}

function assertCapacity(value, { required = true } = {}) {
  if (value === undefined || value === null) {
    if (required) throw httpError(400, "La capacidad es obligatoria");
    return;
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw httpError(400, "La capacidad debe ser un entero mayor a 0");
  }
}

function assertPrice(value, { required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw httpError(400, "El precio es obligatorio");
    return;
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw httpError(400, "El precio debe ser un número mayor o igual a 0");
  }
  if (value < 0) {
    throw httpError(400, "El precio no puede ser negativo");
  }
}

function parseDateInput(value) {
  if (value === undefined || value === null || value === "") {
    throw httpError(400, "La fecha del evento es obligatoria");
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw httpError(400, "La fecha del evento es inválida");
  }
  return date;
}

function assertFutureDate(value) {
  const date = parseDateInput(value);
  if (date.getTime() <= Date.now()) {
    throw httpError(400, "La fecha del evento no puede ser pasada");
  }
  return date;
}

function assertValidStatus(status) {
  if (!EVENT_STATUSES.includes(status)) {
    throw httpError(400, "Estado inválido");
  }
}

const CREATE_FIELDS = [
  "title",
  "description",
  "category",
  "date",
  "location",
  "capacity",
  "price",
  "status",
];

const UPDATE_FIELDS = [
  "title",
  "description",
  "category",
  "date",
  "location",
  "capacity",
  "price",
];

function pickFields(input, fields) {
  const data = {};
  for (const field of fields) {
    if (input?.[field] !== undefined) data[field] = input[field];
  }
  return data;
}

/**
 * Crea un evento a nombre del usuario autenticado. El organizer siempre se
 * toma del JWT; el que venga en el body se ignora.
 */
export async function createEvent(input, actor) {
  const data = pickFields(input, CREATE_FIELDS);

  assertRequiredText(data);
  data.date = assertFutureDate(data.date);
  assertCapacity(data.capacity);
  assertPrice(data.price);
  if (data.status !== undefined) assertValidStatus(data.status);

  data.organizer = actor.id;
  const event = await eventsRepository.createEvent(data);
  return toPublicEvent(event);
}

function assertNotCancelled(event) {
  if (event.status === "cancelled") {
    throw httpError(400, "No se puede modificar un evento cancelado");
  }
}

/**
 * Modifica los datos de un evento (PUT). Organizer solo si es propio; admin
 * cualquiera. El estado se cambia únicamente por PATCH /:id/status.
 */
export async function updateEvent(id, input, actor) {
  const event = await findEventOr404(id);
  assertCanManageEvent(event, actor);
  assertNotCancelled(event);

  if (
    input?.status !== undefined &&
    input.status !== event.status
  ) {
    throw httpError(
      400,
      "Usá PATCH /api/events/:id/status para cambiar el estado",
    );
  }

  const data = pickFields(input, UPDATE_FIELDS);
  assertRequiredText(data, { partial: true });
  if (data.capacity !== undefined) assertCapacity(data.capacity);
  if (data.price !== undefined) assertPrice(data.price);
  if (data.date !== undefined) data.date = assertFutureDate(data.date);

  if (Object.keys(data).length === 0) {
    return toPublicEvent(event);
  }

  const updated = await eventsRepository.updateEvent(id, data);
  return toPublicEvent(updated);
}

/**
 * Cambia el estado de un evento (PATCH /:id/status) respetando las
 * transiciones válidas y la regla de eventos cancelados inmutables.
 */
export async function updateEventStatus(id, input, actor) {
  const event = await findEventOr404(id);
  assertCanManageEvent(event, actor);
  assertNotCancelled(event);

  const newStatus = input?.status;
  if (!EVENT_STATUSES.includes(newStatus)) {
    throw httpError(400, "Estado inválido");
  }

  if (event.status === "finished") {
    if (newStatus === "published") {
      throw httpError(400, "No se puede publicar un evento finalizado o cancelado");
    }
    throw httpError(400, "No se puede modificar un evento finalizado");
  }

  if (newStatus === event.status) {
    throw httpError(400, `El evento ya está en estado ${event.status}`);
  }

  if (!STATUS_TRANSITIONS[event.status].includes(newStatus)) {
    throw httpError(
      400,
      `No se puede cambiar el estado de ${event.status} a ${newStatus}`,
    );
  }

  if (newStatus === "published") {
    if (parseDateInput(event.date).getTime() <= Date.now()) {
      throw httpError(400, "No se puede publicar un evento con fecha pasada");
    }
  }

  const updated = await eventsRepository.updateEvent(id, {
    status: newStatus,
  });
  return toPublicEvent(updated);
}
