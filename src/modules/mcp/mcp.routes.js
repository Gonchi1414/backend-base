import crypto from "node:crypto";
import { Router } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpServer } from "./mcp.server.js";

const router = Router();

let devWarningShown = false;

function isApiKeyValid(providedKey, expectedKey) {
  if (typeof providedKey !== "string") return false;
  const providedBuf = Buffer.from(providedKey);
  const expectedBuf = Buffer.from(expectedKey);
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Middleware de autenticación para /mcp mediante header x-api-key.
 * Si MCP_API_KEY no está configurado en el entorno, permite el acceso con advertencia
 * para facilitar pruebas en desarrollo local.
 */
function verifyMcpApiKey(req, res, next) {
  const expectedKey = process.env.MCP_API_KEY;

  if (!expectedKey) {
    if (!devWarningShown) {
      console.warn(
        "[MCP] ADVERTENCIA: MCP_API_KEY no está definido en el entorno. " +
          "El endpoint /mcp está abierto sin autenticación (solo recomendado para desarrollo local)."
      );
      devWarningShown = true;
    }
    return next();
  }

  const rawHeader = req.headers["x-api-key"];
  const providedKey = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

  if (!isApiKeyValid(providedKey, expectedKey)) {
    return res.status(401).json({
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message: "Unauthorized: header x-api-key inválido o ausente.",
      },
      id: null,
    });
  }

  return next();
}

router.use(verifyMcpApiKey);

/**
 * POST /mcp - Transporte Streamable HTTP en modo stateless.
 * Crea una instancia independiente de McpServer y StreamableHTTPServerTransport por petición.
 */
router.post("/", async (req, res) => {
  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on("close", () => {
    Promise.resolve(transport.close()).catch(() => {});
    Promise.resolve(server.close()).catch(() => {});
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("[MCP] Error procesando petición:", error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "Internal server error",
        },
        id: null,
      });
    }
  }
});

/**
 * En modo stateless no existen sesiones SSE persistentes ni cierre de sesión por DELETE.
 */
router.get("/", (_req, res) => {
  res
    .status(405)
    .set("Allow", "POST")
    .json({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Method not allowed. Este servidor MCP opera en modo stateless (solo POST).",
      },
      id: null,
    });
});

router.delete("/", (_req, res) => {
  res
    .status(405)
    .set("Allow", "POST")
    .json({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Method not allowed. Este servidor MCP opera en modo stateless (solo POST).",
      },
      id: null,
    });
});

export default router;
