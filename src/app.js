import express from "express";
import cookieParser from "cookie-parser";
import passport from "passport";
import { configurePassport } from "./config/passport.config.js";
import healthRouter from "./routes/health.router.js";
import eventsRouter from "./routes/events.router.js";
import sessionsRouter from "./routes/sessions.router.js";
import usersRouter from "./routes/users.router.js";
import inscriptionsRouter from "./routes/inscriptions.router.js";
import { notFound } from "./middlewares/notFound.js";
import { errorHandler } from "./middlewares/errorHandler.js";

configurePassport();

const app = express();
app.disable("x-powered-by");
app.use(express.json());
app.use(cookieParser());
app.use(passport.initialize());

app.use("/api/health", healthRouter);
app.use("/api/events", eventsRouter);
app.use("/api/sessions", sessionsRouter);
app.use("/api/users", usersRouter);
app.use("/api/inscriptions", inscriptionsRouter);

app.use(notFound);
app.use(errorHandler);

export default app;
