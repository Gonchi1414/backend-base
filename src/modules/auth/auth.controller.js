import * as authService from "./auth.service.js";
import {
  REFRESH_COOKIE_NAME,
  setAuthCookies,
  clearAuthCookies,
} from "../../lib/cookies.js";

function extractSessionMetadata(req) {
  return {
    userAgent: req.get("user-agent") || null,
    ipAddress: req.ip || null,
  };
}

export async function login(req, res) {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    return res.status(400).json({
      error: "Debes enviar email y password.",
    });
  }

  try {
    const authData = await authService.loginUser(
      { email, password },
      extractSessionMetadata(req)
    );
    if (!authData) {
      return res.status(401).json({
        error: "Credenciales inválidas o usuario inactivo.",
      });
    }

    setAuthCookies(res, {
      accessToken: authData.accessToken,
      refreshToken: authData.refreshToken,
    });

    return res.json({ user: authData.user });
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
    const authData = await authService.bootstrapSuperAdmin(
      {
        ci,
        email,
        name,
        password,
        telefono,
      },
      extractSessionMetadata(req)
    );

    setAuthCookies(res, {
      accessToken: authData.accessToken,
      refreshToken: authData.refreshToken,
    });

    return res.status(201).json({
      message: "Super Admin configurado y autenticado correctamente.",
      user: authData.user,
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

export async function refresh(req, res) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const result = await authService.refreshSession(
      rawRefreshToken,
      extractSessionMetadata(req)
    );

    if (!result.ok) {
      clearAuthCookies(res);
      return res.status(result.status).json({ error: result.error });
    }

    setAuthCookies(res, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });

    return res.json({ user: result.user });
  } catch (error) {
    console.error("Error en refresh:", error);
    return res.status(500).json({ error: "Error interno al renovar la sesión." });
  }
}

export async function logout(req, res) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    await authService.revokeRefreshToken(rawRefreshToken);
    clearAuthCookies(res);
    return res.json({ message: "Sesión cerrada correctamente." });
  } catch (error) {
    clearAuthCookies(res);
    console.error("Error en logout:", error);
    return res.status(500).json({ error: "Error interno al cerrar sesión." });
  }
}

export async function logoutAll(req, res) {
  try {
    await authService.revokeAllUserRefreshTokens(req.user.id);
    clearAuthCookies(res);
    return res.json({
      message: "Todas las sesiones fueron cerradas correctamente.",
    });
  } catch (error) {
    clearAuthCookies(res);
    console.error("Error en logoutAll:", error);
    return res
      .status(500)
      .json({ error: "Error interno al cerrar todas las sesiones." });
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
