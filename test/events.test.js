import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import Event from "../src/models/Event.js";
import {
  clearDatabase,
  startTestDB,
  stopTestDB,
} from "../test-utils/mongo.js";

const ORGANIZER_ID = new mongoose.Types.ObjectId();

const baseEvent = {
  title: "Conferencia de backend",
  description: "Arquitectura en capas",
  category: "workshop",
  date: new Date("2027-11-15T18:00:00Z"),
  location: "Auditorio",
  capacity: 100,
  price: 0,
  organizer: ORGANIZER_ID,
};

let mongo;

before(async () => {
  mongo = await startTestDB();
  await Event.init();
});

after(async () => {
  await stopTestDB(mongo);
});

beforeEach(async () => {
  await clearDatabase();
});

describe("Modelo Event", () => {
  it("acepta un evento válido y aplica defaults", () => {
    const event = new Event({
      title: "Charla",
      description: "Una charla",
      category: "charla",
      date: new Date("2027-01-01"),
      location: "Salón",
      capacity: 10,
      organizer: ORGANIZER_ID,
    });

    assert.equal(event.validateSync(), undefined);
    assert.equal(event.status, "draft");
    assert.equal(event.price, 0);
  });

  it("exige título, descripción, categoría, fecha, ubicación, capacidad y organizer", () => {
    const { errors } = new Event({}).validateSync();
    for (const field of [
      "title",
      "description",
      "category",
      "date",
      "location",
      "capacity",
      "organizer",
    ]) {
      assert.ok(errors[field], field);
    }
  });

  it("rechaza capacidad menor a 1 o no entera", () => {
    for (const capacity of [0, -5, 2.5, "diez"]) {
      const { errors } = new Event({
        ...baseEvent,
        capacity,
      }).validateSync();
      assert.ok(errors.capacity, String(capacity));
    }
  });

  it("rechaza un precio negativo", () => {
    const { errors } = new Event({
      ...baseEvent,
      price: -1,
    }).validateSync();
    assert.ok(errors.price);
  });

  it("acepta los cuatro estados definidos y rechaza otros", () => {
    for (const status of ["draft", "published", "cancelled", "finished"]) {
      const event = new Event({ ...baseEvent, status });
      assert.equal(event.validateSync(), undefined, status);
    }

    const { errors } = new Event({
      ...baseEvent,
      status: "archivado",
    }).validateSync();
    assert.ok(errors.status);
  });

  it("rechaza títulos demasiado cortos", () => {
    const { errors } = new Event({
      ...baseEvent,
      title: "AB",
    }).validateSync();
    assert.ok(errors.title);
  });

  it("define índices para el listado", () => {
    const indexes = Event.schema.indexes().map(([fields]) => fields);
    assert.ok(indexes.some((fields) => fields.date === 1));
    assert.ok(indexes.some((fields) => fields.status === 1));
  });
});

describe("GET /api/events", () => {
  it("devuelve data paginada con metadatos y ordenada por fecha", async () => {
    await Event.create([
      { ...baseEvent, title: "Segundo", date: new Date("2027-12-01") },
      { ...baseEvent, title: "Primero", date: new Date("2027-11-01") },
    ]);

    const res = await request(app).get("/api/events");

    assert.equal(res.status, 200);
    assert.equal(res.body.status, "success");
    assert.equal(res.body.page, 1);
    assert.equal(res.body.limit, 20);
    assert.equal(res.body.total, 2);
    assert.equal(res.body.totalPages, 1);
    assert.deepEqual(
      res.body.data.map((event) => event.title),
      ["Primero", "Segundo"],
    );

    const [event] = res.body.data;
    assert.deepEqual(Object.keys(event).sort(), [
      "capacity",
      "category",
      "date",
      "description",
      "id",
      "location",
      "organizer",
      "price",
      "status",
      "title",
    ]);
    assert.equal(event.organizer, String(ORGANIZER_ID));
  });

  it("devuelve lista vacía con totales en cero", async () => {
    const res = await request(app).get("/api/events");

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      status: "success",
      data: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
  });

  it("pagina con page y limit", async () => {
    await Event.create([
      { ...baseEvent, title: "Primero", date: new Date("2027-11-01") },
      { ...baseEvent, title: "Segundo", date: new Date("2027-11-02") },
      { ...baseEvent, title: "Tercero", date: new Date("2027-11-03") },
    ]);

    const first = await request(app).get("/api/events?page=1&limit=2");
    assert.equal(first.status, 200);
    assert.equal(first.body.total, 3);
    assert.equal(first.body.totalPages, 2);
    assert.deepEqual(
      first.body.data.map((event) => event.title),
      ["Primero", "Segundo"],
    );

    const second = await request(app).get("/api/events?page=2&limit=2");
    assert.equal(second.status, 200);
    assert.deepEqual(
      second.body.data.map((event) => event.title),
      ["Tercero"],
    );
  });

  it("filtra por status, category, location y rango de fechas", async () => {
    await Event.create([
      {
        ...baseEvent,
        title: "Workshop publicado",
        status: "published",
        category: "workshop",
        location: "Auditorio Central",
        date: new Date("2027-06-10T12:00:00Z"),
      },
      {
        ...baseEvent,
        title: "Workshop borrador",
        status: "draft",
        category: "workshop",
        location: "Auditorio Central",
        date: new Date("2027-06-15T12:00:00Z"),
      },
      {
        ...baseEvent,
        title: "Concierto publicado",
        status: "published",
        category: "concierto",
        location: "Estadio",
        date: new Date("2027-06-20T12:00:00Z"),
      },
      {
        ...baseEvent,
        title: "Workshop de julio",
        status: "published",
        category: "workshop",
        location: "Auditorio Central",
        date: new Date("2027-07-01T12:00:00Z"),
      },
    ]);

    const res = await request(app).get(
      "/api/events?status=published&category=workshop&location=auditorio&dateFrom=2027-06-01&dateTo=2027-06-30",
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.total, 1);
    assert.deepEqual(
      res.body.data.map((event) => event.title),
      ["Workshop publicado"],
    );
  });

  it("responde el caso de filtros combinados con page=2&limit=5", async () => {
    const events = Array.from({ length: 7 }, (_, index) => ({
      ...baseEvent,
      title: `Workshop ${index + 1}`,
      status: "published",
      category: "workshop",
      date: new Date(`2027-08-${String(index + 1).padStart(2, "0")}T12:00:00Z`),
    }));
    await Event.create([
      ...events,
      { ...baseEvent, title: "Otro", status: "draft", category: "otro" },
    ]);

    const res = await request(app).get(
      "/api/events?status=published&category=workshop&page=2&limit=5",
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.page, 2);
    assert.equal(res.body.limit, 5);
    assert.equal(res.body.total, 7);
    assert.equal(res.body.totalPages, 2);
    assert.deepEqual(
      res.body.data.map((event) => event.title),
      ["Workshop 6", "Workshop 7"],
    );
  });

  it("ordena por fecha descendente con sort=-date", async () => {
    await Event.create([
      { ...baseEvent, title: "Primero", date: new Date("2027-11-01") },
      { ...baseEvent, title: "Segundo", date: new Date("2027-12-01") },
    ]);

    const res = await request(app).get("/api/events?sort=-date");

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.data.map((event) => event.title),
      ["Segundo", "Primero"],
    );
  });

  it("ordena por fecha descendente con sort=date&order=desc", async () => {
    await Event.create([
      { ...baseEvent, title: "Primero", date: new Date("2027-11-01") },
      { ...baseEvent, title: "Segundo", date: new Date("2027-12-01") },
    ]);

    const res = await request(app).get("/api/events?sort=date&order=desc");

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.data.map((event) => event.title),
      ["Segundo", "Primero"],
    );
  });

  it("responde 400 con paginación, ordenamiento o filtros inválidos", async () => {
    const cases = [
      "limit=0",
      "limit=101",
      "limit=abc",
      "page=0",
      "page=abc",
      "sort=desconocido",
      "sort=date&order=random",
      "status=archivado",
      "dateFrom=no-es-fecha",
      "dateFrom=2027-12-31&dateTo=2027-01-01",
    ];

    for (const query of cases) {
      const res = await request(app).get(`/api/events?${query}`);
      assert.equal(res.status, 400, query);
      assert.equal(res.body.status, "error", query);
    }
  });
});

describe("GET /api/events/:id", () => {
  it("devuelve el evento público por id", async () => {
    const event = await Event.create(baseEvent);

    const res = await request(app).get(`/api/events/${event._id}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.status, "success");
    assert.equal(res.body.payload.id, String(event._id));
    assert.equal(res.body.payload.title, baseEvent.title);
  });

  it("responde 404 si el evento no existe", async () => {
    const res = await request(app).get(
      "/api/events/665f2a000000000000000001",
    );

    assert.equal(res.status, 404);
    assert.deepEqual(res.body, {
      status: "error",
      message: "Evento no encontrado",
    });
  });
});
