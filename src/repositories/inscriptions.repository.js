import * as inscriptionsDao from "../dao/inscriptions.dao.js";

export async function findById(id) {
  return inscriptionsDao.findById(id);
}

export async function findByEventAndUser(eventId, userId) {
  return inscriptionsDao.findByEventAndUser(eventId, userId);
}

export async function findByUser(userId, options) {
  return inscriptionsDao.findByUser(userId, options);
}

export async function countConfirmedByEvent(eventId) {
  return inscriptionsDao.countConfirmedByEvent(eventId);
}

export async function createInscription(data) {
  return inscriptionsDao.create(data);
}

export async function updateInscription(id, data) {
  return inscriptionsDao.updateById(id, data);
}

export async function deleteInscription(id) {
  return inscriptionsDao.deleteById(id);
}