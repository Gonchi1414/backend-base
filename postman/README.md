# Colecciones Modulares de Postman (`postman/`)

Las colecciones de Postman están divididas por módulo para reflejar exactamente la estructura de `src/modules/`:

- [`fraternidades_local.postman_environment.json`](./fraternidades_local.postman_environment.json): Entorno compartido con `{{base_url}}`, `{{fraternidad_id}}`, `{{user_id}}` y `{{mcp_api_key}}`.
- [`00_auth.postman_collection.json`](./00_auth.postman_collection.json): Health check, Bootstrap Super Admin, Login (establece cookies `HttpOnly`), Perfil (`GET /api/auth/me`), Refresh (`POST /api/auth/refresh`), Logout (`POST /api/auth/logout`) y Logout global (`POST /api/auth/logout-all`).
- [`01_modulo1_admin.postman_collection.json`](./01_modulo1_admin.postman_collection.json): Módulo 1 (Catálogos, Planes, Onboarding de Fraternidad + Primer Presidente, Estados, Pagos de Plataforma y Auditoría).
- [`02_modulo2_usuarios.postman_collection.json`](./02_modulo2_usuarios.postman_collection.json): Módulo 2 (CRUD de Usuarios).
- [`03_mcp.postman_collection.json`](./03_mcp.postman_collection.json): Servidor MCP (`POST /mcp` Streamable HTTP stateless: handshake `initialize`, `tools/list`, pruebas de seguridad y las 10 tools de Admin y Usuarios).

---

## Cómo importar todo de una vez en Postman

1. Abre **Postman** y haz clic en **Import**.
2. Selecciona o arrastra todos los archivos `.json` de la carpeta `postman/`.
3. En la esquina superior derecha de Postman, selecciona el entorno **"Fraternidades Bolivia - Local (Cookies HttpOnly)"**.
4. Ejecuta primero **`00 - Auth & Health (Cookies HttpOnly)` → `1. Bootstrap Super Admin`** (o `2. Login`). El backend ya no devuelve el token en el JSON, sino mediante cookies `HttpOnly` (`access_token` de 15 min y `refresh_token` rotativo), que Postman guarda y envía automáticamente en las siguientes peticiones.
5. Cuando el `access_token` expire tras 15 minutos, ejecuta **`4. Renovar Sesión / Rotar Tokens (POST /api/auth/refresh)`**. Para cerrar y revocar la sesión en base de datos, ejecuta **`5. Cerrar Sesión Actual (POST /api/auth/logout)`**.
6. Para probar el servidor MCP (`03 - Servidor MCP`), pega el valor de tu `MCP_API_KEY` (el mismo de tu `.env` o Render) en la variable **`mcp_api_key`** del entorno en Postman y ejecuta **`0. Protocolo y Seguridad` → `1. Initialize (Handshake MCP)`** o **`2. Listar Tools Disponibles`**.
