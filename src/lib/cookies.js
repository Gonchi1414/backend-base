import { ACCESS_TOKEN_MAX_AGE_MS, REFRESH_TOKEN_MAX_AGE_MS } from "./jwt.js";

export const ACCESS_COOKIE_NAME =
  process.env.ACCESS_COOKIE_NAME || "access_token";
export const REFRESH_COOKIE_NAME =
  process.env.REFRESH_COOKIE_NAME || "refresh_token";

export const ACCESS_COOKIE_PATH = "/api";
export const REFRESH_COOKIE_PATH = "/api/auth";

function isProduction() {
  return process.env.NODE_ENV === "production";
}

function resolveSameSite() {
  const raw = (process.env.COOKIE_SAMESITE || "").trim().toLowerCase();
  if (raw === "none" || raw === "lax" || raw === "strict") {
    return raw;
  }
  // Distintos dominios en producción (SameSite=None) y Lax en desarrollo local
  return isProduction() ? "none" : "lax";
}

function resolveSecure(sameSite) {
  if (sameSite === "none") {
    if (process.env.COOKIE_SECURE === "false") {
      console.warn(
        "[Auth] COOKIE_SAMESITE=none requiere Secure=true. Se forzará Secure=true."
      );
    }
    return true;
  }

  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  return isProduction();
}

export function getBaseCookieOptions() {
  const sameSite = resolveSameSite();
  const secure = resolveSecure(sameSite);
  const options = {
    httpOnly: true,
    secure,
    sameSite,
  };

  const domain = (process.env.COOKIE_DOMAIN || "").trim();
  if (domain) {
    options.domain = domain;
  }

  return options;
}

export function getAccessCookieOptions() {
  return {
    ...getBaseCookieOptions(),
    path: ACCESS_COOKIE_PATH,
    maxAge: ACCESS_TOKEN_MAX_AGE_MS,
  };
}

export function getRefreshCookieOptions() {
  return {
    ...getBaseCookieOptions(),
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_TOKEN_MAX_AGE_MS,
  };
}

export function setAuthCookies(res, { accessToken, refreshToken }) {
  res.cookie(ACCESS_COOKIE_NAME, accessToken, getAccessCookieOptions());
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
}

export function clearAuthCookies(res) {
  const base = getBaseCookieOptions();
  res.clearCookie(ACCESS_COOKIE_NAME, {
    ...base,
    path: ACCESS_COOKIE_PATH,
  });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...base,
    path: REFRESH_COOKIE_PATH,
  });
}
