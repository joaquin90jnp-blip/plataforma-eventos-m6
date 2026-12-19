import { Router } from "express";
import * as inscriptionsController from "../controllers/inscriptions.controller.js";
import { auth } from "../middlewares/auth.middleware.js";

const router = Router();

// Todas las rutas requieren autenticación
router.use(auth);

router.post("/", inscriptionsController.createInscription);
router.get("/", inscriptionsController.getMyInscriptions);
router.delete("/:id", inscriptionsController.cancelInscription);

export default router;