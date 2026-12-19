import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import Event from "../src/models/Event.js";
import Inscription from "../src/models/Inscription.js";
import User from "../src/models/User.js";
import {
  clearDatabase,
  startTestDB,
  stopTestDB,
} from "../test-utils/mongo.js";

const validEvent = {
  title: "Conferencia de backend",
  description: "Arquitectura en capas",
  category: "tech",
  date: new Date("2026-11-15T18:00:00Z"),
  capacity: 2,
  location: "Auditorio",
  price: 0,
  status: "published",
};

const validUser = {
  first_name: "Ana",
  last_name: "Pérez",
  email: "ana@mail.com",
  password: "Secreta123",
};

let mongo;
let userCookie;
let userId;

before(async () => {
  mongo = await startTestDB();
  await Event.init();
  await Inscription.init();
  await User.init();
});

after(async () => {
  await stopTestDB(mongo);
});

beforeEach(async () => {
  await clearDatabase();
  // Create a user and login to get cookie
  const registerRes = await request(app)
    .post("/api/sessions/register")
    .send(validUser);
  userId = registerRes.body.payload.id;
  const loginRes = await request(app)
    .post("/api/sessions/login")
    .send({ email: "ana@mail.com", password: "Secreta123" });
  userCookie = loginRes.headers["set-cookie"];
});

function createEvent(overrides = {}) {
  return Event.create({ ...validEvent, organizer: userId, ...overrides });
}

describe("Modelo Inscription", () => {
  it("acepta una inscripción válida y aplica defaults", () => {
    const event = new Event({
      title: "Charla",
      date: new Date(),
      capacity: 10,
    });
    const user = new User(validUser);
    const inscription = new Inscription({
      event: event._id,
      user: user._id,
    });

    assert.equal(inscription.validateSync(), undefined);
    assert.equal(inscription.status, "CONFIRMADA");
  });

  it("exige event y user", () => {
    const { errors } = new Inscription({}).validateSync();
    assert.ok(errors.event);
    assert.ok(errors.user);
  });

  it("rechaza un estado fuera del enum", () => {
    const event = new Event({ title: "Charla", date: new Date(), capacity: 10 });
    const user = new User(validUser);
    const { errors } = new Inscription({
      event: event._id,
      user: user._id,
      status: "INVALIDO",
    }).validateSync();
    assert.ok(errors.status);
  });

  it("define índice único compuesto (event, user)", () => {
    const indexes = Inscription.schema.indexes();
    const hasUniqueIndex = indexes.some(
      ([fields, options]) => fields.event === 1 && fields.user === 1 && options.unique === true
    );
    assert.ok(hasUniqueIndex, "Debe existir índice único en (event, user)");
  });
});

describe("POST /api/inscriptions", () => {
  it("crea inscripción CONFIRMADA cuando hay cupo disponible", async () => {
    const event = await createEvent({ capacity: 2 });

    const res = await request(app)
      .post("/api/inscriptions")
      .set("Cookie", userCookie)
      .send({ event_id: String(event._id) });

    assert.equal(res.status, 201);
    assert.equal(res.body.status, "success");
    assert.equal(res.body.payload.status, "CONFIRMADA");
    assert.equal(res.body.payload.event, String(event._id));
  });

  it("crea inscripción EN_LISTA_DE_ESPERA cuando no hay cupo", async () => {
    const event = await createEvent({ capacity: 1 });

    // Primera inscripción: ocupa el cupo
    await request(app)
      .post("/api/inscriptions")
      .set("Cookie", userCookie)
      .send({ event_id: String(event._id) });

    // Segundo usuario (necesitamos otro usuario)
    const user2 = { ...validUser, email: "juan@mail.com" };
    await request(app).post("/api/sessions/register").send(user2);
    const loginRes2 = await request(app)
      .post("/api/sessions/login")
      .send({ email: "juan@mail.com", password: "Secreta123" });
    const user2Cookie = loginRes2.headers["set-cookie"];

    const res = await request(app)
      .post("/api/inscriptions")
      .set("Cookie", user2Cookie)
      .send({ event_id: String(event._id) });

    assert.equal(res.status, 201);
    assert.equal(res.body.status, "success");
    assert.equal(res.body.payload.status, "EN_LISTA_DE_ESPERA");
  });

  it("rechaza inscripción duplicada del mismo usuario al mismo evento", async () => {
    const event = await createEvent({ capacity: 2 });

    // Primera inscripción
    await request(app)
      .post("/api/inscriptions")
      .set("Cookie", userCookie)
      .send({ event_id: String(event._id) });

    // Segunda inscripción del mismo usuario
    const res = await request(app)
      .post("/api/inscriptions")
      .set("Cookie", userCookie)
      .send({ event_id: String(event._id) });

    assert.equal(res.status, 409);
    assert.equal(res.body.status, "error");
    assert.equal(res.body.message, "El usuario ya está inscrito en este evento");
  });

  it("responde 400 si falta event_id", async () => {
    const res = await request(app)
      .post("/api/inscriptions")
      .set("Cookie", userCookie)
      .send({});

    assert.equal(res.status, 400);
    assert.equal(res.body.status, "error");
  });

  it("responde 404 si el evento no existe", async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    const res = await request(app)
      .post("/api/inscriptions")
      .set("Cookie", userCookie)
      .send({ event_id: fakeId });

    assert.equal(res.status, 404);
    assert.equal(res.body.status, "error");
    assert.equal(res.body.message, "Evento no encontrado");
  });

  it("responde 401 sin autenticación", async () => {
    const event = await createEvent();
    const res = await request(app)
      .post("/api/inscriptions")
      .send({ event_id: String(event._id) });

    assert.equal(res.status, 401);
  });
});

describe("GET /api/inscriptions (mis inscripciones)", () => {
  it("devuelve las inscripciones del usuario autenticado", async () => {
    const event = await createEvent({ capacity: 2 });

    await request(app)
      .post("/api/inscriptions")
      .set("Cookie", userCookie)
      .send({ event_id: String(event._id) });

    const res = await request(app)
      .get("/api/inscriptions")
      .set("Cookie", userCookie);

    assert.equal(res.status, 200);
    assert.equal(res.body.status, "success");
    assert.equal(res.body.payload.length, 1);
    assert.equal(res.body.payload[0].status, "CONFIRMADA");
    assert.equal(res.body.payload[0].event.title, event.title);
  });

  it("responde 401 sin autenticación", async () => {
    const res = await request(app).get("/api/inscriptions");
    assert.equal(res.status, 401);
  });
});

describe("DELETE /api/inscriptions/:id (cancelar inscripción)", () => {
  it("cancela una inscripción CONFIRMADA y libera cupo", async () => {
    const event = await createEvent({ capacity: 1 });

    const createRes = await request(app)
      .post("/api/inscriptions")
      .set("Cookie", userCookie)
      .send({ event_id: String(event._id) });

    const inscriptionId = createRes.body.payload.id;

    const res = await request(app)
      .delete(`/api/inscriptions/${inscriptionId}`)
      .set("Cookie", userCookie);

    assert.equal(res.status, 200);
    assert.equal(res.body.status, "success");
    assert.equal(res.body.payload.status, "CANCELADA");

    // Verificar que el cupo se liberó: otra persona puede inscribirse CONFIRMADA
    const user2 = { ...validUser, email: "juan@mail.com" };
    await request(app).post("/api/sessions/register").send(user2);
    const loginRes2 = await request(app)
      .post("/api/sessions/login")
      .send({ email: "juan@mail.com", password: "Secreta123" });
    const user2Cookie = loginRes2.headers["set-cookie"];

    const newInscription = await request(app)
      .post("/api/inscriptions")
      .set("Cookie", user2Cookie)
      .send({ event_id: String(event._id) });

    assert.equal(newInscription.body.payload.status, "CONFIRMADA");
  });

  it("cancela una inscripción EN_LISTA_DE_ESPERA", async () => {
    const event = await createEvent({ capacity: 1 });

    // Usuario 1 ocupa el cupo
    await request(app)
      .post("/api/inscriptions")
      .set("Cookie", userCookie)
      .send({ event_id: String(event._id) });

    // Usuario 2 va a lista de espera
    const user2 = { ...validUser, email: "juan@mail.com" };
    await request(app).post("/api/sessions/register").send(user2);
    const loginRes2 = await request(app)
      .post("/api/sessions/login")
      .send({ email: "juan@mail.com", password: "Secreta123" });
    const user2Cookie = loginRes2.headers["set-cookie"];

    const createRes = await request(app)
      .post("/api/inscriptions")
      .set("Cookie", user2Cookie)
      .send({ event_id: String(event._id) });

    const inscriptionId = createRes.body.payload.id;

    const res = await request(app)
      .delete(`/api/inscriptions/${inscriptionId}`)
      .set("Cookie", user2Cookie);

    assert.equal(res.status, 200);
    assert.equal(res.body.payload.status, "CANCELADA");
  });

  it("responde 404 si la inscripción no existe", async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    const res = await request(app)
      .delete(`/api/inscriptions/${fakeId}`)
      .set("Cookie", userCookie);

    assert.equal(res.status, 404);
  });

  it("responde 403 si intenta cancelar inscripción ajena", async () => {
    const event = await createEvent({ capacity: 2 });

    const createRes = await request(app)
      .post("/api/inscriptions")
      .set("Cookie", userCookie)
      .send({ event_id: String(event._id) });

    const inscriptionId = createRes.body.payload.id;

    // Otro usuario intenta cancelar
    const user2 = { ...validUser, email: "juan@mail.com" };
    await request(app).post("/api/sessions/register").send(user2);
    const loginRes2 = await request(app)
      .post("/api/sessions/login")
      .send({ email: "juan@mail.com", password: "Secreta123" });
    const user2Cookie = loginRes2.headers["set-cookie"];

    const res = await request(app)
      .delete(`/api/inscriptions/${inscriptionId}`)
      .set("Cookie", user2Cookie);

    assert.equal(res.status, 403);
  });

  it("responde 401 sin autenticación", async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    const res = await request(app).delete(`/api/inscriptions/${fakeId}`);
    assert.equal(res.status, 401);
  });
});