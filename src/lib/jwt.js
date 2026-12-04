import jwt from "jsonwebtoken";

const JWT_SECRET =
  process.env.JWT_SECRET || "dev_jwt_secret_fraternidades_bolivia_2026";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "8h";

if (!process.env.JWT_SECRET) {
  console.warn(
    "Advertencia: JWT_SECRET no está definido en .env. Usando clave por defecto de desarrollo."
  );
}

export function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function verifyJwt(token) {
  return jwt.verify(token, JWT_SECRET);
}
