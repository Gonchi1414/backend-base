import bcrypt from "bcryptjs";
import prisma from "../../lib/prisma.js";
import { signToken } from "../../lib/jwt.js";

const SALT_ROUNDS = 10;

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

export async function verifyPassword(plainPassword, storedPassword) {
  if (storedPassword.startsWith("$2")) {
    return bcrypt.compare(plainPassword, storedPassword);
  }
  return plainPassword === storedPassword;
}

function formatUserAuthResponse(user) {
  const membresias = (user.membresias ?? []).map((m) => ({
    membresiaId: m.id,
    fraternidadId: m.fraternidadId,
    fraternidadNombre: m.fraternidad?.nombre,
    fraternidadSlug: m.fraternidad?.slug,
    rol: m.rol?.nombre,
    permisos: m.rol?.permisos ?? {},
    estadoMembresia: m.estado,
  }));

  const token = signToken({
    sub: user.id,
    email: user.email,
    esSuperAdmin: user.esSuperAdmin,
    membresias: membresias.map((m) => ({
      fraternidadId: m.fraternidadId,
      rol: m.rol,
    })),
  });

  return {
    token,
    user: {
      id: user.id,
      ci: user.ci,
      email: user.email,
      name: user.name,
      telefono: user.telefono,
      esSuperAdmin: user.esSuperAdmin,
      activo: user.activo,
      membresias,
    },
  };
}

export async function loginUser({ email, password }) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      membresias: {
        include: {
          rol: true,
          fraternidad: {
            select: { id: true, nombre: true, slug: true, estado: true },
          },
        },
      },
    },
  });

  if (!user || !user.activo) {
    return null;
  }

  const isValid = await verifyPassword(password, user.password);
  if (!isValid) {
    return null;
  }

  return formatUserAuthResponse(user);
}

export async function bootstrapSuperAdmin({
  ci,
  email,
  name,
  password,
  telefono,
}) {
  const hashedPassword = await hashPassword(password);

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      name,
      password: hashedPassword,
      ci: ci ?? undefined,
      telefono: telefono ?? undefined,
      esSuperAdmin: true,
      activo: true,
    },
    create: {
      ci: ci ?? null,
      email,
      name,
      password: hashedPassword,
      telefono: telefono ?? null,
      esSuperAdmin: true,
      activo: true,
    },
    include: {
      membresias: {
        include: {
          rol: true,
          fraternidad: {
            select: { id: true, nombre: true, slug: true, estado: true },
          },
        },
      },
    },
  });

  return formatUserAuthResponse(user);
}

export async function getAuthenticatedProfile(userId) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      ci: true,
      email: true,
      name: true,
      telefono: true,
      esSuperAdmin: true,
      activo: true,
      createdAt: true,
      membresias: {
        select: {
          id: true,
          estado: true,
          fechaIngreso: true,
          fraternidad: {
            select: { id: true, nombre: true, slug: true, estado: true },
          },
          rol: {
            select: { id: true, nombre: true, permisos: true },
          },
        },
      },
    },
  });
}
