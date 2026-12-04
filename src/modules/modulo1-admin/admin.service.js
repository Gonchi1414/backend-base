import prisma from "../../lib/prisma.js";
import { hashPassword } from "../auth/auth.service.js";

const ROLES_BASE_TENANT = [
  { nombre: "Presidente", permisos: { all: true } },
  { nombre: "Tesorero", permisos: { finanzas: true } },
  { nombre: "Guia", permisos: { asistencia: true } },
  { nombre: "Fraterno", permisos: { perfil: true } },
];

const publicAdminSelect = {
  id: true,
  ci: true,
  email: true,
  name: true,
  telefono: true,
  esSuperAdmin: true,
  activo: true,
  createdAt: true,
};

// Simulador asíncrono del Servicio de Notificaciones (Paso 16-17 del Diagrama de Secuencia)
function encolarNotificacionOnboarding({ fraternidad, presidente }) {
  const linkActivacion = `https://app.fraternidades.bo/activar?tenant=${fraternidad.slug}&email=${encodeURIComponent(presidente.email)}`;
  const payloadNotificacion = {
    canal: presidente.telefono ? "WhatsApp + Email" : "Email",
    destinatarioEmail: presidente.email,
    destinatarioTelefono: presidente.telefono ?? null,
    mensaje: `Bienvenido ${presidente.name}, fuiste asignado como Presidente de "${fraternidad.nombre}".`,
    linkActivacion,
    estadoEnvio: "ENCOLADO",
    timestamp: new Date().toISOString(),
  };

  setImmediate(() => {
    console.log(
      `[Notificaciones Onboarding] Invitación enviada a ${presidente.email} (${payloadNotificacion.canal}) -> ${linkActivacion}`
    );
  });

  return payloadNotificacion;
}

// ============================================================================
// UC1: Gestionar Super Admins
// ============================================================================
export async function getSuperAdmins() {
  return prisma.user.findMany({
    where: { esSuperAdmin: true },
    select: publicAdminSelect,
    orderBy: { id: "asc" },
  });
}

export async function createSuperAdmin({
  ci,
  email,
  name,
  password,
  telefono,
  superAdminId,
  ipOrigen,
}) {
  const hashedPassword = await hashPassword(password);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { email } });
    let nuevoAdmin;

    if (existing) {
      nuevoAdmin = await tx.user.update({
        where: { email },
        data: {
          esSuperAdmin: true,
          activo: true,
          name: name ?? existing.name,
          ci: ci ?? existing.ci,
          telefono: telefono ?? existing.telefono,
        },
        select: publicAdminSelect,
      });
    } else {
      nuevoAdmin = await tx.user.create({
        data: {
          ci: ci ?? null,
          email,
          name,
          password: hashedPassword,
          telefono: telefono ?? null,
          esSuperAdmin: true,
          activo: true,
        },
        select: publicAdminSelect,
      });
    }

    await tx.auditoriaLog.create({
      data: {
        usuarioId: superAdminId,
        accion: "ALTA_SUPER_ADMIN",
        entidadAfectada: "User",
        entidadId: nuevoAdmin.id,
        detalleCambio: { email: nuevoAdmin.email, name: nuevoAdmin.name },
        ipOrigen,
      },
    });

    return nuevoAdmin;
  });
}

export async function updateSuperAdmin({
  targetId,
  data,
  superAdminId,
  ipOrigen,
}) {
  return prisma.$transaction(async (tx) => {
    const payload = {};
    if (data.name !== undefined) payload.name = data.name;
    if (data.telefono !== undefined) payload.telefono = data.telefono;
    if (data.ci !== undefined) payload.ci = data.ci;
    if (data.activo !== undefined) payload.activo = Boolean(data.activo);
    if (data.esSuperAdmin !== undefined) {
      payload.esSuperAdmin = Boolean(data.esSuperAdmin);
    }

    const updated = await tx.user.update({
      where: { id: targetId },
      data: payload,
      select: publicAdminSelect,
    });

    await tx.auditoriaLog.create({
      data: {
        usuarioId: superAdminId,
        accion: "ACTUALIZAR_SUPER_ADMIN",
        entidadAfectada: "User",
        entidadId: targetId,
        detalleCambio: payload,
        ipOrigen,
      },
    });

    return updated;
  });
}

// ============================================================================
// UC2: Gestionar Catálogos Base (Danzas, Ciudades, Asociaciones)
// ============================================================================
export async function getCatalogos() {
  const [danzas, ciudades, asociaciones] = await Promise.all([
    prisma.danza.findMany({ orderBy: { nombre: "asc" } }),
    prisma.ciudad.findMany({ orderBy: { nombre: "asc" } }),
    prisma.asociacion.findMany({
      include: { ciudad: true },
      orderBy: { nombre: "asc" },
    }),
  ]);
  return { danzas, ciudades, asociaciones };
}

export async function createDanza(nombre) {
  return prisma.danza.create({ data: { nombre } });
}

export async function updateDanza(id, nombre) {
  return prisma.danza.update({ where: { id }, data: { nombre } });
}

export async function createCiudad({ nombre, departamento }) {
  return prisma.ciudad.create({ data: { nombre, departamento } });
}

export async function updateCiudad(id, data) {
  return prisma.ciudad.update({ where: { id }, data });
}

export async function createAsociacion({ nombre, ciudadId }) {
  return prisma.asociacion.create({ data: { nombre, ciudadId } });
}

export async function updateAsociacion(id, data) {
  return prisma.asociacion.update({ where: { id }, data });
}

// ============================================================================
// UC5: Gestionar Planes y Precios
// ============================================================================
export async function getPlanes() {
  return prisma.plan.findMany({ orderBy: { id: "asc" } });
}

export async function createPlan({ data, superAdminId, ipOrigen }) {
  return prisma.$transaction(async (tx) => {
    const plan = await tx.plan.create({ data });

    await tx.auditoriaLog.create({
      data: {
        usuarioId: superAdminId,
        accion: "CREAR_PLAN",
        entidadAfectada: "Plan",
        entidadId: plan.id,
        detalleCambio: data,
        ipOrigen,
      },
    });

    return plan;
  });
}

export async function updatePlan({ planId, data, superAdminId, ipOrigen }) {
  return prisma.$transaction(async (tx) => {
    const plan = await tx.plan.update({
      where: { id: planId },
      data,
    });

    await tx.auditoriaLog.create({
      data: {
        usuarioId: superAdminId,
        accion: "EDITAR_PLAN",
        entidadAfectada: "Plan",
        entidadId: planId,
        detalleCambio: data,
        ipOrigen,
      },
    });

    return plan;
  });
}

// ============================================================================
// UC3 & UC4: Registrar / Editar Fraternidad + Onboarding Primer Presidente
// ============================================================================
export async function onboardFraternidad({
  fraternidad,
  planId,
  fechaVencimiento,
  presidente,
  superAdminId,
  ipOrigen,
}) {
  const hashedPresidentePassword = await hashPassword(presidente.password);

  const txResult = await prisma.$transaction(async (tx) => {
    // 1. INSERT en FRATERNIDAD (estado: Activa)
    const nuevaFraternidad = await tx.fraternidad.create({
      data: {
        nombre: fraternidad.nombre,
        slug: fraternidad.slug,
        danzaId: Number(fraternidad.danzaId),
        ciudadId: Number(fraternidad.ciudadId),
        asociacionId: fraternidad.asociacionId
          ? Number(fraternidad.asociacionId)
          : null,
        logoUrl: fraternidad.logoUrl ?? null,
        estado: "Activa",
      },
    });

    // 2. INSERT en SUSCRIPCION (vincula plan_id y fechas)
    const suscripcion = await tx.suscripcion.create({
      data: {
        fraternidadId: nuevaFraternidad.id,
        planId: Number(planId),
        fechaVencimiento: new Date(fechaVencimiento),
        estado: "Activa",
      },
    });

    // 3. SEED de ROLES base para el tenant (Presidente, Tesorero, Guía, Fraterno)
    await tx.rol.createMany({
      data: ROLES_BASE_TENANT.map((r) => ({
        fraternidadId: nuevaFraternidad.id,
        nombre: r.nombre,
        permisos: r.permisos,
      })),
    });

    const rolPresidente = await tx.rol.findUnique({
      where: {
        fraternidadId_nombre: {
          fraternidadId: nuevaFraternidad.id,
          nombre: "Presidente",
        },
      },
    });

    // 4. Busca o crea USUARIO del Presidente
    let usuarioPresidente = await tx.user.findUnique({
      where: { email: presidente.email },
    });

    if (!usuarioPresidente) {
      usuarioPresidente = await tx.user.create({
        data: {
          ci: presidente.ci ?? null,
          email: presidente.email,
          name: presidente.name,
          password: hashedPresidentePassword,
          telefono: presidente.telefono ?? null,
        },
      });
    }

    // 5. INSERT en MEMBRESIA (vincula usuario + fraternidad_id + Rol Presidente)
    const membresia = await tx.membresia.create({
      data: {
        usuarioId: usuarioPresidente.id,
        fraternidadId: nuevaFraternidad.id,
        rolId: rolPresidente.id,
        estado: "Activo Antiguo",
      },
    });

    // 6. INSERT en AUDITORIA_LOG
    await tx.auditoriaLog.create({
      data: {
        usuarioId: superAdminId,
        accion: "CREAR_FRATERNIDAD",
        entidadAfectada: "Fraternidad",
        entidadId: nuevaFraternidad.id,
        detalleCambio: {
          fraternidad: nuevaFraternidad.nombre,
          slug: nuevaFraternidad.slug,
          planId,
          presidenteEmail: usuarioPresidente.email,
        },
        ipOrigen,
      },
    });

    return {
      fraternidad: nuevaFraternidad,
      suscripcion,
      presidente: {
        id: usuarioPresidente.id,
        email: usuarioPresidente.email,
        name: usuarioPresidente.name,
        telefono: usuarioPresidente.telefono,
      },
      membresiaId: membresia.id,
    };
  });

  // 7. Encola envío de invitación con enlace de activación (Asíncrono)
  const notificacion = encolarNotificacionOnboarding({
    fraternidad: txResult.fraternidad,
    presidente: txResult.presidente,
  });

  return {
    ...txResult,
    notificacion,
  };
}

export async function getFraternidades() {
  return prisma.fraternidad.findMany({
    include: {
      danza: true,
      ciudad: true,
      asociacion: true,
      suscripciones: {
        include: { plan: true },
        orderBy: { id: "desc" },
        take: 1,
      },
    },
    orderBy: { id: "desc" },
  });
}

export async function getFraternidadById(id) {
  return prisma.fraternidad.findUnique({
    where: { id },
    include: {
      danza: true,
      ciudad: true,
      asociacion: true,
      roles: true,
      suscripciones: {
        include: { plan: true, pagos: true },
        orderBy: { id: "desc" },
      },
      membresias: {
        include: {
          rol: true,
          usuario: { select: publicAdminSelect },
        },
      },
    },
  });
}

export async function updateFraternidad({
  fraternidadId,
  data,
  superAdminId,
  ipOrigen,
}) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.fraternidad.update({
      where: { id: fraternidadId },
      data,
    });

    await tx.auditoriaLog.create({
      data: {
        usuarioId: superAdminId,
        accion: "EDITAR_FRATERNIDAD",
        entidadAfectada: "Fraternidad",
        entidadId: fraternidadId,
        detalleCambio: data,
        ipOrigen,
      },
    });

    return updated;
  });
}

// ============================================================================
// UC7: Suspender / Reactivar Fraternidad (Ciclo de Vida de Estados)
// ============================================================================
export async function cambiarEstadoFraternidad({
  fraternidadId,
  nuevoEstado,
  superAdminId,
  ipOrigen,
}) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.fraternidad.update({
      where: { id: fraternidadId },
      data: { estado: nuevoEstado },
    });

    // Sincronizar estado de la suscripción más reciente según el Diagrama de Estados
    const ultimaSuscripcion = await tx.suscripcion.findFirst({
      where: { fraternidadId },
      orderBy: { id: "desc" },
    });

    if (ultimaSuscripcion) {
      let nuevoEstadoSuscripcion = ultimaSuscripcion.estado;
      if (nuevoEstado === "Activa") nuevoEstadoSuscripcion = "Activa";
      else if (nuevoEstado === "Gracia") nuevoEstadoSuscripcion = "Gracia";
      else if (nuevoEstado === "Suspendida") nuevoEstadoSuscripcion = "Vencida";
      else if (nuevoEstado === "Baja") nuevoEstadoSuscripcion = "Cancelada";

      await tx.suscripcion.update({
        where: { id: ultimaSuscripcion.id },
        data: { estado: nuevoEstadoSuscripcion },
      });
    }

    await tx.auditoriaLog.create({
      data: {
        usuarioId: superAdminId,
        accion: `CAMBIAR_ESTADO_${nuevoEstado.toUpperCase()}`,
        entidadAfectada: "Fraternidad",
        entidadId: fraternidadId,
        detalleCambio: { estado: nuevoEstado },
        ipOrigen,
      },
    });

    return updated;
  });
}

// ============================================================================
// UC6: Registrar Pagos de Plataforma
// ============================================================================
export async function getPagosPlataforma() {
  return prisma.pagoPlataforma.findMany({
    include: {
      suscripcion: {
        include: {
          fraternidad: { select: { id: true, nombre: true, slug: true } },
          plan: { select: { id: true, nombre: true } },
        },
      },
      admin: { select: { id: true, name: true, email: true } },
    },
    orderBy: { fechaPago: "desc" },
  });
}

export async function registrarPagoPlataforma({
  suscripcionId,
  monto,
  metodoPago,
  comprobanteUrl,
  nuevaFechaVencimiento,
  superAdminId,
  ipOrigen,
}) {
  return prisma.$transaction(async (tx) => {
    const pago = await tx.pagoPlataforma.create({
      data: {
        suscripcionId,
        monto,
        metodoPago,
        comprobanteUrl: comprobanteUrl ?? null,
        registradoPor: superAdminId,
      },
    });

    const dataSuscripcion = { estado: "Activa" };
    if (nuevaFechaVencimiento) {
      dataSuscripcion.fechaVencimiento = new Date(nuevaFechaVencimiento);
    }

    const suscripcion = await tx.suscripcion.update({
      where: { id: suscripcionId },
      data: dataSuscripcion,
    });

    // Transición del Diagrama de Estados: Pendiente / PeriodoGracia / Suspendida -> Activa
    await tx.fraternidad.update({
      where: { id: suscripcion.fraternidadId },
      data: { estado: "Activa" },
    });

    await tx.auditoriaLog.create({
      data: {
        usuarioId: superAdminId,
        accion: "REGISTRAR_PAGO_PLATAFORMA",
        entidadAfectada: "PagoPlataforma",
        entidadId: pago.id,
        detalleCambio: {
          suscripcionId,
          fraternidadId: suscripcion.fraternidadId,
          monto,
          metodoPago,
          nuevaFechaVencimiento: nuevaFechaVencimiento ?? null,
        },
        ipOrigen,
      },
    });

    return pago;
  });
}

// ============================================================================
// UC8: Consultar Logs de Auditoría
// ============================================================================
export async function getAuditoriaLogs({ accion, entidadAfectada, limit = 50 } = {}) {
  const where = {};
  if (accion) where.accion = accion;
  if (entidadAfectada) where.entidadAfectada = entidadAfectada;

  return prisma.auditoriaLog.findMany({
    where,
    include: {
      usuario: { select: { id: true, name: true, email: true } },
    },
    orderBy: { fechaHora: "desc" },
    take: Number(limit) || 50,
  });
}

// ============================================================================
// UC9: Cron Job / Verificación de Vencimiento de Suscripciones (extend UC7)
// ============================================================================
export async function verificarVencimientoSuscripciones({
  diasGracia = 5,
  superAdminId = null,
  ipOrigen = "CRON_SYSTEM",
} = {}) {
  const ahora = new Date();
  const limiteGracia = new Date(
    ahora.getTime() - Number(diasGracia) * 24 * 60 * 60 * 1000
  );

  // Buscar suscripciones cuya fechaVencimiento ya expiró y siguen Activa o en Gracia
  const suscripcionesVencidas = await prisma.suscripcion.findMany({
    where: {
      fechaVencimiento: { lt: ahora },
      estado: { in: ["Activa", "Gracia"] },
    },
    include: { fraternidad: true },
  });

  // Obtener un Super Admin por defecto para atribuir el log del sistema si corre por Cron
  let actorId = superAdminId;
  if (!actorId) {
    const primerSuperAdmin = await prisma.user.findFirst({
      where: { esSuperAdmin: true },
      select: { id: true },
    });
    actorId = primerSuperAdmin?.id ?? null;
  }

  const pasadasAGracia = [];
  const suspendidas = [];

  for (const sub of suscripcionesVencidas) {
    const superoPeriodoGracia = sub.fechaVencimiento < limiteGracia;

    if (superoPeriodoGracia) {
      // Diagrama de Estados: PeriodoGracia -> Suspendida (Fin de días de gracia)
      await prisma.$transaction(async (tx) => {
        await tx.suscripcion.update({
          where: { id: sub.id },
          data: { estado: "Vencida" },
        });
        await tx.fraternidad.update({
          where: { id: sub.fraternidadId },
          data: { estado: "Suspendida" },
        });
        if (actorId) {
          await tx.auditoriaLog.create({
            data: {
              usuarioId: actorId,
              accion: "CRON_SUSPENDER_POR_VENCIMIENTO",
              entidadAfectada: "Fraternidad",
              entidadId: sub.fraternidadId,
              detalleCambio: {
                suscripcionId: sub.id,
                fechaVencimiento: sub.fechaVencimiento,
                estadoAnterior: sub.fraternidad.estado,
                nuevoEstado: "Suspendida",
              },
              ipOrigen,
            },
          });
        }
      });
      suspendidas.push({
        fraternidadId: sub.fraternidadId,
        nombre: sub.fraternidad.nombre,
        suscripcionId: sub.id,
      });
    } else if (sub.estado === "Activa" || sub.fraternidad.estado === "Activa") {
      // Diagrama de Estados: Activa -> PeriodoGracia (Vence fecha de suscripción)
      await prisma.$transaction(async (tx) => {
        await tx.suscripcion.update({
          where: { id: sub.id },
          data: { estado: "Gracia" },
        });
        await tx.fraternidad.update({
          where: { id: sub.fraternidadId },
          data: { estado: "Gracia" },
        });
        if (actorId) {
          await tx.auditoriaLog.create({
            data: {
              usuarioId: actorId,
              accion: "CRON_PASAR_A_PERIODO_GRACIA",
              entidadAfectada: "Fraternidad",
              entidadId: sub.fraternidadId,
              detalleCambio: {
                suscripcionId: sub.id,
                fechaVencimiento: sub.fechaVencimiento,
                diasGracia,
                nuevoEstado: "Gracia",
              },
              ipOrigen,
            },
          });
        }
      });
      pasadasAGracia.push({
        fraternidadId: sub.fraternidadId,
        nombre: sub.fraternidad.nombre,
        suscripcionId: sub.id,
      });
    }
  }

  return {
    evaluadas: suscripcionesVencidas.length,
    diasGraciaAplicados: Number(diasGracia),
    pasadasAGracia,
    suspendidas,
    timestamp: ahora.toISOString(),
  };
}
