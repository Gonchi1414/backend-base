import "dotenv/config";
import express from "express";
import cors from "cors";
import prisma from "./lib/prisma.js";
import authRoutes from "./modules/auth/auth.routes.js";
import adminRoutes from "./modules/modulo1-admin/admin.routes.js";
import userRoutes from "./modules/modulo2-usuarios/user.routes.js";
import mcpRoutes from "./modules/mcp/mcp.routes.js";

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares globales
app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "x-api-key",
      "mcp-session-id",
      "mcp-protocol-version",
    ],
    exposedHeaders: ["mcp-session-id"],
  })
);
app.use(express.json());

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
