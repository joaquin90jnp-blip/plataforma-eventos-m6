import Event from "../models/Event.js";

/**
 * Listado paginado con filtros y ordenamiento. Devuelve documentos planos
 * (lean) y el total de coincidencias para calcular totalPages.
 */
export async function findPage({
  filter = {},
  sort = { date: 1 },
  skip = 0,
  limit = 20,
} = {}) {
  const [data, total] = await Promise.all([
    Event.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Event.countDocuments(filter),
  ]);

  return { data, total };
}

export async function findById(id) {
  return Event.findById(id);
}

export async function create(data) {
  return Event.create(data);
}

export async function updateById(id, data) {
  return Event.findByIdAndUpdate(id, data, {
    new: true,
    runValidators: true,
  });
}
