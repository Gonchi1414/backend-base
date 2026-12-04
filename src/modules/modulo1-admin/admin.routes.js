import { Router } from "express";
import {
  verifyToken,
  requireSuperAdmin,
} from "../../middlewares/auth.middleware.js";
import {
  listSuperAdmins,
  createSuperAdmin,
  updateSuperAdmin,
  listCatalogos,
  createDanza,
  updateDanza,
  createCiudad,
  updateCiudad,
  createAsociacion,
  updateAsociacion,
  listPlanes,
  createPlan,
  updatePlan,
  listFraternidades,
  getFraternidad,
  onboardFraternidad,
  updateFraternidad,
  cambiarEstadoFraternidad,
  listPagosPlataforma,
  registrarPagoPlataforma,
  listAuditoriaLogs,
  ejecutarVerificacionVencimientos,
} from "./admin.controller.js";

const router = Router();

router.use(verifyToken, requireSuperAdmin);

// UC1: Gestionar Super Admins
router.get("/super-admins", listSuperAdmins);
router.post("/super-admins", createSuperAdmin);
router.patch("/super-admins/:id", updateSuperAdmin);

// UC2: Gestionar Catálogos Base (Danzas, Ciudades, Asociaciones)
router.get("/catalogos", listCatalogos);
router.post("/catalogos/danzas", createDanza);
router.put("/catalogos/danzas/:id", updateDanza);
router.post("/catalogos/ciudades", createCiudad);
router.put("/catalogos/ciudades/:id", updateCiudad);
router.post("/catalogos/asociaciones", createAsociacion);
router.put("/catalogos/asociaciones/:id", updateAsociacion);

// UC5: Gestionar Planes y Precios
router.get("/planes", listPlanes);
router.post("/planes", createPlan);
router.put("/planes/:id", updatePlan);

// UC3 & UC4: Registrar / Editar Fraternidades y Onboarding del Primer Presidente
router.get("/fraternidades", listFraternidades);
router.get("/fraternidades/:id", getFraternidad);
router.post("/fraternidades", onboardFraternidad);
router.put("/fraternidades/:id", updateFraternidad);

// UC7: Suspender / Reactivar Fraternidad
router.patch("/fraternidades/:id/estado", cambiarEstadoFraternidad);

// UC6: Registrar y Consultar Pagos de Plataforma
router.get("/pagos-plataforma", listPagosPlataforma);
router.post("/pagos-plataforma", registrarPagoPlataforma);

// UC8: Consultar Logs de Auditoría
router.get("/auditoria", listAuditoriaLogs);

// UC9: Verificar Vencimiento de Suscripciones (Cron Job / Ejecución manual)
router.post(
  "/suscripciones/verificar-vencimientos",
  ejecutarVerificacionVencimientos
);

export default router;
