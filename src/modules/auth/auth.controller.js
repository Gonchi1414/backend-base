import * as authService from "./auth.service.js";

export async function login(req, res) {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    return res.status(400).json({
      error: "Debes enviar email y password.",
    });
  }

  try {
    const authData = await authService.loginUser({ email, password });
    if (!authData) {
      return res.status(401).json({
        error: "Credenciales inválidas o usuario inactivo.",
      });
    }
    return res.json(authData);
  } catch (error) {
    console.error("Error en login:", error);
    return res.status(500).json({ error: "Error interno al iniciar sesión." });
  }
}

export async function bootstrapSuperAdmin(req, res) {
  const { ci, email, name, password, telefono } = req.body ?? {};
  if (!email || !name || !password) {
    return res.status(400).json({
      error: "Los campos email, name y password son obligatorios.",
    });
  }

  try {
    const authData = await authService.bootstrapSuperAdmin({
      ci,
      email,
      name,
      password,
      telefono,
    });
    return res.status(201).json({
      message: "Super Admin configurado y autenticado correctamente.",
      ...authData,
    });
  } catch (error) {
    if (error?.code === "P2002") {
      return res.status(409).json({
        error: "El CI o email ya pertenece a otro registro.",
      });
    }
    console.error("Error en bootstrapSuperAdmin:", error);
    return res
      .status(500)
      .json({ error: "Error interno al configurar Super Admin." });
  }
}

export async function me(req, res) {
  try {
    const profile = await authService.getAuthenticatedProfile(req.user.id);
    if (!profile) {
      return res.status(404).json({ error: "Usuario no encontrado." });
    }
    return res.json(profile);
  } catch (error) {
    console.error("Error en me:", error);
    return res.status(500).json({ error: "Error al obtener perfil." });
  }
}
