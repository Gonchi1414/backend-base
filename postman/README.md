# Colecciones Modulares de Postman (`postman/`)

Las colecciones de Postman están divididas por módulo para reflejar exactamente la estructura de `src/modules/`:

- [`fraternidades_local.postman_environment.json`](./fraternidades_local.postman_environment.json): Entorno compartido con `{{base_url}}`, `{{jwt_token}}`, `{{fraternidad_id}}`, `{{user_id}}` y `{{mcp_api_key}}`.
- [`00_auth.postman_collection.json`](./00_auth.postman_collection.json): Health check, Bootstrap Super Admin, Login y Perfil (`GET /api/auth/me`).
- [`01_modulo1_admin.postman_collection.json`](./01_modulo1_admin.postman_collection.json): Módulo 1 (Catálogos, Planes, Onboarding de Fraternidad + Primer Presidente, Estados, Pagos de Plataforma y Auditoría).
- [`02_modulo2_usuarios.postman_collection.json`](./02_modulo2_usuarios.postman_collection.json): Módulo 2 (CRUD de Usuarios).
- [`03_mcp.postman_collection.json`](./03_mcp.postman_collection.json): Servidor MCP (`POST /mcp` Streamable HTTP stateless: handshake `initialize`, `tools/list`, pruebas de seguridad y las 10 tools de Admin y Usuarios).

---

## Cómo importar todo de una vez en Postman

1. Abre **Postman** y haz clic en **Import**.
2. Selecciona o arrastra todos los archivos `.json` de la carpeta `postman/`.
3. En la esquina superior derecha de Postman, selecciona el entorno **"Fraternidades Bolivia - Local (JWT)"** (opcional, ya que el script de login también guarda `{{jwt_token}}` en Globals).
4. Ejecuta primero **`00 - Auth & Health (JWT)` $\rightarrow$ `1. Bootstrap Super Admin`** (o `2. Login`) y el token JWT quedará disponible automáticamente para todas las demás colecciones.
5. Para probar el servidor MCP (`03 - Servidor MCP`), pega el valor de tu `MCP_API_KEY` (el mismo de tu `.env` o Render) en la variable **`mcp_api_key`** del entorno en Postman y ejecuta **`0. Protocolo y Seguridad` $\rightarrow$ `1. Initialize (Handshake MCP)`** o **`2. Listar Tools Disponibles`**.
