import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import { hashPassword } from "../src/utils/hash.js";
import {
  clearDatabase,
  startTestDB,
  stopTestDB,
} from "../test-utils/mongo.js";

const PASSWORD = "Secreta123";
const DAY = 24 * 60 * 60 * 1000;

function daysFromNow(days) {
  return new Date(Date.now() + days * DAY).toISOString();
}

const validEvent = {
  title: "Congreso Tech 2026",
  description: "Backend y arquitectura",
  category: "workshop",
  date: daysFromNow(30),
  location: "Auditorio",
  capacity: 100,
  price: 1500,
};

let mongo;

before(async () => {
  mongo = await startTestDB();
  await Promise.all([User.init(), Event.init()]);
});

after(async () => {
  await stopTestDB(mongo);
});

beforeEach(async () => {
  await clearDatabase();
});

async function createSession(role, email) {
  const password = await hashPassword(PASSWORD);
  const user = await User.create({
    first_name: "Ana",
    last_name: "Pérez",
    email,
    password,
    role,
  });

  const agent = request.agent(app);
  const login = await agent
    .post("/api/sessions/login")
    .send({ email, password: PASSWORD });
  assert.equal(login.status, 200);

  return { user, agent };
}

describe("POST /api/events (autorización)", () => {
  it("responde 401 sin cookie", async () => {
    const res = await request(app).post("/api/events").send(validEvent);

    assert.equal(res.status, 401);
    assert.deepEqual(res.body, {
      status: "error",
      message: "No autenticado",
    });
  });

  it("responde 403 para rol user", async () => {
    const { agent } = await createSession("user", "user@mail.com");

    const res = await agent.post("/api/events").send(validEvent);

    assert.equal(res.status, 403);
    assert.deepEqual(res.body, {
      status: "error",
      message: "No tenés permisos para realizar esta acción",
    });
    assert.equal(await Event.countDocuments(), 0);
  });

  it("permite crear a un organizer y toma el organizer del JWT", async () => {
    const { user, agent } = await createSession(
      "organizer",
      "organizer@mail.com",
    );

    const res = await agent.post("/api/events").send({
      ...validEvent,
      organizer: "665f2a000000000000000099",
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.status, "success");
    assert.equal(res.body.payload.organizer, String(user._id));
    assert.equal(res.body.payload.title, validEvent.title);
    assert.equal(res.body.payload.category, validEvent.category);
    assert.equal(res.body.payload.price, validEvent.price);
    assert.equal(res.body.payload.status, "draft");
    assert.ok(res.body.payload.id);
  });

  it("permite crear a un admin", async () => {
    const { agent } = await createSession("admin", "admin@mail.com");

    const res = await agent.post("/api/events").send(validEvent);

    assert.equal(res.status, 201);
    assert.equal(res.body.payload.status, "draft");
  });

  it("rechaza fecha pasada", async () => {
    const { agent } = await createSession("organizer", "org@mail.com");

    const res = await agent
      .post("/api/events")
      .send({ ...validEvent, date: daysFromNow(-1) });

    assert.equal(res.status, 400);
    assert.equal(res.body.status, "error");
    assert.equal(res.body.message, "La fecha del evento no puede ser pasada");
    assert.equal(await Event.countDocuments(), 0);
  });

  it("rechaza capacity 0 o negativa y price negativo", async () => {
    const { agent } = await createSession("organizer", "org@mail.com");

    for (const payload of [
      { ...validEvent, capacity: 0 },
      { ...validEvent, capacity: -3 },
      { ...validEvent, price: -1 },
    ]) {
      const res = await agent.post("/api/events").send(payload);
      assert.equal(res.status, 400, JSON.stringify(payload));
      assert.equal(res.body.status, "error");
    }

    assert.equal(await Event.countDocuments(), 0);
  });

  it("rechaza campos obligatorios vacíos o ausentes", async () => {
    const { agent } = await createSession("organizer", "org@mail.com");

    for (const field of [
      "title",
      "description",
      "category",
      "location",
      "date",
      "capacity",
    ]) {
      const payload = { ...validEvent };
      delete payload[field];
      const res = await agent.post("/api/events").send(payload);
      assert.equal(res.status, 400, field);
    }
  });
});

describe("PUT /api/events/:id (propiedad y roles)", () => {
  it("organizer modifica su propio evento", async () => {
    const { agent } = await createSession("organizer", "owner@mail.com");
    const created = await agent.post("/api/events").send(validEvent);

    const res = await agent
      .put(`/api/events/${created.body.payload.id}`)
      .send({ title: "Título actualizado", capacity: 50 });

    assert.equal(res.status, 200);
    assert.equal(res.body.payload.title, "Título actualizado");
    assert.equal(res.body.payload.capacity, 50);
    assert.equal(res.body.payload.status, "draft");
  });

  it("organizer no puede modificar un evento ajeno (403)", async () => {
    const { agent: owner } = await createSession(
      "organizer",
      "owner@mail.com",
    );
    const { agent: other } = await createSession(
      "organizer",
      "other@mail.com",
    );
    const created = await owner.post("/api/events").send(validEvent);

    const res = await other
      .put(`/api/events/${created.body.payload.id}`)
      .send({ title: "No autorizado" });

    assert.equal(res.status, 403);
    assert.deepEqual(res.body, {
      status: "error",
      message: "No tenés permisos para realizar esta acción",
    });
  });

  it("admin modifica el evento de otro organizador", async () => {
    const { agent: owner } = await createSession(
      "organizer",
      "owner@mail.com",
    );
    const { agent: admin } = await createSession("admin", "admin@mail.com");
    const created = await owner.post("/api/events").send(validEvent);

    const res = await admin
      .put(`/api/events/${created.body.payload.id}`)
      .send({ title: "Editado por admin", price: 0 });

    assert.equal(res.status, 200);
    assert.equal(res.body.payload.title, "Editado por admin");
    assert.equal(res.body.payload.price, 0);
  });

  it("responde 403 para rol user y 401 sin cookie", async () => {
    const { agent: owner } = await createSession(
      "organizer",
      "owner@mail.com",
    );
    const { agent: user } = await createSession("user", "user@mail.com");
    const created = await owner.post("/api/events").send(validEvent);
    const id = created.body.payload.id;

    const asUser = await user.put(`/api/events/${id}`).send({ title: "Nope" });
    assert.equal(asUser.status, 403);

    const anonymous = await request(app)
      .put(`/api/events/${id}`)
      .send({ title: "Nope" });
    assert.equal(anonymous.status, 401);
  });

  it("rechaza fecha pasada, capacidad 0 y precio inválido al modificar", async () => {
    const { agent } = await createSession("organizer", "owner@mail.com");
    const created = await agent.post("/api/events").send(validEvent);
    const id = created.body.payload.id;

    for (const payload of [
      { date: daysFromNow(-1) },
      { capacity: 0 },
      { price: -5 },
      { price: "gratis" },
    ]) {
      const res = await agent.put(`/api/events/${id}`).send(payload);
      assert.equal(res.status, 400, JSON.stringify(payload));
      assert.equal(res.body.status, "error", JSON.stringify(payload));
    }

    const stored = await Event.findById(id);
    assert.equal(stored.capacity, validEvent.capacity);
    assert.equal(stored.price, validEvent.price);
  });

  it("no permite cambiar el estado por PUT", async () => {
    const { agent } = await createSession("organizer", "owner@mail.com");
    const created = await agent.post("/api/events").send(validEvent);

    const res = await agent
      .put(`/api/events/${created.body.payload.id}`)
      .send({ status: "published" });

    assert.equal(res.status, 400);
    const stored = await Event.findById(created.body.payload.id);
    assert.equal(stored.status, "draft");
  });

  it("responde 404 al modificar un evento inexistente", async () => {
    const { agent } = await createSession("organizer", "organizer@mail.com");

    const res = await agent
      .put("/api/events/665f2a000000000000000001")
      .send({ title: "Inexistente" });

    assert.equal(res.status, 404);
    assert.equal(res.body.message, "Evento no encontrado");
  });

  it("responde 400 con un id de evento inválido", async () => {
    const { agent } = await createSession("organizer", "organizer@mail.com");

    const res = await agent
      .put("/api/events/no-es-un-id")
      .send({ title: "Válido" });

    assert.equal(res.status, 400);
    assert.equal(res.body.message, "Datos inválidos");
  });
});

describe("PATCH /api/events/:id/status", () => {
  it("organizer publica y luego finaliza su propio evento", async () => {
    const { agent } = await createSession("organizer", "owner@mail.com");
    const created = await agent.post("/api/events").send(validEvent);
    const id = created.body.payload.id;

    const published = await agent
      .patch(`/api/events/${id}/status`)
      .send({ status: "published" });
    assert.equal(published.status, 200);
    assert.equal(published.body.payload.status, "published");

    const finished = await agent
      .patch(`/api/events/${id}/status`)
      .send({ status: "finished" });
    assert.equal(finished.status, 200);
    assert.equal(finished.body.payload.status, "finished");
  });

  it("organizer no puede cambiar el estado de un evento ajeno (403)", async () => {
    const { agent: owner } = await createSession(
      "organizer",
      "owner@mail.com",
    );
    const { agent: other } = await createSession(
      "organizer",
      "other@mail.com",
    );
    const created = await owner.post("/api/events").send(validEvent);

    const res = await other
      .patch(`/api/events/${created.body.payload.id}/status`)
      .send({ status: "published" });

    assert.equal(res.status, 403);
  });

  it("admin cambia el estado del evento de otro organizador", async () => {
    const { agent: owner } = await createSession(
      "organizer",
      "owner@mail.com",
    );
    const { agent: admin } = await createSession("admin", "admin@mail.com");
    const created = await owner.post("/api/events").send(validEvent);

    const res = await admin
      .patch(`/api/events/${created.body.payload.id}/status`)
      .send({ status: "cancelled" });

    assert.equal(res.status, 200);
    assert.equal(res.body.payload.status, "cancelled");
  });

  it("cancela sin eliminar físicamente el evento", async () => {
    const { agent } = await createSession("organizer", "owner@mail.com");
    const created = await agent.post("/api/events").send(validEvent);

    await agent
      .patch(`/api/events/${created.body.payload.id}/status`)
      .send({ status: "cancelled" });

    assert.equal(await Event.countDocuments(), 1);
  });

  it("no permite publicar un evento finalizado o cancelado", async () => {
    const { agent } = await createSession("organizer", "owner@mail.com");

    const finished = await agent
      .post("/api/events")
      .send({ ...validEvent, status: "finished" });
    const resFinished = await agent
      .patch(`/api/events/${finished.body.payload.id}/status`)
      .send({ status: "published" });
    assert.equal(resFinished.status, 400);

    const cancelled = await agent
      .post("/api/events")
      .send({ ...validEvent, status: "cancelled" });
    const resCancelled = await agent
      .patch(`/api/events/${cancelled.body.payload.id}/status`)
      .send({ status: "published" });
    assert.equal(resCancelled.status, 400);
  });

  it("no permite modificar un evento cancelado (PUT ni estado)", async () => {
    const { agent: owner } = await createSession(
      "organizer",
      "owner@mail.com",
    );
    const { agent: admin } = await createSession("admin", "admin@mail.com");
    const created = await owner.post("/api/events").send(validEvent);
    const id = created.body.payload.id;

    await owner
      .patch(`/api/events/${id}/status`)
      .send({ status: "cancelled" });

    const byOwner = await owner
      .put(`/api/events/${id}`)
      .send({ title: "Cambio" });
    assert.equal(byOwner.status, 400);
    assert.equal(byOwner.body.status, "error");

    const statusByAdmin = await admin
      .patch(`/api/events/${id}/status`)
      .send({ status: "published" });
    assert.equal(statusByAdmin.status, 400);

    const stored = await Event.findById(id);
    assert.equal(stored.status, "cancelled");
    assert.equal(stored.title, validEvent.title);
  });

  it("rechaza un estado inválido y un evento inexistente", async () => {
    const { agent } = await createSession("organizer", "owner@mail.com");
    const created = await agent.post("/api/events").send(validEvent);

    const invalid = await agent
      .patch(`/api/events/${created.body.payload.id}/status`)
      .send({ status: "archivado" });
    assert.equal(invalid.status, 400);

    const notFound = await agent
      .patch("/api/events/665f2a000000000000000001/status")
      .send({ status: "published" });
    assert.equal(notFound.status, 404);
  });
});

describe("DELETE /api/events/:id", () => {
  it("no permite eliminar físicamente eventos (405)", async () => {
    const { agent } = await createSession("organizer", "owner@mail.com");
    const created = await agent.post("/api/events").send(validEvent);

    const res = await agent.delete(`/api/events/${created.body.payload.id}`);

    assert.equal(res.status, 405);
    assert.equal(await Event.countDocuments(), 1);
  });
});
