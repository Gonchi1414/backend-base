# Contrato de Autenticación (Cookies `HttpOnly`) — Backend → Frontend

Este documento responde los 4 puntos técnicos necesarios para integrar el frontend con el flujo real implementado en el backend (`src/index.js`, `src/lib/cookies.js`, `src/lib/jwt.js`, `src/middlewares/auth.middleware.js` y `src/modules/auth/*`).

---

## 1. Modalidad de tokens

- **Ambos tokens van en cookies `HttpOnly`**: el frontend **nunca** recibe, lee ni almacena tokens (ni en `localStorage`, ni en `sessionStorage`, ni en memoria RAM).
- El backend autentica las rutas protegidas **exclusivamente** leyendo la cookie `access_token` (`req.cookies.access_token`). Ya **no** acepta `Authorization: Bearer <token>`.
- Detalle de las cookies emitidas por el backend:

| Cookie | Tipo | Duración por defecto | `Path` | Atributos |
| :--- | :--- | :--- | :--- | :--- |
| `access_token` | JWT firmado (`type: "access"`) | `15m` (`JWT_ACCESS_EXPIRES_IN`) | `/api` | `HttpOnly` + `SameSite`/`Secure` según entorno |
| `refresh_token` | Token opaco aleatorio (48 bytes hex, almacenado como hash SHA-256 en PostgreSQL) | `7d` (`REFRESH_TOKEN_EXPIRES_DAYS`) | `/api/auth` | `HttpOnly` + `SameSite`/`Secure` según entorno |

- Todas las peticiones desde el frontend deben enviarse con **`credentials: 'include'`** (en `fetch`) o **`withCredentials: true`** (en `axios`).

---

## 2. Rutas y respuestas exactas

### `POST /api/auth/login`
- **Request (`Content-Type: application/json`, `credentials: 'include'`):**
  ```json
  {
    "email": "usuario@fraternidades.bo",
    "password": "TuPassword2026*"
  }
  ```
- **Response `200 OK`:** devuelve `{ "user": { ... } }` **sin** `token`, `accessToken` ni `refreshToken`. Establece las cookies `access_token` y `refresh_token`.
- **Errores:** `400` (faltan `email` o `password`), `401` (credenciales inválidas o usuario inactivo).

### Rehidratar sesión al recargar (F5): `GET /api/auth/me`
- **Ruta correcta:** **`GET /api/auth/me`** (con `credentials: 'include'`).
  > **Importante:** NO existe `GET /api/users/perfil`. Llamar a `/api/users/perfil` coincide con `GET /api/users/:id` y devuelve `400 { "error": "ID de usuario inválido." }`.
- **Response `200 OK`:** devuelve el objeto de usuario **directamente en la raíz** (NO envuelto en `{ user }`) y con `membresias` en formato **anidado** (ver Sección 3 para el JSON exacto y la diferencia respecto a `/login` y `/refresh`).
- **Errores:** `401` si no hay cookie `access_token` válida o si expiró (en ese caso, el interceptor HTTP puede intentar `POST /api/auth/refresh` y reintentar `GET /api/auth/me`).

### Renovar sesión: `POST /api/auth/refresh`
- **Request:** sin body obligatorio, solo `credentials: 'include'` (el navegador envía automáticamente la cookie `refresh_token` cuyo `Path` es `/api/auth`).
- **Response `200 OK`:** devuelve `{ "user": { ... } }` (mismo formato que `POST /api/auth/login`, sin tokens en el JSON) y emite nuevas cookies `access_token` (15 min) y `refresh_token` (rotado).
- **Rotación estricta y detección de reutilización (crítico para el frontend):**
  - Cada llamada válida a `POST /api/auth/refresh` **invalida inmediatamente** el `refresh_token` anterior y genera uno nuevo en una transacción atómica en PostgreSQL.
  - Si llegan **dos peticiones simultáneas** a `/api/auth/refresh` con el mismo `refresh_token`, la segunda dispara la detección de reutilización, responde `401`, limpia cookies y **revoca todas las sesiones activas del usuario**.
  - Por eso el **lock / promesa compartida de refresh único** en `clienteHttp.ts` (encolar los `401` concurrentes mientras un solo refresh está en vuelo) es **obligatorio**.
- **Errores:** `401` (cookie ausente, token inválido/expirado/revocado o usuario inactivo). En `401`, el backend limpia automáticamente ambas cookies.

### Cerrar sesión: `POST /api/auth/logout`
- **Request:** sin body obligatorio, con `credentials: 'include'`.
- **Comportamiento:** revoca el `refresh_token` actual en PostgreSQL y limpia tanto `access_token` (`Path=/api`) como `refresh_token` (`Path=/api/auth`). Funciona aunque el `access_token` de 15 min ya haya expirado.
- **Response `200 OK`:**
  ```json
  {
    "message": "Sesión cerrada correctamente."
  }
  ```

### *(Opcional disponible)* Cerrar todas las sesiones: `POST /api/auth/logout-all`
- Requiere cookie `access_token` válida (`verifyToken`).
- Revoca todos los `refresh_token` activos del usuario en base de datos y limpia las cookies del navegador actual.
- **Response `200 OK`:** `{ "message": "Todas las sesiones fueron cerradas correctamente." }`.

---

## 3. Estructura exacta de `user` y `user.membresias`

### Roles base creados por el backend
- **Plataforma:** `esSuperAdmin: true` (normalmente con `membresias: []`).
- **Por fraternidad (tenant):** al crear una fraternidad, el backend siembra exactamente estos 4 nombres de rol (respetando mayúsculas/minúsculas y **sin tilde** en `"Guia"`):
  - `"Presidente"` → `permisos: { "all": true }` (equivale a `ADMIN_FRATERNIDAD`)
  - `"Tesorero"` → `permisos: { "finanzas": true }`
  - `"Guia"` → `permisos: { "asistencia": true }`
  - `"Fraterno"` → `permisos: { "perfil": true }` (equivale a `FRATERNO`)

> **Nota sobre dos formatos de `membresias`:**
> - `POST /api/auth/login` y `POST /api/auth/refresh` devuelven `{ user }` con `membresias` **aplanadas** (`fraternidadSlug`, `rol` como string).
> - `GET /api/auth/me` devuelve el usuario **sin envolver** (en la raíz) y con `membresias` **anidadas** (`fraternidad.slug`, `rol.nombre`).
>
> El mapper del frontend en `auth.service.ts` debe normalizar ambos formatos (o leer `m.fraternidadSlug ?? m.fraternidad?.slug` y `typeof m.rol === 'string' ? m.rol : m.rol?.nombre`).

### A. Ejemplos de `POST /api/auth/login` y `POST /api/auth/refresh` (`200 OK`)

**1) SuperAdmin:**
```json
{
  "user": {
    "id": 1,
    "ci": "4589123-LP",
    "email": "superadmin@fraternidades.bo",
    "name": "Administrador Global",
    "telefono": "+59170012345",
    "esSuperAdmin": true,
    "activo": true,
    "membresias": []
  }
}
```

**2) Admin de Fraternidad (`Presidente`):**
```json
{
  "user": {
    "id": 2,
    "ci": "6789012-LP",
    "email": "presidente@morenadacentral.bo",
    "name": "Carlos Mamani",
    "telefono": "+59171234567",
    "esSuperAdmin": false,
    "activo": true,
    "membresias": [
      {
        "membresiaId": 1,
        "fraternidadId": 1,
        "fraternidadNombre": "Morenada Central",
        "fraternidadSlug": "morenada-central",
        "rol": "Presidente",
        "permisos": { "all": true },
        "estadoMembresia": "Activo Antiguo"
      }
    ]
  }
}
```

**3) Fraterno (`Fraterno`):**
```json
{
  "user": {
    "id": 3,
    "ci": "8123456-CB",
    "email": "fraterno@morenadacentral.bo",
    "name": "María Quispe",
    "telefono": "+59176543210",
    "esSuperAdmin": false,
    "activo": true,
    "membresias": [
      {
        "membresiaId": 2,
        "fraternidadId": 1,
        "fraternidadNombre": "Morenada Central",
        "fraternidadSlug": "morenada-central",
        "rol": "Fraterno",
        "permisos": { "perfil": true },
        "estadoMembresia": "Activo Nuevo"
      }
    ]
  }
}
```

### B. Ejemplo de `GET /api/auth/me` (`200 OK`)

```json
{
  "id": 2,
  "ci": "6789012-LP",
  "email": "presidente@morenadacentral.bo",
  "name": "Carlos Mamani",
  "telefono": "+59171234567",
  "esSuperAdmin": false,
  "activo": true,
  "createdAt": "2026-12-10T18:30:00.000Z",
  "membresias": [
    {
      "id": 1,
      "estado": "Activo Antiguo",
      "fechaIngreso": "2026-12-10T18:30:00.000Z",
      "fraternidad": {
        "id": 1,
        "nombre": "Morenada Central",
        "slug": "morenada-central",
        "estado": "Activa"
      },
      "rol": {
        "id": 1,
        "nombre": "Presidente",
        "permisos": { "all": true }
      }
    }
  ]
}
```

> **Header multi-tenant:** para endpoints con contexto de fraternidad (Módulos 2–6), el backend espera el header `x-fraternidad-id: <fraternidadId>` (ya permitido en CORS).

---

## 4. CORS, flags de cookies y pruebas `http://localhost:5173` → Render

- **CORS (`src/index.js`):**
  - `Access-Control-Allow-Origin` restringido a la lista blanca exacta definida en `CORS_ORIGINS` (y/o `FRONTEND_URL`). El comodín `*` es ignorado explícitamente.
  - `Access-Control-Allow-Credentials: true` habilitado.
  - `allowedHeaders`: `Content-Type`, `x-fraternidad-id`, `x-api-key`, `mcp-session-id`, `mcp-protocol-version`.
  - **Guardia CSRF en `/api`:** cualquier mutación (`POST`, `PUT`, `PATCH`, `DELETE`) cuyo header `Origin` no esté en `CORS_ORIGINS` es rechazada con `403`.
- **Proxy inverso en Render:** `app.set("trust proxy", 1)` **ya está configurado** en `src/index.js`.
- **Flags de cookies (`src/lib/cookies.js`):**
  - **En producción (`NODE_ENV=production` en Render):** `HttpOnly; Secure; SameSite=None` por defecto (sobrescribible con `COOKIE_SAMESITE` y `COOKIE_SECURE`).
  - **En local (`NODE_ENV=development`):** `HttpOnly; SameSite=Lax` (sin `Secure`, para `http://localhost:3000`).
  - **`Partitioned` (CHIPS):** actualmente el backend **no** agrega el atributo `Partitioned`. Si al probar desde `http://localhost:5173` contra `https://<backend>.onrender.com` un navegador con bloqueo estricto de cookies de terceros (Safari, Brave o Chrome incógnito) bloquea las cookies cross-site:
    1. En desarrollo local, usar el proxy `/api` en `vite.config.ts` (convierte las llamadas en same-origin desde `localhost:5173`).
    2. Si en producción también se requiere CHIPS, el backend usa Express 5 y se puede activar `partitioned: true` en `src/lib/cookies.js`.
- **Variables recomendadas en Render para probar desde `localhost:5173` + dominio productivo:**
  ```env
  NODE_ENV=production
  CORS_ORIGINS=https://tu-frontend.vercel.app,http://localhost:5173
  JWT_ACCESS_EXPIRES_IN=15m
  REFRESH_TOKEN_EXPIRES_DAYS=7
  ```
  *(Quitar `http://localhost:5173` de `CORS_ORIGINS` en producción cuando terminen las pruebas locales.)*
