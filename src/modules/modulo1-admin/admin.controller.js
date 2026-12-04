import * as adminService from "./admin.service.js";

function handleAdminError(error, res) {
  if (error?.code === "P2002") {
    return res.status(409).json({
      error: "Registro duplicado (valor único ya existente).",
    });
  }
  if (error?.code === "P2025") {
    return res.status(404).json({ error: "Registro no encontrado." });
  }
  console.error("Error en Módulo 1 (Admin):", error);
  return res.status(500).json({ error: "Error interno del servidor." });
}

// --- UC1: Gestionar Super Admins ---
export async function listSuperAdmins(_req, res) {
  try {
    return res.json(await adminService.getSuperAdmins());
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function createSuperAdmin(req, res) {
  const { ci, email, name, password, telefono } = req.body ?? {};
  if (!email || !name || !password) {
    return res.status(400).json({
      error: "email, name y password son obligatorios.",
    });
  }
  try {
    const admin = await adminService.createSuperAdmin({
      ci,
      email,
      name,
      password,
      telefono,
      superAdminId: req.superAdminId,
      ipOrigen: req.ip,
    });
    return res.status(201).json(admin);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function updateSuperAdmin(req, res) {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ error: "ID de Super Admin inválido." });
  }

  const { name, ci, telefono, activo, esSuperAdmin } = req.body ?? {};
  if (
    targetId === req.superAdminId &&
    (activo === false || esSuperAdmin === false)
  ) {
    return res.status(400).json({
      error: "No puedes desactivarte ni quitarte permisos de Super Admin a ti mismo.",
    });
  }

  try {
    const updated = await adminService.updateSuperAdmin({
      targetId,
      data: { name, ci, telefono, activo, esSuperAdmin },
      superAdminId: req.superAdminId,
      ipOrigen: req.ip,
    });
    return res.json(updated);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

// --- UC2: Gestionar Catálogos Base ---
export async function listCatalogos(_req, res) {
  try {
    const data = await adminService.getCatalogos();
    return res.json(data);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function createDanza(req, res) {
  const { nombre } = req.body ?? {};
  if (!nombre) return res.status(400).json({ error: "nombre es obligatorio." });
  try {
    const danza = await adminService.createDanza(nombre);
    return res.status(201).json(danza);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function updateDanza(req, res) {
  const id = Number(req.params.id);
  const { nombre } = req.body ?? {};
  if (!Number.isInteger(id) || !nombre) {
    return res.status(400).json({ error: "ID y nombre son obligatorios." });
  }
  try {
    return res.json(await adminService.updateDanza(id, nombre));
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function createCiudad(req, res) {
  const { nombre, departamento } = req.body ?? {};
  if (!nombre || !departamento) {
    return res
      .status(400)
      .json({ error: "nombre y departamento son obligatorios." });
  }
  try {
    const ciudad = await adminService.createCiudad({ nombre, departamento });
    return res.status(201).json(ciudad);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function updateCiudad(req, res) {
  const id = Number(req.params.id);
  const { nombre, departamento } = req.body ?? {};
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "ID de ciudad inválido." });
  }
  const data = {};
  if (nombre !== undefined) data.nombre = nombre;
  if (departamento !== undefined) data.departamento = departamento;
  try {
    return res.json(await adminService.updateCiudad(id, data));
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function createAsociacion(req, res) {
  const { nombre, ciudadId } = req.body ?? {};
  if (!nombre || !ciudadId) {
    return res
      .status(400)
      .json({ error: "nombre y ciudadId son obligatorios." });
  }
  try {
    const asociacion = await adminService.createAsociacion({
      nombre,
      ciudadId: Number(ciudadId),
    });
    return res.status(201).json(asociacion);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function updateAsociacion(req, res) {
  const id = Number(req.params.id);
  const { nombre, ciudadId } = req.body ?? {};
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "ID de asociación inválido." });
  }
  const data = {};
  if (nombre !== undefined) data.nombre = nombre;
  if (ciudadId !== undefined) data.ciudadId = Number(ciudadId);
  try {
    return res.json(await adminService.updateAsociacion(id, data));
  } catch (error) {
    return handleAdminError(error, res);
  }
}

// --- UC5: Gestionar Planes y Precios ---
export async function listPlanes(_req, res) {
  try {
    return res.json(await adminService.getPlanes());
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function createPlan(req, res) {
  const {
    nombre,
    limiteFraternos,
    precioMensual,
    precioAnual,
    caracteristicas,
  } = req.body ?? {};
  if (
    !nombre ||
    !limiteFraternos ||
    precioMensual === undefined ||
    precioAnual === undefined
  ) {
    return res.status(400).json({
      error:
        "nombre, limiteFraternos, precioMensual y precioAnual son obligatorios.",
    });
  }
  try {
    const plan = await adminService.createPlan({
      data: {
        nombre,
        limiteFraternos: Number(limiteFraternos),
        precioMensual,
        precioAnual,
        caracteristicas: caracteristicas ?? null,
      },
      superAdminId: req.superAdminId,
      ipOrigen: req.ip,
    });
    return res.status(201).json(plan);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function updatePlan(req, res) {
  const planId = Number(req.params.id);
  if (!Number.isInteger(planId) || planId <= 0) {
    return res.status(400).json({ error: "ID de plan inválido." });
  }

  const {
    nombre,
    limiteFraternos,
    precioMensual,
    precioAnual,
    caracteristicas,
    activo,
  } = req.body ?? {};

  const data = {};
  if (nombre !== undefined) data.nombre = nombre;
  if (limiteFraternos !== undefined) data.limiteFraternos = Number(limiteFraternos);
  if (precioMensual !== undefined) data.precioMensual = precioMensual;
  if (precioAnual !== undefined) data.precioAnual = precioAnual;
  if (caracteristicas !== undefined) data.caracteristicas = caracteristicas;
  if (activo !== undefined) data.activo = Boolean(activo);

  try {
    const updated = await adminService.updatePlan({
      planId,
      data,
      superAdminId: req.superAdminId,
      ipOrigen: req.ip,
    });
    return res.json(updated);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

// --- UC3 & UC4: Fraternidades y Onboarding ---
export async function listFraternidades(_req, res) {
  try {
    return res.json(await adminService.getFraternidades());
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function getFraternidad(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "ID de fraternidad inválido." });
  }
  try {
    const frat = await adminService.getFraternidadById(id);
    if (!frat) {
      return res.status(404).json({ error: "Fraternidad no encontrada." });
    }
    return res.json(frat);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function onboardFraternidad(req, res) {
  const { fraternidad, planId, fechaVencimiento, presidente } = req.body ?? {};
  if (
    !fraternidad?.nombre ||
    !fraternidad?.slug ||
    !fraternidad?.danzaId ||
    !fraternidad?.ciudadId ||
    !planId ||
    !fechaVencimiento ||
    !presidente?.email ||
    !presidente?.name ||
    !presidente?.password
  ) {
    return res.status(400).json({
      error:
        "Faltan datos obligatorios para el onboarding de la fraternidad.",
    });
  }

  try {
    const result = await adminService.onboardFraternidad({
      fraternidad,
      planId: Number(planId),
      fechaVencimiento,
      presidente,
      superAdminId: req.superAdminId,
      ipOrigen: req.ip,
    });
    return res.status(201).json(result);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function updateFraternidad(req, res) {
  const fraternidadId = Number(req.params.id);
  if (!Number.isInteger(fraternidadId) || fraternidadId <= 0) {
    return res.status(400).json({ error: "ID de fraternidad inválido." });
  }

  const { nombre, slug, danzaId, ciudadId, asociacionId, logoUrl } =
    req.body ?? {};
  const data = {};
  if (nombre !== undefined) data.nombre = nombre;
  if (slug !== undefined) data.slug = slug;
  if (danzaId !== undefined) data.danzaId = Number(danzaId);
  if (ciudadId !== undefined) data.ciudadId = Number(ciudadId);
  if (asociacionId !== undefined) {
    data.asociacionId = asociacionId ? Number(asociacionId) : null;
  }
  if (logoUrl !== undefined) data.logoUrl = logoUrl;

  try {
    const updated = await adminService.updateFraternidad({
      fraternidadId,
      data,
      superAdminId: req.superAdminId,
      ipOrigen: req.ip,
    });
    return res.json(updated);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

// --- UC7: Suspender / Reactivar Fraternidad ---
export async function cambiarEstadoFraternidad(req, res) {
  const fraternidadId = Number(req.params.id);
  const { estado } = req.body ?? {};
  const estadosValidos = [
    "Pendiente",
    "Activa",
    "Gracia",
    "Suspendida",
    "Baja",
  ];

  if (!Number.isInteger(fraternidadId) || !estadosValidos.includes(estado)) {
    return res
      .status(400)
      .json({ error: "ID o estado de fraternidad inválido." });
  }

  try {
    const updated = await adminService.cambiarEstadoFraternidad({
      fraternidadId,
      nuevoEstado: estado,
      superAdminId: req.superAdminId,
      ipOrigen: req.ip,
    });
    return res.json(updated);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

// --- UC6: Pagos de Plataforma ---
export async function listPagosPlataforma(_req, res) {
  try {
    return res.json(await adminService.getPagosPlataforma());
  } catch (error) {
    return handleAdminError(error, res);
  }
}

export async function registrarPagoPlataforma(req, res) {
  const {
    suscripcionId,
    monto,
    metodoPago,
    comprobanteUrl,
    nuevaFechaVencimiento,
  } = req.body ?? {};
  if (!suscripcionId || !monto || !metodoPago) {
    return res.status(400).json({
      error: "suscripcionId, monto y metodoPago son obligatorios.",
    });
  }

  try {
    const pago = await adminService.registrarPagoPlataforma({
      suscripcionId: Number(suscripcionId),
      monto,
      metodoPago,
      comprobanteUrl,
      nuevaFechaVencimiento,
      superAdminId: req.superAdminId,
      ipOrigen: req.ip,
    });
    return res.status(201).json(pago);
  } catch (error) {
    return handleAdminError(error, res);
  }
}

// --- UC8: Consultar Logs de Auditoría ---
export async function listAuditoriaLogs(req, res) {
  try {
    const { accion, entidadAfectada, limit } = req.query ?? {};
    return res.json(
      await adminService.getAuditoriaLogs({ accion, entidadAfectada, limit })
    );
  } catch (error) {
    return handleAdminError(error, res);
  }
}

// --- UC9: Verificar Vencimiento de Suscripciones (Cron Job / Trigger) ---
export async function ejecutarVerificacionVencimientos(req, res) {
  const { diasGracia } = req.body ?? {};
  try {
    const resultado = await adminService.verificarVencimientoSuscripciones({
      diasGracia: diasGracia ?? 5,
      superAdminId: req.superAdminId,
      ipOrigen: req.ip,
    });
    return res.json(resultado);
  } catch (error) {
    return handleAdminError(error, res);
  }
}
