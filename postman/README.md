# Colecciones Modulares de Postman (`postman/`)

Las colecciones de Postman están divididas por módulo para reflejar exactamente la estructura de `src/modules/`:

- [`fraternidades_local.postman_environment.json`](./fraternidades_local.postman_environment.json): Entorno compartido con `{{base_url}}`, `{{jwt_token}}` y `{{fraternidad_id}}`.
- [`00_auth.postman_collection.json`](./00_auth.postman_collection.json): Health check, Bootstrap Super Admin, Login y Perfil (`GET /api/auth/me`).
- [`01_modulo1_admin.postman_collection.json`](./01_modulo1_admin.postman_collection.json): Módulo 1 (Catálogos, Planes, Onboarding de Fraternidad + Primer Presidente, Estados, Pagos de Plataforma y Auditoría).
- [`02_modulo2_usuarios.postman_collection.json`](./02_modulo2_usuarios.postman_collection.json): Módulo 2 (CRUD de Usuarios).

---

## Cómo importar todo de una vez en Postman

1. Abre **Postman** y haz clic en **Import**.
2. Selecciona o arrastra todos los archivos `.json` de la carpeta `postman/`.
3. En la esquina superior derecha de Postman, selecciona el entorno **"Fraternidades Bolivia - Local (JWT)"** (opcional, ya que el script de login también guarda `{{jwt_token}}` en Globals).
4. Ejecuta primero **`00 - Auth & Health (JWT)` $\rightarrow$ `1. Bootstrap Super Admin`** (o `2. Login`) y el token JWT quedará disponible automáticamente para todas las demás colecciones.
