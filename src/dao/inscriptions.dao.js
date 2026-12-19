import Inscription from "../models/Inscription.js";
import Event from "../models/Event.js";

export async function findById(id) {
  return Inscription.findById(id).populate("event").populate("user");
}

export async function findByEventAndUser(eventId, userId) {
  return Inscription.findOne({ event: eventId, user: userId });
}

export async function findByUser(userId, { limit = 20, offset = 0 } = {}) {
  return Inscription.find({ user: userId })
    .populate("event")
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit)
    .lean();
}

export async function countConfirmedByEvent(eventId) {
  return Inscription.countDocuments({ event: eventId, status: "CONFIRMADA" });
}

export async function create(data) {
  return Inscription.create(data);
}

export async function updateById(id, data) {
  return Inscription.findByIdAndUpdate(id, data, {
    new: true,
    runValidators: true,
  }).populate("event").populate("user");
}

export async function deleteById(id) {
  return Inscription.findByIdAndDelete(id);
}