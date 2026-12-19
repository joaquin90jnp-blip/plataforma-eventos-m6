# Plataforma de Eventos e Inscripciones

API REST para la gestión de eventos y sus inscripciones. La primera
pre-entrega estableció la base arquitectónica (Express, configuración por
variables de entorno y separación por capas). La segunda sumó el registro
seguro de usuarios (validación, email normalizado, bcrypt, MongoDB) y el
modelado de eventos con persistencia real detrás del DAO. La tercera completó
la autenticación: login con bcrypt, JWT firmado con una clave secreta, cookie
`HttpOnly`, ruta protegida `/current` y logout. La cuarta refactorizó esa
autenticación con **Passport.js**: las estrategias `register`, `login` y
`current` viven centralizadas en `src/config/passport.config.js`, sin cambiar el
contrato externo de la API. La quinta sumó **roles y autorización**: matriz de
permisos, middleware reutilizable y validación de propiedad de los eventos,
diferenciando 401 (sin sesión) de 403 (sin permiso). Esta sexta pre-entrega
completa la **entidad Events y su lógica de negocio**: CRUD sin borrado físico,
estados y transiciones, validaciones en servicios, filtros combinables,
paginación y ordenamiento del listado.

## Temática

Plataforma de eventos e inscripciones: difusión de eventos, gestión de cupos y
registro de participantes. Las próximas entregas incorporan inscripciones,
control de cupos y estrategias externas de Passport.

## Tecnologías

- Node.js 20.19+ (ESM, `import`/`export`)
- Express 4
- MongoDB + Mongoose
- bcryptjs (hash y comparación de contraseñas)
- Passport.js (estrategias de autenticación)
- jsonwebtoken (firma y verificación de JWT)
- cookie-parser (lectura de la cookie de sesión)
- dotenv
- `node:test` + Supertest (los tests usan `mongodb-memory-server`)

## Requisitos

- Node.js 20.19 o superior
- npm
- MongoDB local o una cadena de conexión (por ejemplo, MongoDB Atlas)

## Instalación

```bash
git clone https://github.com/joaquin90jnp-blip/plataforma-eventos-m6.git
cd plataforma-eventos-m6
npm install
```

## Variables de entorno

Copiar el archivo de ejemplo y ajustar los valores:

```bash
cp .env.example .env
```

| Variable     | Obligatoria | Valor por defecto | Descripción                                             |
|--------------|-------------|-------------------|---------------------------------------------------------|
| `PORT`       | No          | `3000`            | Puerto del servidor (entero entre 1 y 65535)             |
| `NODE_ENV`   | No          | `development`     | Entorno de ejecución                                    |
| `MONGO_URL`  | Sí          | vacío             | Cadena de conexión a MongoDB                             |
| `JWT_SECRET` | Sí (salvo test) | vacío         | Clave secreta usada para firmar y verificar los JWT      |
| `JWT_EXPIRES_IN` | No      | `1h`              | Expiración del JWT (formato de `jsonwebtoken`: `1h`, `2d`, `3600`) |

`JWT_SECRET` debe ser una cadena larga y aleatoria; nunca se escribe en el
código. El servidor no firma tokens si falta. En `NODE_ENV=test` se usa una
clave efímera para poder correr la suite sin `.env`.

El archivo `.env` está excluido de Git. Nunca subir credenciales al repositorio.

## Ejecución

```bash
npm start        # producción
npm run dev      # desarrollo con recarga automática
PORT=4000 npm start
```

El servidor valida `MONGO_URL` y se conecta a MongoDB antes de escuchar. Si la
variable falta o la conexión falla, el proceso termina con un mensaje claro.

## Tests

```bash
npm test
```

Cubre salud y eventos, validación del puerto y de la conexión, JSON inválido,
registro, login, JWT, cookie, ruta protegida y logout. Incluye 120 tests:
registro y normalización de email, duplicados y rol forzado, contraseña
hasheada, login correcto e incorrecto, mensaje genérico de credenciales,
cookie `HttpOnly`/`SameSite=Lax`/`Max-Age`, `/current` con y sin cookie, token
manipulado y expirado, logout, estrategias de Passport, autorización 401/403,
creación de eventos por rol, `organizer` tomado del JWT, propiedad de eventos
(`organizer` propio vs `admin`), CRUD de eventos (`POST`, `GET`, `GET /:id`,
`PUT`, `PATCH /:id/status`), rechazo de fecha pasada, capacidad `<= 0`, precio
negativo y campos obligatorios, eventos cancelados inmutables, transiciones de
estado, listado con filtros (`status`, `category`, `location`, `dateFrom`,
`dateTo`), paginación (`page`, `limit`), ordenamiento (`sort`, `order`), 404 de
evento inexistente, 405 en `DELETE`, validaciones de ambos modelos y el módulo
de inscripciones. Los tests levantan un MongoDB efímero con
`mongodb-memory-server`; no requieren una base local.

El workflow `.github/workflows/tests.yml` corre la suite en cada push y pull
request.

## Estructura de carpetas

```
proyecto-eventos/
├── src/
│   ├── app.js                      # Express, cookie-parser y passport.initialize()
│   ├── server.js                   # conecta MongoDB, levanta el servidor y maneja cierre
│   ├── config/
│   │   ├── env.js                  # carga dotenv y valida variables
│   │   ├── db.js                   # conexión/desconexión con Mongoose
│   │   └── passport.config.js      # estrategias register, login y current
│   ├── routes/
│   │   ├── health.router.js
│   │   ├── events.router.js        # GET público; POST/PUT/PATCH protegidos por rol
│   │   ├── inscriptions.router.js  # rutas de inscripciones (autenticadas)
│   │   ├── sessions.router.js      # delega en Passport y logout directo
│   │   └── users.router.js         # GET /api/users solo admin
│   ├── controllers/
│   │   ├── health.controller.js
│   │   ├── events.controller.js    # traduce request/response, sin reglas de negocio
│   │   ├── inscriptions.controller.js
│   │   ├── sessions.controller.js  # genera el JWT y setea/borra la cookie
│   │   └── users.controller.js     # listado administrativo
│   ├── services/
│   │   ├── events.service.js       # validaciones, permisos, filtros, estados y paginación
│   │   ├── inscriptions.service.js
│   │   ├── sessions.service.js     # helper de error duplicado de MongoDB
│   │   └── users.service.js        # usuarios públicos para admin
│   ├── repositories/
│   │   ├── events.repository.js
│   │   ├── inscriptions.repository.js
│   │   └── users.repository.js
│   ├── dao/
│   │   ├── events.dao.js           # consultas Mongoose: filtros, sort, skip/limit y total
│   │   ├── inscriptions.dao.js
│   │   └── users.dao.js            # consultas Mongoose (incluye password para login)
│   ├── models/
│   │   ├── User.js                 # esquema, roles y serialización pública
│   │   └── Event.js                # esquema, estados y serialización pública
│   ├── middlewares/
│   │   ├── notFound.js
│   │   ├── methodNotAllowed.js
│   │   ├── auth.middleware.js      # estrategia current: 401 sin sesión
│   │   ├── authorize.middleware.js # roles permitidos: 403 sin permiso
│   │   └── errorHandler.js
│   └── utils/
│       ├── asyncHandler.js
│       ├── hash.js                 # bcrypt: hash y comparación
│       ├── jwt.js                  # firmar/verificar JWT
│       ├── httpError.js            # errores con status y mensaje público
│       └── validation.js           # email, normalización y mínimos
├── test/
│   ├── app.test.js
│   ├── authorization.test.js
│   ├── db.test.js
│   ├── env.test.js
│   ├── errorHandler.test.js
│   ├── events.test.js
│   ├── hash.test.js
│   ├── health.test.js
│   ├── inscriptions.test.js
│   ├── jwt.test.js
│   ├── passport.test.js
│   ├── register.test.js
│   ├── session-auth.test.js
│   └── validation.test.js
├── test-utils/
│   └── mongo.js                    # MongoDB efímero para tests
├── .github/workflows/tests.yml     # CI de la suite
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

Flujo de una petición: `routes` → `Passport` (estrategia) y `authorize` →
`controllers` → `services` → `repositories` → `dao` → `models`. La ruta solo
enruta y delega la autenticación; la estrategia valida y deja el usuario en
`req.user`; el controller traduce HTTP sin reglas de negocio; el service
concentra validaciones, permisos, filtros y transiciones; repository y dao
acceden a los datos.

## Autenticación con Passport

Passport se inicializa una sola vez en `app.js` con `passport.initialize()`.
Las estrategias están centralizadas en `src/config/passport.config.js`; ninguna
vive en `app.js` ni en las rutas.

| Estrategia | Ruta | Qué hace | Quién responde |
|------------|------|----------|----------------|
| `register` | `POST /api/sessions/register` | Valida campos, normaliza email, aplica bcrypt, controla duplicados y fuerza rol `user` | Controller: `201` con usuario público |
| `login` | `POST /api/sessions/login` | Busca al usuario, compara contraseña con bcrypt y devuelve el usuario público | Controller: firma el JWT y setea la cookie |
| `current` | `GET /api/sessions/current` | Lee la cookie `currentUser`, verifica el JWT y deja `{ id, email, role }` en `req.user` | Controller: `200` con el payload |

Puntos clave de la organización:

- La estrategia **no** genera el JWT. Tras `passport.authenticate('login', ...)`,
  el controller de login llama a `signToken` y setea la cookie `currentUser`.
- Los errores de validación y de credenciales viajan como `error` de Passport
  con `httpError`; el `errorHandler` existente conserva el JSON y los códigos
  400/401/409 de la API.
- `logout` no pasa por Passport: solo elimina la cookie.
- `src/middlewares/auth.middleware.js` es un alias de la estrategia `current`
  para proteger otras rutas sin duplicar validación.
- El archivo queda preparado para providers externos: para sumar Google, GitHub,
  etc. se agrega otra estrategia y su `passport.use(...)` en
  `passport.config.js`, sin tocar `app.js` ni las rutas existentes.

## Roles y autorización

Roles disponibles en `User.role`: `user` (por defecto), `organizer` y `admin`.
El registro público siempre crea `user`; el rol del body se ignora, por lo que
nadie puede autoasignarse `organizer` o `admin` desde `POST /api/sessions/register`.

### Matriz de permisos

| Acción | `user` | `organizer` | `admin` |
|--------|:------:|:-----------:|:-------:|
| Consultar eventos (`GET /api/events`, `GET /api/events/:id`) | ✅ | ✅ | ✅ |
| Crear eventos (`POST /api/events`) | ❌ | ✅ | ✅ |
| Modificar eventos propios (`PUT /api/events/:id`) | ❌ | ✅ (solo propios) | ✅ (cualquiera) |
| Cambiar estado de eventos propios (`PATCH /api/events/:id/status`) | ❌ | ✅ (solo propios) | ✅ (cualquiera) |
| Eliminar eventos (`DELETE /api/events/:id`) | ❌ | ❌ | ❌ (405) |
| Ver todos los usuarios (`GET /api/users`) | ❌ | ❌ | ✅ |

### Middlewares

- `auth.middleware.js`: ejecuta la estrategia `current` de Passport, valida el
  JWT de la cookie `currentUser` y deja `{ id, email, role }` en `req.user`.
  Responde **401** si no hay cookie o el token es inválido o expiró.
- `authorize.middleware.js`: recibe los roles permitidos
  (`authorize("organizer", "admin")`) y compara con `req.user.role`. Responde
  **403** si el usuario está autenticado pero su rol no está permitido.

La diferencia es deliberada:

| Situación | Código | Mensaje |
|-----------|--------|---------|
| No hay sesión válida | **401** | `No autenticado` |
| Hay sesión pero el rol no alcanza | **403** | `No tenés permisos para realizar esta acción` |

### Propiedad de recursos

Crear un evento toma el `organizer` del JWT, nunca del body. Para modificar
(`PUT`) o cambiar el estado (`PATCH /:id/status`):

- `organizer`: solo puede operar sobre eventos donde `organizer === req.user.id`.
- `admin`: puede operar sobre cualquier evento.
- Si un `organizer` intenta modificar o cambiar el estado de un evento ajeno,
  recibe **403**.
- Los eventos no se eliminan físicamente: `DELETE /api/events/:id` responde
  **405**. Cancelar es cambiar el estado a `cancelled`.

## Modelo User

| Campo        | Tipo    | Detalle                                              |
|--------------|---------|------------------------------------------------------|
| `first_name` | String  | Obligatorio, se guarda con `trim`                    |
| `last_name`  | String  | Obligatorio, se guarda con `trim`                    |
| `email`      | String  | Obligatorio, único, normalizado (`trim` + minúsculas) |
| `password`   | String  | Obligatorio, solo se guarda el hash bcrypt           |
| `role`       | String  | `user` \| `organizer` \| `admin`; por defecto `user`  |

El campo `password` tiene `select: false` y el modelo elimina la contraseña en
`toJSON`. La respuesta HTTP se construye con `toPublicUser`, que solo expone
`id`, `first_name`, `last_name`, `email` y `role`.

## Modelo Event

| Campo         | Tipo     | Detalle                                                        |
|---------------|----------|----------------------------------------------------------------|
| `title`       | String   | Obligatorio, `trim`, entre 3 y 120 caracteres                  |
| `description` | String   | Obligatorio, `trim`, máximo 2000 caracteres                    |
| `category`    | String   | Obligatorio, `trim`, máximo 80 caracteres                      |
| `date`        | Date     | Obligatorio; no puede ser pasada al crear ni al actualizar     |
| `location`    | String   | Obligatorio, `trim`, máximo 200 caracteres                     |
| `capacity`    | Number   | Obligatorio, entero mayor a 0 (`capacity > 0`)                 |
| `price`       | Number   | `>= 0`; por defecto `0`                                        |
| `status`      | String   | `draft` \| `published` \| `cancelled` \| `finished`; default `draft` |
| `organizer`   | ObjectId | Obligatorio, referencia (`ref: "User"`) a quien creó el evento |

`toPublicEvent` expone `id`, `title`, `description`, `category`, `date`
(ISO 8601), `location`, `capacity`, `price`, `status` y `organizer` (id). El
`organizer` nunca se guarda embebido: es un `ObjectId` que referencia a `User`.

### Decisiones de modelado

- **Inscripciones como colección aparte**: no se guardan embebidas en `Event`.
  Un evento puede tener muchas inscripciones y la lista crecería sin límite
  (límite de 16 MB por documento). Se usa una colección `inscriptions` con
  referencia a `Event` y `User`, e índice único `(event, user)` para evitar
  duplicados.
- **Cupos**: `capacity` es el total del evento. La cantidad de inscriptos se
  calcula contando inscripciones, no duplicando un contador que pueda quedar
  desincronizado.
- **Organizador por referencia**: `organizer` apunta a `User` en lugar de
  copiar nombre/email; evita datos duplicados y permite validar propiedad.
- **Estados**: `draft` (borrador), `published` (publicado), `cancelled`
  (cancelado) y `finished` (finalizado). `cancelled` y `finished` son
  terminales: no se modifican.

## Eventos: reglas de negocio

Todas las reglas viven en `src/services/events.service.js`; las rutas solo
protegen por rol y los controllers solo traducen HTTP.

- **Crear**: `organizer` se asigna desde `req.user.id`; si viene en el body se
  ignora. `title`, `description`, `category`, `location` son obligatorios.
  La `date` no puede ser pasada. `capacity` debe ser entero `> 0` y `price`
  `>= 0`.
- **Modificar (`PUT /:id`)**: solo el dueño o un `admin`. No se puede cambiar
  el `status` por esta vía (usar `PATCH /:id/status`); si el body repite el
  estado actual se ignora. El `organizer` nunca se cambia. Si se envía una
  fecha pasada, `capacity <= 0` o `price < 0`, responde `400`.
- **Cambiar estado (`PATCH /:id/status`)**: solo el dueño o un `admin`.
  Transiciones permitidas:
  - `draft` → `published` | `cancelled`
  - `published` → `draft` | `finished` | `cancelled`
  - `finished` y `cancelled` → sin transiciones
- **Publicar**: exige que la fecha del evento sea futura. No se puede publicar
  un evento `finished` ni `cancelled`.
- **Cancelar**: es cambiar el estado a `cancelled`. No se elimina el documento.
  Un evento cancelado no puede modificarse por `PUT` ni cambiar de estado
  (tampoco por un `admin`); no se implementa una excepción con justificación.
- **Eliminación física**: prohibida. `DELETE /api/events/:id` responde `405`.
- **Listado**: público, con filtros, paginación y ordenamiento; nunca devuelve
  todos los eventos sin paginar.

### Filtros, paginación y ordenamiento de `GET /api/events`

| Parámetro  | Ejemplo              | Comportamiento                                         |
|------------|----------------------|--------------------------------------------------------|
| `status`   | `published`          | Estado exacto; valor fuera del enum → `400`            |
| `category` | `workshop`           | Coincidencia exacta sin distinguir mayúsculas          |
| `location` | `auditorio`          | Coincidencia parcial sin distinguir mayúsculas         |
| `dateFrom` | `2027-06-01`         | Fecha mínima inclusiva (ISO o `YYYY-MM-DD`)            |
| `dateTo`   | `2027-06-30`         | Fecha máxima inclusiva (un día `YYYY-MM-DD` incluye todo el día) |
| `page`     | `2`                  | Página desde 1; por defecto `1`                        |
| `limit`    | `5`                  | Tamaño 1-100; por defecto `20`                         |
| `sort`     | `date` / `-date` / `price,-date` | Campos: `date`, `price`, `title`, `createdAt`; prefijo `-` descendente; por defecto `date` ascendente |
| `order`    | `desc`               | Opcional: invierte el orden (`asc`/`desc`)             |

Respuesta `200`:

```json
{
  "status": "success",
  "data": [
    {
      "id": "6690...",
      "title": "Congreso Tech",
      "description": "Backend y arquitectura",
      "category": "workshop",
      "date": "2027-11-15T18:00:00.000Z",
      "location": "Auditorio",
      "capacity": 100,
      "price": 1500,
      "status": "published",
      "organizer": "665f2a..."
    }
  ],
  "page": 2,
  "limit": 5,
  "total": 7,
  "totalPages": 2
}
```

Parámetros inválidos de paginación, ordenamiento, estado o rango de fechas
responden `400`. `GET /api/events/:id` responde `404` si el evento no existe.

## Conexión a MongoDB

La conexión se abre una sola vez al arrancar el servidor y queda encapsulada
detrás del DAO; ni las rutas ni los controllers conocen Mongoose.

```
server.js
   │  connectDB(env.MONGO_URL)
   ▼
Mongoose ──────────────► MongoDB
   ▲
   │  find / create / findOne
dao/users.dao.js · dao/events.dao.js
   ▲
repositories/*.repository.js
   ▲
services/*.service.js
   ▲
controllers/*.controller.js
   ▲
routes/*.router.js
```

- `config/db.js` valida que `MONGO_URL` exista, conecta con
  `serverSelectionTimeoutMS: 5000` (falla rápido si Mongo no responde) y expone
  `connectDB` / `disconnectDB`.
- `server.js` desconecta Mongoose durante el cierre ordenado (`SIGINT` /
  `SIGTERM`), con un límite de 10 segundos.
- `app.js` no abre conexiones: se puede importar en tests sin base real.
- Los tests usan `mongodb-memory-server` en `test-utils/mongo.js`.
- Cambiar de motor implica reescribir solo el DAO y el modelo.

## Rutas disponibles

| Método | Ruta                       | Descripción                        | Acceso / Respuesta                               |
|--------|----------------------------|------------------------------------|--------------------------------------------------|
| GET    | `/api/health`              | Estado del servidor                | Público: `200 {"status":"ok","message":"Servidor activo"}` |
| GET    | `/api/health/ready`        | Readiness: conexión a MongoDB      | Público: `200` conectada / `503` sin base        |
| GET    | `/api/events`              | Listado con filtros y paginación   | Público: `200 {"status":"success","data":[...],"page":1,"limit":20,"total":0,"totalPages":0}` |
| GET    | `/api/events/:id`          | Detalle de un evento               | Público: `200` con `payload` / `404` si no existe |
| POST   | `/api/events`              | Crear evento                       | `organizer`/`admin`: `201`; `user`: `403`; sin sesión: `401` |
| PUT    | `/api/events/:id`          | Modificar datos del evento         | Dueño o `admin`: `200`; ajeno: `403`; cancelado: `400` |
| PATCH  | `/api/events/:id/status`   | Publicar, cancelar o finalizar     | Dueño o `admin`: `200`; ajeno: `403`; cancelado/finalizado: `400` |
| DELETE | `/api/events/:id`          | No permitido (sin borrado físico)  | `405` con `Allow: GET, HEAD, PUT`                |
| GET    | `/api/users`               | Listar usuarios                    | Solo `admin`: `200`; autenticado sin rol: `403`; sin sesión: `401` |
| GET    | `/api/sessions`            | Estructura inicial, sin auth       | Público: `200 {"status":"success","payload":[]}` |
| POST   | `/api/sessions/register`   | Registro público de usuario        | Público: `201` con el usuario público            |
| POST   | `/api/sessions/login`      | Login y cookie `currentUser`       | Público: `200` + cookie `HttpOnly`               |
| GET    | `/api/sessions/current`    | Usuario autenticado (protegida)    | Autenticado: `200` con `{ id, email, role }` / `401` |
| POST   | `/api/sessions/logout`     | Cierra sesión y borra la cookie    | Público: `200 {"status":"success","message":"Sesión cerrada"}` |

### Ejemplos de autorización

`POST /api/events` con rol `user` (autenticado, sin permiso) → **403**:

```json
{ "status": "error", "message": "No tenés permisos para realizar esta acción" }
```

`POST /api/events` con rol `organizer` o `admin` → **201**:

```json
{
  "status": "success",
  "payload": {
    "id": "6690...",
    "title": "Congreso Tech 2026",
    "description": "Backend y arquitectura",
    "category": "workshop",
    "date": "2027-11-15T18:00:00.000Z",
    "location": "Auditorio",
    "capacity": 100,
    "price": 1500,
    "status": "draft",
    "organizer": "665f2a..."
  }
}
```

Ruta privada sin cookie → **401**:

```json
{ "status": "error", "message": "No autenticado" }
```

`GET /api/users` con rol `organizer` → **403**; con `admin` → **200** con la
lista de usuarios públicos (sin `password`).

## POST /api/sessions/login

Valida `email` y `password`, busca al usuario y compara la contraseña con el
hash almacenado mediante bcrypt. Si las credenciales son correctas, firma un
JWT con `{ id, email, role }` y lo guarda en la cookie `currentUser`.

La cookie se envía con `httpOnly: true`, `sameSite: "lax"`, `maxAge: 3600000`
(1 hora) y `secure: true` solo cuando `NODE_ENV=production`.

### Request

```json
{
  "email": "ana@mail.com",
  "password": "Secreta123"
}
```

### Response 200

Incluye el header `Set-Cookie: currentUser=<jwt>; Max-Age=3600; Path=/; HttpOnly; SameSite=Lax`.

```json
{
  "status": "success",
  "message": "Login correcto"
}
```

### Errores

| Situación                                   | Status | Body                                                        |
|---------------------------------------------|--------|-------------------------------------------------------------|
| Falta email o contraseña                    | 400    | `{"status":"error","message":"Email y contraseña son obligatorios"}` |
| Email inexistente o contraseña incorrecta   | 401    | `{"status":"error","message":"Credenciales inválidas"}`     |
| Método no permitido                         | 405    | `{"status":"error","message":"Método GET no permitido en /api/sessions/login"}` |

El mensaje `Credenciales inválidas` es siempre el mismo: no revela si falló el
email o la contraseña.

## GET /api/sessions/current

Ruta protegida por la estrategia `current` de Passport (expuesta como
`middlewares/auth.middleware.js`). La estrategia lee la cookie `currentUser`,
verifica el JWT y guarda su payload público en `req.user`.

### Request

```bash
curl http://localhost:3000/api/sessions/current -b "currentUser=<jwt>"
```

### Response 200

```json
{
  "status": "success",
  "payload": {
    "id": "665f2a...",
    "email": "ana@mail.com",
    "role": "user"
  }
}
```

### Response 401

Se devuelve tanto si no hay cookie como si el token es inválido, fue
manipulado o expiró.

```json
{
  "status": "error",
  "message": "No autenticado"
}
```

## POST /api/sessions/logout

Elimina la cookie `currentUser` y confirma la operación. No requiere body.

### Response 200

Incluye `Set-Cookie: currentUser=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; HttpOnly; SameSite=Lax`.

```json
{
  "status": "success",
  "message": "Sesión cerrada"
}
```

## POST /api/sessions/register

### Campos esperados

| Campo        | Tipo   | Obligatorio | Validación                                  |
|--------------|--------|-------------|---------------------------------------------|
| `first_name` | string | Sí          | No puede estar vacío                        |
| `last_name`  | string | Sí          | No puede estar vacío                        |
| `email`      | string | Sí          | Formato de email; se normaliza antes de guardar |
| `password`   | string | Sí          | Entre 8 y 72 bytes                          |

`role` se ignora aunque venga en el body: el registro público siempre crea
usuarios con rol `user`.

### Request

```json
{
  "first_name": "Ana",
  "last_name": "Pérez",
  "email": "Ana@Mail.com ",
  "password": "Secreta123"
}
```

### Response 201

```json
{
  "status": "success",
  "payload": {
    "id": "665f2a...",
    "first_name": "Ana",
    "last_name": "Pérez",
    "email": "ana@mail.com",
    "role": "user"
  }
}
```

La respuesta nunca incluye `password`, ni en texto plano ni hasheada.

### Errores

| Situación                          | Status | Body                                                    |
|------------------------------------|--------|---------------------------------------------------------|
| Campos faltantes o vacíos          | 400    | `{"status":"error","message":"Faltan campos obligatorios"}` |
| Email con formato inválido         | 400    | `{"status":"error","message":"Email inválido"}`          |
| Contraseña de menos de 8 caracteres| 400    | `{"status":"error","message":"La contraseña debe tener al menos 8 caracteres"}` |
| Contraseña de más de 72 bytes      | 400    | `{"status":"error","message":"La contraseña no puede superar los 72 bytes"}` |
| Paginación inválida                | 400    | `{"status":"error","message":"Parámetros de paginación inválidos"}` |
| Email ya registrado                | 409    | `{"status":"error","message":"El email ya está registrado"}` |
| Método no permitido                | 405    | `{"status":"error","message":"Método GET no permitido en /api/sessions/register"}` |
| JSON inválido                      | 400    | `{"status":"error","message":"JSON inválido"}`           |

### Probar con curl

Con el servidor y MongoDB activos:

```bash
# Listar eventos persistidos (vacío si la base no tiene eventos)
curl http://localhost:3000/api/events

# Filtrar, paginar y ordenar
curl "http://localhost:3000/api/events?status=published&category=workshop&page=2&limit=5"
curl "http://localhost:3000/api/events?location=auditorio&dateFrom=2027-06-01&dateTo=2027-06-30&sort=date"
curl "http://localhost:3000/api/events?sort=-price"

# Readiness: confirma que MongoDB está conectada
curl http://localhost:3000/api/health/ready

# Registro exitoso
curl -i -X POST http://localhost:3000/api/sessions/register \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Ana","last_name":"Pérez","email":"Ana@Mail.com ","password":"Secreta123"}'

# Email duplicado (responde 409)
curl -i -X POST http://localhost:3000/api/sessions/register \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Ana","last_name":"Pérez","email":"ANA@mail.com","password":"Secreta123"}'

# Campos faltantes (responde 400)
curl -i -X POST http://localhost:3000/api/sessions/register \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Ana"}'

# Login: -c guarda la cookie currentUser en cookies.txt
curl -i -c cookies.txt -X POST http://localhost:3000/api/sessions/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ana@mail.com","password":"Secreta123"}'

# Usuario autenticado: -b envía la cookie guardada (responde 200)
curl -i -b cookies.txt http://localhost:3000/api/sessions/current

# /current sin cookie (responde 401)
curl -i http://localhost:3000/api/sessions/current

# Logout: borra la cookie
curl -i -b cookies.txt -c cookies.txt -X POST http://localhost:3000/api/sessions/logout

# Login con contraseña incorrecta (responde 401 genérico)
curl -i -X POST http://localhost:3000/api/sessions/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ana@mail.com","password":"Incorrecta123"}'

# Crear evento con rol user (responde 403)
curl -i -b cookies.txt -X POST http://localhost:3000/api/events \
  -H "Content-Type: application/json" \
  -d '{"title":"Congreso Tech 2026","description":"Backend y arquitectura","category":"workshop","date":"2027-11-15T18:00:00Z","location":"Auditorio","capacity":100,"price":1500}'

# Sin cookie, cualquier ruta privada responde 401
curl -i -X POST http://localhost:3000/api/events \
  -H "Content-Type: application/json" \
  -d '{"title":"Congreso Tech 2026","description":"Backend y arquitectura","category":"workshop","date":"2027-11-15T18:00:00Z","location":"Auditorio","capacity":100,"price":1500}'

# Con cookie de organizer/admin: crear, publicar y cancelar
curl -i -b cookies.txt -X POST http://localhost:3000/api/events \
  -H "Content-Type: application/json" \
  -d '{"title":"Congreso Tech 2026","description":"Backend y arquitectura","category":"workshop","date":"2027-11-15T18:00:00Z","location":"Auditorio","capacity":100,"price":1500}'
curl -i -b cookies.txt -X PUT http://localhost:3000/api/events/ID_DEL_EVENTO \
  -H "Content-Type: application/json" \
  -d '{"capacity":150}'
curl -i -b cookies.txt -X PATCH http://localhost:3000/api/events/ID_DEL_EVENTO/status \
  -H "Content-Type: application/json" \
  -d '{"status":"published"}'
curl -i -b cookies.txt -X PATCH http://localhost:3000/api/events/ID_DEL_EVENTO/status \
  -H "Content-Type: application/json" \
  -d '{"status":"cancelled"}'

# Listar usuarios como admin (responde 200); como organizer/user, 403
curl -i -b cookies.txt http://localhost:3000/api/users
```

Para probar `organizer` y `admin`, promové una cuenta desde `mongosh` (en
producción esto lo haría un admin desde una ruta específica):

```js
use eventos
db.users.updateOne({ email: "ana@mail.com" }, { $set: { role: "organizer" } })
```

Después hay que volver a iniciar sesión para que el JWT incluya el nuevo rol.
`admin` se asigna igual con `role: "admin"`.

### Verificar que la contraseña está hasheada en MongoDB

Con `mongosh`:

```js
use eventos
db.users.findOne(
  { email: "ana@mail.com" },
  { first_name: 1, last_name: 1, email: 1, role: 1, password: 1 }
)
```

El documento muestra un valor como
`password: "$2b$10$..."`, nunca `"Secreta123"`.

## Seguridad aplicada

- La contraseña se hashea con bcrypt (10 rondas) en `utils/hash.js` antes de
  llegar al dao; la base solo guarda el hash.
- El hash se genera dentro de la estrategia `register`, no en la ruta ni en el
  modelo.
- La validación de registro y login está centralizada en las estrategias de
  Passport (`config/passport.config.js`); las rutas solo delegan.
- `password` tiene `select: false` y se elimina en `toJSON` y `toObject`; la
  respuesta usa un presenter explícito.
- Se rechazan contraseñas de más de 72 bytes para evitar el truncamiento
  silencioso de bcrypt.
- El rol del registro público es fijo (`user`); no se acepta desde el body.
- La autorización se resuelve en `authorize.middleware.js` con roles permitidos;
  las rutas no comparan roles hardcodeados.
- La creación de eventos toma `organizer` del JWT; la modificación y el cambio
  de estado validan propiedad: `organizer` solo lo propio, `admin` cualquiera.
  Los eventos no se eliminan físicamente y los cancelados son inmutables.
- Las validaciones de negocio de eventos (fechas, capacidad, precio, estados,
  transiciones, filtros y paginación) viven en `events.service.js`, no en rutas
  ni controllers; el acceso a datos queda en repository/DAO.
- Se distingue **401** (sin sesión válida) de **403** (sesión válida sin
  permiso) y ninguno se responde como 500.
- El email se normaliza y el índice único evita duplicados incluso ante dos
  peticiones simultáneas (se traduce el error `E11000` a 409).
- La comparación de contraseñas usa `verifyPassword` (bcrypt) y nunca compara
  texto plano.
- El login responde siempre `Credenciales inválidas` ante cualquier fallo, para
  no filtrar si existe una cuenta con ese email.
- El JWT se firma en `utils/jwt.js` con `JWT_SECRET` desde el entorno y caduca
  según `JWT_EXPIRES_IN`. El payload solo contiene `id`, `email` y `role`.
- La cookie es `HttpOnly` (no accesible desde JavaScript), `SameSite=Lax`
  (mitiga CSRF en navegaciones cruzadas) y `Secure` en producción.
- La estrategia `current` no consulta la base: valida la firma y la
  expiración del token antes de exponer `req.user`.
- Logout invalida la sesión del navegador borrando la cookie `currentUser`.
- `.env`, `node_modules` y logs están excluidos por `.gitignore`.

## Próximas entregas

Inscripciones y control de cupos (módulo en desarrollo), notificaciones,
administración de roles desde la API y estrategias externas de Passport
(Google, GitHub).
