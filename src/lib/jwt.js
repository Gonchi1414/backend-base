import crypto from "node:crypto";
import jwt from "jsonwebtoken";

const JWT_SECRET =
  process.env.JWT_SECRET || "dev_jwt_secret_fraternidades_bolivia_2026";
export const ACCESS_TOKEN_EXPIRES_IN =
  process.env.JWT_ACCESS_EXPIRES_IN || "15m";
export const REFRESH_TOKEN_EXPIRES_DAYS = Math.max(
  1,
  Number.parseInt(process.env.REFRESH_TOKEN_EXPIRES_DAYS || "7", 10) || 7
);

if (!process.env.JWT_SECRET) {
  console.warn(
    "Advertencia: JWT_SECRET no está definido en .env. Usando clave por defecto de desarrollo."
  );
}

/**
 * Convierte una duración tipo "15m", "1h", "7d", "900s" o segundos numéricos a milisegundos.
 */
export function parseDurationToMs(value, fallbackMs) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value * 1000;
  }

  const trimmed = String(value ?? "").trim();
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) * 1000;
  }

  const match = /^(\d+)\s*([smhd])$/i.exec(trimmed);
  if (!match) {
    return fallbackMs;
  }

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  return amount * multipliers[unit];
}

export const ACCESS_TOKEN_MAX_AGE_MS = parseDurationToMs(
  ACCESS_TOKEN_EXPIRES_IN,
  15 * 60 * 1000
);

export const REFRESH_TOKEN_MAX_AGE_MS =
  REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000;

export function signAccessToken(payload) {
  return jwt.sign({ ...payload, type: "access" }, JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_EXPIRES_IN,
  });
}

export function verifyAccessToken(token) {
  const decoded = jwt.verify(token, JWT_SECRET);
  if (decoded?.type !== "access") {
    throw new Error("Tipo de token inválido.");
  }
  return decoded;
}

export function generateRefreshToken() {
  return crypto.randomBytes(48).toString("hex");
}

export function hashToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}
