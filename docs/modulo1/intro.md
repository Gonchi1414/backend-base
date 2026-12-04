# Introducción al Módulo 1 (Super Admin) y Autenticación JWT (3FN)

Para documentar y diseñar correctamente el **Módulo 1 (Administración Global / Super Admin)** junto con la **Autenticación JWT Multi-Tenant**, el módulo se estructura en **5 diagramas clave** alineados con una base de datos normalizada en **Tercera Forma Normal (3FN)**:

### 1. Diagrama de Casos de Uso (Auth JWT + UC1 a UC9)

Define el alcance exacto de la autenticación con **JWT** y las operaciones del **Super Admin** y del sistema (*Cron Jobs*):

* **Autenticación JWT (`/api/auth`):** Bootstrap del primer Super Admin, inicio de sesión con emisión de JWT (incluyendo membresías y roles por fraternidad) y consulta de perfil autenticado (`/api/auth/me`).
* **Administración Global (`/api/admin`):**
  * `UC1`: Gestión de Super Admins (alta, baja y auditoría).
  * `UC2`: Gestión de catálogos base normalizados en 3FN (`DANZA`, `CIUDAD`, `ASOCIACION`).
  * `UC3` y `UC4`: Registro/edición de fraternidades y onboarding atómico del primer Presidente con sembrado de roles base.
  * `UC5`: Gestión de planes y precios.
  * `UC6`: Registro de pagos de suscripción a la plataforma.
  * `UC7`: Suspensión y reactivación de fraternidades.
  * `UC8`: Consulta de logs de auditoría.
  * `UC9`: Verificación automática de vencimiento de suscripciones (`Activa` $\rightarrow$ `Gracia` $\rightarrow$ `Suspendida`).

### 2. Diagrama Entidad-Relación (DER en 3FN) específico de Auth + Módulo 1

Expande el DER general cumpliendo estrictamente la **Tercera Forma Normal (3FN)**:

* **Tablas globales y de catálogos (3FN):** `USUARIO` (con `es_super_admin` y `password_hash` en bcrypt), `DANZA`, `CIUDAD`, `ASOCIACION` (vinculada a `CIUDAD`), `FRATERNIDAD` (vinculada por FKs a los catálogos), `PLAN`, `SUSCRIPCION`, `PAGO_PLATAFORMA` y `AUDITORIA_LOG`.
* **Tablas de conexión Multi-Tenant / RBAC (3FN):** `ROL` (por fraternidad) y `MEMBRESIA` (tabla intermedia $N:M$ entre `USUARIO`, `FRATERNIDAD` y `ROL`), indispensables para el onboarding del primer Presidente y para construir el token JWT con sus roles activos.

### 3. Diagrama de Secuencia (Autenticación JWT + Flujo de Onboarding)

Muestra el flujo completo en dos fases:

1. **Fase 1 (Login JWT):** El Super Admin se autentica en `POST /api/auth/login`, se valida su hash `bcrypt` y recibe un token JWT firmado (`Authorization: Bearer <token>`).
2. **Fase 2 (Transacción Atómica de Onboarding):**
   * Los middlewares `verifyToken` y `requireSuperAdmin` validan el JWT y los permisos en BD.
   * Dentro de `prisma.$transaction`, el backend crea la `FRATERNIDAD`, crea su `SUSCRIPCION`, siembra los 4 `ROL` base del tenant (`Presidente`, `Tesorero`, `Guia`, `Fraterno`), crea/vincula el `USUARIO` del Presidente, registra su `MEMBRESIA` y guarda la bitácora en `AUDITORIA_LOG`.
   * Finalmente, encola de forma asíncrona la invitación por Email/WhatsApp con el enlace de activación.

### 4. Diagrama de Estados (Ciclo de Vida de la Suscripción)

Gobierna tanto el verificador de vencimientos (`UC9`) como el middleware `requireTenantAccess` que bloquea con `HTTP 403 Forbidden` a una fraternidad suspendida:

```mermaid
stateDiagram-v2
    [*] --> Pendiente : Super Admin registra fraternidad
    Pendiente --> Activa : Onboarding / Primer pago confirmado (UC4 / UC6)
    Activa --> Gracia : Vence fecha_vencimiento (Cron Job UC9)
    Gracia --> Activa : Pago renovado (UC6)
    Gracia --> Suspendida : Fin de días de gracia (Cron Job UC9 - bloqueo HTTP 403)
    Activa --> Suspendida : Suspensión manual por Super Admin (UC7)
    Suspendida --> Activa : Regularización de pago / Reactivación (UC6 / UC7)
    Suspendida --> Baja : Cierre de cuenta / Inactividad prolongada (UC7)
    Baja --> [*]
```

### 5. Diagrama de Componentes (Arquitectura Modular + Guardias JWT)

Representa cómo interactúan las colecciones de Postman y clientes con la cadena de 4 middlewares JWT (`verifyToken`, `requireSuperAdmin`, `requireTenantAccess`, `requireRole`), los módulos en `src/modules/` y las tablas en 3FN en PostgreSQL (Neon).
