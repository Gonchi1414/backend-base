import bcrypt from "bcryptjs";
import prisma from "../../lib/prisma.js";
import {
  signAccessToken,
  generateRefreshToken,
  hashToken,
  REFRESH_TOKEN_MAX_AGE_MS,
} from "../../lib/jwt.js";

const SALT_ROUNDS = 10;

const userAuthInclude = {
  membresias: {
    include: {
      rol: true,
      fraternidad: {
        select: { id: true, nombre: true, slug: true, estado: true },
      },
    },
  },
};

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

export async function verifyPassword(plainPassword, storedPassword) {
  if (storedPassword.startsWith("$2")) {
    return bcrypt.compare(plainPassword, storedPassword);
  }
  return plainPassword === storedPassword;
}

function buildUserAndAccessToken(user) {
  const membresias = (user.membresias ?? []).map((m) => ({
    membresiaId: m.id,
    fraternidadId: m.fraternidadId,
    fraternidadNombre: m.fraternidad?.nombre,
    fraternidadSlug: m.fraternidad?.slug,
    rol: m.rol?.nombre,
    permisos: m.rol?.permisos ?? {},
    estadoMembresia: m.estado,
  }));

  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    esSuperAdmin: user.esSuperAdmin,
    membresias: membresias.map((m) => ({
      fraternidadId: m.fraternidadId,
      rol: m.rol,
    })),
  });

  return {
    accessToken,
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

async function issueSession(user, { userAgent, ipAddress } = {}) {
  const { accessToken, user: publicUser } = buildUserAndAccessToken(user);
  const refreshToken = generateRefreshToken();
  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_MAX_AGE_MS);

  await prisma.refreshToken.create({
    data: {
      tokenHash,
      userId: user.id,
      expiresAt,
      userAgent: userAgent ? String(userAgent).slice(0, 512) : null,
      ipAddress: ipAddress ? String(ipAddress).slice(0, 128) : null,
    },
  });

  return {
    accessToken,
    refreshToken,
    user: publicUser,
  };
}

export async function loginUser({ email, password }, metadata = {}) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: userAuthInclude,
  });

  if (!user || !user.activo) {
    return null;
  }

  const isValid = await verifyPassword(password, user.password);
  if (!isValid) {
    return null;
  }

  return issueSession(user, metadata);
}

export async function bootstrapSuperAdmin(
  { ci, email, name, password, telefono },
  metadata = {}
) {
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
    include: userAuthInclude,
  });

  return issueSession(user, metadata);
}

export async function refreshSession(rawRefreshToken, metadata = {}) {
  if (!rawRefreshToken) {
    return {
      ok: false,
      status: 401,
      error: "No se encontró el refresh token.",
    };
  }

  const tokenHash = hashToken(rawRefreshToken);
  const storedToken = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: userAuthInclude,
      },
    },
  });

  if (!storedToken) {
    return {
      ok: false,
      status: 401,
      error: "Refresh token inválido.",
    };
  }

  const now = new Date();

  if (storedToken.revokedAt) {
    // Detección de reutilización: revocar todas las sesiones activas del usuario
    await prisma.refreshToken.updateMany({
      where: { userId: storedToken.userId, revokedAt: null },
      data: { revokedAt: now },
    });
    return {
      ok: false,
      status: 401,
      error:
        "Refresh token ya revocado o reutilizado. Por seguridad se cerraron tus sesiones activas.",
    };
  }

  if (storedToken.expiresAt <= now) {
    await prisma.refreshToken.updateMany({
      where: { id: storedToken.id, revokedAt: null },
      data: { revokedAt: now },
    });
    return {
      ok: false,
      status: 401,
      error: "Refresh token expirado. Inicia sesión nuevamente.",
    };
  }

  if (!storedToken.user || !storedToken.user.activo) {
    await prisma.refreshToken.updateMany({
      where: { userId: storedToken.userId, revokedAt: null },
      data: { revokedAt: now },
    });
    return {
      ok: false,
      status: 401,
      error: "Usuario inactivo o no encontrado.",
    };
  }

  const newRefreshToken = generateRefreshToken();
  const newTokenHash = hashToken(newRefreshToken);
  const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_MAX_AGE_MS);

  const rotated = await prisma.$transaction(async (tx) => {
    const updated = await tx.refreshToken.updateMany({
      where: { id: storedToken.id, revokedAt: null },
      data: {
        revokedAt: now,
        replacedByTokenHash: newTokenHash,
      },
    });

    if (updated.count === 0) {
      await tx.refreshToken.updateMany({
        where: { userId: storedToken.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      return false;
    }

    await tx.refreshToken.create({
      data: {
        tokenHash: newTokenHash,
        userId: storedToken.userId,
        expiresAt: newExpiresAt,
        userAgent: metadata.userAgent
          ? String(metadata.userAgent).slice(0, 512)
          : null,
        ipAddress: metadata.ipAddress
          ? String(metadata.ipAddress).slice(0, 128)
          : null,
      },
    });

    return true;
  });

  if (!rotated) {
    return {
      ok: false,
      status: 401,
      error:
        "Refresh token ya utilizado. Inicia sesión nuevamente por seguridad.",
    };
  }

  const { accessToken, user: publicUser } = buildUserAndAccessToken(
    storedToken.user
  );

  return {
    ok: true,
    accessToken,
    refreshToken: newRefreshToken,
    user: publicUser,
  };
}

export async function revokeRefreshToken(rawRefreshToken) {
  if (!rawRefreshToken) {
    return;
  }
  const tokenHash = hashToken(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllUserRefreshTokens(userId) {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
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
