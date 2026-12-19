import * as eventsDao from "../dao/events.dao.js";

export async function findPage(options) {
  return eventsDao.findPage(options);
}

export async function findById(id) {
  return eventsDao.findById(id);
}

export async function createEvent(data) {
  return eventsDao.create(data);
}

export async function updateEvent(id, data) {
  return eventsDao.updateById(id, data);
}
