import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import * as adminService from "../modulo1-admin/admin.service.js";
import * as userService from "../modulo2-usuarios/user.service.js";

function okResult(data) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function errorResult(error, contextMessage) {
  let detail = error?.message || "Error inesperado al ejecutar la herramienta.";

  if (error?.code === "P2002") {
    detail = "Ya existe un registro con ese valor único (duplicado).";
  } else if (error?.code === "P2025") {
    detail = "Registro no encontrado en la base de datos.";
  } else if (error?.code === "P2003") {
    detail = "Referencia inválida (clave foránea inexistente).";
  }

  const prefix = contextMessage ? `${contextMessage}: ` : "";
  return {
    content: [
      {
        type: "text",
        text: `Error: ${prefix}${detail}`,
      },
    ],
    isError: true,
  };
}

/**
 * Crea una instancia fresca de McpServer con las herramientas de negocio
 * reutilizando los servicios existentes del Módulo 1 (Admin) y Módulo 2 (Usuarios).
 */
export function createMcpServer() {
  const server = new McpServer({
    name: "fraternidades-mcp-server",
    version: "1.0.0",
  });

  // ==========================================================================
  // MÓDULO 1 (ADMIN): Lectura y gestión de plataforma
  // ==========================================================================

  server.registerTool(
    "listar_fraternidades",
    {
      title: "Listar fraternidades",
      description:
        "Lista todas las fraternidades registradas en la plataforma con su danza, ciudad, asociación y última suscripción.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const fraternidades = await adminService.getFraternidades();
        return okResult({
          total: fraternidades.length,
          fraternidades,
        });
      } catch (error) {
        return errorResult(error, "No se pudieron listar las fraternidades");
      }
    }
  );

  server.registerTool(
    "obtener_fraternidad",
    {
      title: "Obtener detalle de fraternidad",
      description:
        "Obtiene el detalle completo de una fraternidad por su ID, incluyendo roles, suscripciones, pagos y membresías.",
      inputSchema: {
        id: z
          .number()
          .int()
          .positive()
          .describe("ID numérico de la fraternidad a consultar"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      try {
        const fraternidad = await adminService.getFraternidadById(id);
        if (!fraternidad) {
          return {
            content: [
              {
                type: "text",
                text: `Error: No se encontró ninguna fraternidad con ID ${id}.`,
              },
            ],
            isError: true,
          };
        }
        return okResult(fraternidad);
      } catch (error) {
        return errorResult(error, "No se pudo obtener la fraternidad");
      }
    }
  );

  server.registerTool(
    "listar_catalogos",
    {
      title: "Listar catálogos base",
      description:
        "Devuelve los catálogos base de la plataforma: danzas, ciudades y asociaciones.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const catalogos = await adminService.getCatalogos();
        return okResult(catalogos);
      } catch (error) {
        return errorResult(error, "No se pudieron obtener los catálogos");
      }
    }
  );

  server.registerTool(
    "listar_planes",
    {
      title: "Listar planes de suscripción",
      description:
        "Lista los planes SaaS disponibles en la plataforma con sus límites de fraternos y precios.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const planes = await adminService.getPlanes();
        return okResult({
          total: planes.length,
          planes,
        });
      } catch (error) {
        return errorResult(error, "No se pudieron listar los planes");
      }
    }
  );

  server.registerTool(
    "crear_danza",
    {
      title: "Crear danza en catálogo",
      description:
        "Registra una nueva danza folklórica en el catálogo base de la plataforma.",
      inputSchema: {
        nombre: z
          .string()
          .trim()
          .min(2, "El nombre de la danza debe tener al menos 2 caracteres")
          .describe("Nombre único de la danza (ej. 'Caporales', 'Morenada')"),
      },
    },
    async ({ nombre }) => {
      try {
        const danza = await adminService.createDanza(nombre);
        return okResult({
          mensaje: "Danza creada correctamente.",
          danza,
        });
      } catch (error) {
        return errorResult(error, "No se pudo crear la danza");
      }
    }
  );

  server.registerTool(
    "cambiar_estado_fraternidad",
    {
      title: "Cambiar estado de fraternidad",
      description:
        "Actualiza el estado de una fraternidad (Activa, Gracia, Suspendida o Baja), sincroniza su última suscripción y registra auditoría.",
      inputSchema: {
        fraternidadId: z
          .number()
          .int()
          .positive()
          .describe("ID numérico de la fraternidad"),
        nuevoEstado: z
          .enum(["Activa", "Gracia", "Suspendida", "Baja"])
          .describe("Nuevo estado de la fraternidad"),
        superAdminId: z
          .number()
          .int()
          .positive()
          .optional()
          .describe(
            "ID del Super Admin para el registro de auditoría (opcional; si se omite, se usa el primer Super Admin registrado)"
          ),
      },
    },
    async ({ fraternidadId, nuevoEstado, superAdminId }) => {
      try {
        let actorId = superAdminId;
        if (!actorId) {
          const superAdmins = await adminService.getSuperAdmins();
          actorId = superAdmins[0]?.id;
        }

        if (!actorId) {
          return {
            content: [
              {
                type: "text",
                text: "Error: No existe un Super Admin registrado para atribuir el cambio en el log de auditoría.",
              },
            ],
            isError: true,
          };
        }

        const updated = await adminService.cambiarEstadoFraternidad({
          fraternidadId,
          nuevoEstado,
          superAdminId: actorId,
          ipOrigen: "MCP_SERVER",
        });

        return okResult({
          mensaje: `Estado de la fraternidad actualizado a '${nuevoEstado}'.`,
          fraternidad: updated,
        });
      } catch (error) {
        return errorResult(
          error,
          "No se pudo cambiar el estado de la fraternidad"
        );
      }
    }
  );

  server.registerTool(
    "consultar_auditoria",
    {
      title: "Consultar logs de auditoría",
      description:
        "Consulta los logs de auditoría más recientes de la plataforma con filtros opcionales por acción, entidad y límite.",
      inputSchema: {
        accion: z
          .string()
          .trim()
          .optional()
          .describe("Filtro opcional por nombre de acción (ej. CREAR_FRATERNIDAD)"),
        entidadAfectada: z
          .string()
          .trim()
          .optional()
          .describe("Filtro opcional por entidad (ej. Fraternidad, Plan, User)"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .default(20)
          .describe("Cantidad máxima de registros a devolver (1 a 100, por defecto 20)"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ accion, entidadAfectada, limit }) => {
      try {
        const logs = await adminService.getAuditoriaLogs({
          accion,
          entidadAfectada,
          limit,
        });
        return okResult({
          total: logs.length,
          logs,
        });
      } catch (error) {
        return errorResult(error, "No se pudieron consultar los logs de auditoría");
      }
    }
  );

  // ==========================================================================
  // MÓDULO 2 (USUARIOS): Lectura y creación de usuarios
  // ==========================================================================

  server.registerTool(
    "listar_usuarios",
    {
      title: "Listar usuarios",
      description:
        "Lista todos los usuarios registrados en el sistema (datos públicos, sin contraseñas).",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const usuarios = await userService.getAllUsers();
        return okResult({
          total: usuarios.length,
          usuarios,
        });
      } catch (error) {
        return errorResult(error, "No se pudieron listar los usuarios");
      }
    }
  );

  server.registerTool(
    "obtener_usuario",
    {
      title: "Obtener usuario por ID",
      description: "Obtiene la información pública de un usuario según su ID numérico.",
      inputSchema: {
        id: z
          .number()
          .int()
          .positive()
          .describe("ID numérico del usuario a consultar"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      try {
        const usuario = await userService.getUserById(id);
        if (!usuario) {
          return {
            content: [
              {
                type: "text",
                text: `Error: No se encontró ningún usuario con ID ${id}.`,
              },
            ],
            isError: true,
          };
        }
        return okResult(usuario);
      } catch (error) {
        return errorResult(error, "No se pudo obtener el usuario");
      }
    }
  );

  server.registerTool(
    "crear_usuario",
    {
      title: "Crear usuario",
      description:
        "Crea un nuevo usuario en la plataforma con contraseña encriptada.",
      inputSchema: {
        name: z
          .string()
          .trim()
          .min(2, "El nombre debe tener al menos 2 caracteres")
          .describe("Nombre completo del usuario"),
        email: z
          .string()
          .trim()
          .email("Debe ser un correo electrónico válido")
          .describe("Correo electrónico único del usuario"),
        password: z
          .string()
          .min(6, "La contraseña debe tener al menos 6 caracteres")
          .describe("Contraseña en texto plano (se almacenará encriptada con bcrypt)"),
        ci: z
          .string()
          .trim()
          .optional()
          .describe("Cédula de identidad única del usuario (opcional)"),
        telefono: z
          .string()
          .trim()
          .optional()
          .describe("Número de teléfono de contacto (opcional)"),
        esSuperAdmin: z
          .boolean()
          .optional()
          .default(false)
          .describe("Indica si el usuario tendrá privilegios de Super Admin (por defecto false)"),
      },
    },
    async ({ ci, email, name, password, telefono, esSuperAdmin }) => {
      try {
        const usuario = await userService.createUser({
          ci,
          email,
          name,
          password,
          telefono,
          esSuperAdmin,
        });
        return okResult({
          mensaje: "Usuario creado correctamente.",
          usuario,
        });
      } catch (error) {
        return errorResult(error, "No se pudo crear el usuario");
      }
    }
  );

  return server;
}
