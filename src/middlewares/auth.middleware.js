import prisma from "../lib/prisma.js";
import { verifyJwt } from "../lib/jwt.js";

/**
 * 1. Middleware base: Verifica el token JWT en Authorization: Bearer <token>
 * Inyecta req.user con el payload del token ({ sub, email, esSuperAdmin, membresias })
 */
export function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "No autenticado. Debes enviar el header Authorization: Bearer <token>.",
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = verifyJwt(token);
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      esSuperAdmin: Boolean(decoded.esSuperAdmin),
      membresias: decoded.membresias ?? [],
    };
    return next();
  } catch (_error) {
    return res.status(401).json({
      error: "Token JWT inválido o expirado.",
    });
  }
}

/**
 * 2. Middleware Nivel Plataforma (Módulo 1):
 * Verifica el JWT y confirma en base de datos que el usuario esté activo y sea Super Admin.
 */
export async function requireSuperAdmin(req, res, next) {
  // Si verifyToken aún no corrió, lo ejecutamos primero
  if (!req.user) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "No autenticado. Envía Authorization: Bearer <token>.",
      });
    }
    try {
      const decoded = verifyJwt(authHeader.split(" ")[1]);
      req.user = {
        id: decoded.sub,
        email: decoded.email,
        esSuperAdmin: Boolean(decoded.esSuperAdmin),
        membresias: decoded.membresias ?? [],
      };
    } catch (_error) {
      return res.status(401).json({
        error: "Token JWT inválido o expirado.",
      });
    }
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, esSuperAdmin: true, activo: true },
    });

    if (!user || !user.activo) {
      return res.status(401).json({ error: "Usuario no encontrado o inactivo." });
    }

    if (!user.esSuperAdmin) {
      return res.status(403).json({
        error: "Acceso denegado. Se requieren permisos de Super Admin.",
      });
    }

    req.superAdminId = user.id;
    return next();
  } catch (error) {
    console.error("Error en requireSuperAdmin:", error);
    return res.status(500).json({ error: "Error interno al verificar permisos." });
  }
}

/**
 * 3. Middleware Nivel Fraternidad / Multi-Tenant (Preparado para Módulos 2 al 6):
 * Extrae fraternidadId de x-fraternidad-id o req.params.fraternidadId,
 * verifica que la fraternidad esté Activa/Gracia y que el usuario tenga membresía en ella.
 */
export async function requireTenantAccess(req, res, next) {
  const rawFraternidadId =
    req.headers["x-fraternidad-id"] ?? req.params.fraternidadId;
  const fraternidadId = Number(rawFraternidadId);

  if (!Number.isInteger(fraternidadId) || fraternidadId <= 0) {
    return res.status(400).json({
      error: "Debes indicar un x-fraternidad-id válido para operar en una fraternidad.",
    });
  }

  try {
    const membresia = await prisma.membresia.findUnique({
      where: {
        usuarioId_fraternidadId: {
          usuarioId: req.user.id,
          fraternidadId,
        },
      },
      include: {
        rol: true,
        fraternidad: {
          select: { id: true, nombre: true, estado: true },
        },
      },
    });

    if (!membresia) {
      return res.status(403).json({
        error: "No tienes una membresía registrada en esta fraternidad.",
      });
    }

    const estadosPermitidos = ["Activa", "Gracia"];
    if (!estadosPermitidos.includes(membresia.fraternidad.estado)) {
      return res.status(403).json({
        error: `Acceso bloqueado. La fraternidad se encuentra en estado: ${membresia.fraternidad.estado}.`,
      });
    }

    req.tenant = {
      fraternidadId,
      membresiaId: membresia.id,
      estadoMembresia: membresia.estado,
      rol: membresia.rol.nombre,
      permisos: membresia.rol.permisos ?? {},
    };

    return next();
  } catch (error) {
    console.error("Error en requireTenantAccess:", error);
    return res.status(500).json({ error: "Error al verificar acceso a la fraternidad." });
  }
}

/**
 * 4. Middleware RBAC por Rol de Fraternidad (Preparado para Módulos 2 al 6):
 * Ejemplo: router.post("/cuotas", verifyToken, requireTenantAccess, requireRole("Presidente", "Tesorero"), crearCuota)
 */
export function requireRole(...rolesPermitidos) {
  return (req, res, next) => {
    if (req.user?.esSuperAdmin) {
      return next();
    }

    const rolActual = req.tenant?.rol;
    if (!rolActual || !rolesPermitidos.includes(rolActual)) {
      return res.status(403).json({
        error: `Acceso denegado. Se requiere uno de los siguientes roles: ${rolesPermitidos.join(", ")}.`,
      });
    }

    return next();
  };
}
