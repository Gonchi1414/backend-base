import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import prisma from "./lib/prisma.js";
import authRoutes from "./modules/auth/auth.routes.js";
import adminRoutes from "./modules/modulo1-admin/admin.routes.js";
import userRoutes from "./modules/modulo2-usuarios/user.routes.js";
import mcpRoutes from "./modules/mcp/mcp.routes.js";

const app = express();
const PORT = process.env.PORT || 3000;

// Necesario detrás de proxies inversos (Render, Nginx, Cloudflare) para req.ip y HTTPS
app.set("trust proxy", 1);

function parseAllowedOrigins() {
  const rawList = [process.env.CORS_ORIGINS, process.env.FRONTEND_URL]
    .filter(Boolean)
    .join(",");

  const rawEntries = rawList
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  if (rawEntries.includes("*")) {
    console.warn(
      "[CORS] ADVERTENCIA: El comodín '*' fue ignorado porque es incompatible con cookies HttpOnly (credentials: true)."
    );
  }

  const configured = rawEntries.filter((origin) => origin !== "*");

  if (configured.length > 0) {
    return [...new Set(configured)];
  }

  if (process.env.NODE_ENV === "production") {
    console.warn(
      "[CORS] ADVERTENCIA: Define CORS_ORIGINS o FRONTEND_URL en producción. " +
        "Todas las peticiones cross-origin desde navegadores serán bloqueadas."
    );
    return [];
  }

  const devDefaults = ["http://localhost:5173", "http://localhost:3000"];
  console.warn(
    `[CORS] CORS_ORIGINS no está definido. Usando orígenes de desarrollo: ${devDefaults.join(", ")}`
  );
  return devDefaults;
}

const allowedOrigins = parseAllowedOrigins();

const corsOptions = {
  origin(origin, callback) {
    // Permitir peticiones sin header Origin (Postman, curl, clientes MCP de escritorio, health checks)
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = origin.replace(/\/+$/, "");
    if (allowedOrigins.includes(normalizedOrigin)) {
      return callback(null, true);
    }

    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "x-fraternidad-id",
    "x-api-key",
    "mcp-session-id",
    "mcp-protocol-version",
  ],
  exposedHeaders: ["mcp-session-id"],
};

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Defensa adicional frente a CSRF para cookies SameSite=None:
 * rechaza mutaciones con header Origin que no pertenezca a los orígenes permitidos.
 */
function enforceAllowedOriginForMutations(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) {
    return next();
  }

  const origin = req.headers.origin;
  if (!origin) {
    return next();
  }

  const normalizedOrigin = origin.replace(/\/+$/, "");
  if (!allowedOrigins.includes(normalizedOrigin)) {
    return res.status(403).json({
      error: "Origen no permitido por la política CORS/CSRF.",
    });
  }

  return next();
}

// Middlewares globales
app.use(cors(corsOptions));
app.use(express.json());
app.use(cookieParser());
app.use("/api", enforceAllowedOriginForMutations);

// Endpoint de salud para verificar el servidor y la conexión a Neon
app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: "ok",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error al conectar con la base de datos:", error);
    res.status(500).json({
      status: "error",
      database: "disconnected",
      message: "No se pudo conectar con la base de datos",
    });
  }
});

// Montaje de módulos de negocio
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/users", userRoutes);

// Servidor MCP (Model Context Protocol - Streamable HTTP stateless)
app.use("/mcp", mcpRoutes);

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});
