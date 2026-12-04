import prisma from "../../lib/prisma.js";
import { hashPassword } from "../auth/auth.service.js";

const publicUserSelect = {
  id: true,
  ci: true,
  email: true,
  name: true,
  telefono: true,
  esSuperAdmin: true,
  activo: true,
  createdAt: true,
};

export async function getAllUsers() {
  return prisma.user.findMany({
    select: publicUserSelect,
    orderBy: { id: "asc" },
  });
}

export async function getUserById(id) {
  return prisma.user.findUnique({
    where: { id },
    select: publicUserSelect,
  });
}

export async function createUser({
  ci,
  email,
  name,
  password,
  telefono,
  esSuperAdmin,
}) {
  const hashedPassword = await hashPassword(password);
  return prisma.user.create({
    data: {
      ci: ci ?? null,
      email,
      name,
      password: hashedPassword,
      telefono: telefono ?? null,
      esSuperAdmin: Boolean(esSuperAdmin),
    },
    select: publicUserSelect,
  });
}

export async function updateUser(id, data) {
  const payload = { ...data };
  if (payload.password) {
    payload.password = await hashPassword(payload.password);
  }
  return prisma.user.update({
    where: { id },
    data: payload,
    select: publicUserSelect,
  });
}

export async function deleteUser(id) {
  return prisma.user.delete({
    where: { id },
    select: publicUserSelect,
  });
}
