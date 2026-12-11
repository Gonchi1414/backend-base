# Arquitectura del Backend — Plataforma Multi-Tenant de Fraternidades Folklóricas

Este documento describe la arquitectura **actualmente implementada** del backend (Node.js + Express 5 + Prisma 7 + PostgreSQL en Neon + MCP), incluyendo los componentes activos, el flujo de seguridad con cookies `HttpOnly`, la integración con agentes de IA mediante MCP y el modelo de datos en 3FN.

---

## 1. Resumen y Stack Tecnológico

El backend sigue una arquitectura de **monolito modular en capas** con soporte **multi-tenant lógico** (aislamiento por `fraternidadId`), pensado para desplegarse en servicios PaaS como Render conectado a PostgreSQL serverless en Neon y consumido por un frontend desacoplado (por ejemplo, React/Vite en Vercel).

| Capa / Capacidad | Tecnología | Rol en la arquitectura |
| :--- | :--- | :--- |
| Runtime y módulos | **Node.js (ES Modules)** | `"type": "module"`, recarga local con `node --watch` |
| Framework HTTP | **Express 5.3** | Enrutamiento REST, middlewares globales y `trust proxy` |
| Base de datos y ORM | **Prisma 7.10** + `@prisma/adapter-pg` + **PostgreSQL (Neon)** | Esquema en 3FN, transacciones atómicas y cliente singleton |
| Autenticación | **JWT (`jsonwebtoken`)** + **Cookies `HttpOnly` (`cookie-parser`)** + **`bcryptjs`** | Access token corto (15 min) + Refresh token opaco rotativo en BD |
| Seguridad HTTP | **`cors`** + Guardia CSRF por `Origin` | Lista blanca estricta de orígenes (`credentials: true`, sin `*`) |
| Agentes IA (MCP) | **`@modelcontextprotocol/sdk`** + **`zod`** | Servidor MCP Streamable HTTP stateless en `POST /mcp` |

### Estado actual de implementación

- **Implementado y operativo:**
  - Infraestructura base, salud de BD (`GET /api/health`), CORS restringido y guardia CSRF.
  - Módulo **Auth** completo con cookies `HttpOnly`, access token de 15 min, rotación/revocación de `RefreshToken` en PostgreSQL y detección de reutilización.
  - **Módulo 1 — Administración Global (Super Admin):** casos de uso UC1 a UC9 (Super Admins, catálogos base, planes, onboarding atómico de fraternidades + primer presidente, pagos de plataforma, cambios de estado, auditoría y verificación de vencimientos).
  - **Módulo 2 (Base) — Usuarios:** CRUD base en `/api/users`.
  - **Servidor MCP:** 10 herramientas listas sobre `POST /mcp` reutilizando directamente la capa de servicios.
- **Preparado para próximos módulos (Módulos 2 a 6 multi-tenant):**
  - Middlewares `requireTenantAccess` (header `x-fraternidad-id` + verificación de membresía y estado `Activa`/`Gracia`) y `requireRole(...)` en `src/middlewares/auth.middleware.js`.
  - Tablas multi-tenant ya creadas en `prisma/schema.prisma`: `Rol`, `Bloque`, `Membresia`, `Gestion`, `Evento`, `Asistencia`, `Cuota`, `CargoMembresia` y `Pago`.

---

## 2. Vista General del Sistema (Contexto y Componentes)

```mermaid
flowchart LR
    subgraph Clientes["Clientes y Consumidores"]
        FE["Frontend Web (React / Vite) - credentials: include"]
        PM["Postman / Clientes HTTP - Cookie Jar"]
        AI["Clientes MCP / Agentes IA (VS Code, Cursor, Claude, Inspector)"]
    end

    subgraph Backend["Backend Express 5 (src/index.js)"]
        GW["Capa HTTP Global: trust proxy, CORS estricto, JSON, cookie-parser, Guardia CSRF"]

        subgraph REST["Módulos REST (/api/*)"]
            HEALTH["GET /api/health"]
            AUTH["Auth (/api/auth): login, refresh, logout, me"]
            ADMIN["Módulo 1 Admin (/api/admin): UC1 a UC9"]
            USERS["Módulo 2 Usuarios (/api/users): CRUD"]
        end

        subgraph MCPMOD["Módulo MCP (/mcp)"]
            MCPR["mcp.routes.js: verifyMcpApiKey + Streamable HTTP Stateless"]
            MCPS["mcp.server.js: 10 Tools validadas con Zod"]
        end

        subgraph SHARED["Núcleo Compartido (src/lib & middlewares)"]
            MW["auth.middleware.js: verifyToken, requireSuperAdmin, requireTenantAccess, requireRole"]
            SEC["jwt.js & cookies.js: JWT 15m, Refresh SHA-256, Cookies HttpOnly"]
            PRISMA["prisma.js: Singleton PrismaClient + PrismaPg"]
        end
    end

    subgraph DB["PostgreSQL Serverless (Neon)"]
        TB1["Tablas Globales y Auth: User, RefreshToken, Danza, Ciudad, Asociacion, Fraternidad, Plan, Suscripcion, PagoPlataforma, AuditoriaLog"]
        TB2["Tablas Multi-Tenant (3FN): Rol, Bloque, Membresia, Gestion, Evento, Asistencia, Cuota, CargoMembresia, Pago"]
    end

    FE -->|"HTTPS + Cookies HttpOnly"| GW
    PM -->|"HTTP + Cookies"| GW
    AI -->|"POST /mcp + x-api-key"| GW

    GW --> HEALTH
    GW --> AUTH
    GW --> ADMIN
    GW --> USERS
    GW --> MCPR

    AUTH --> SEC
    AUTH --> MW
    ADMIN --> MW
    USERS --> MW
    MCPR --> MCPS

    MCPS -->|"Reutiliza servicios"| ADMIN
    MCPS -->|"Reutiliza servicios"| USERS

    HEALTH --> PRISMA
    AUTH --> PRISMA
    ADMIN --> PRISMA
    USERS --> PRISMA
    MW --> PRISMA

    PRISMA --> TB1
    PRISMA --> TB2
```

---

## 3. Arquitectura en Capas y Estructura de Carpetas

Cada módulo REST separa responsabilidades en 3 archivos (`*.routes.js`, `*.controller.js`, `*.service.js`), lo que permite que el servidor **MCP** consuma directamente los **Services** sin duplicar lógica de negocio ni consultas Prisma.

```mermaid
flowchart TB
    REQ["Petición HTTP entrante"]
    GMW["Middlewares Globales (src/index.js): CORS, express.json, cookie-parser, CSRF Origin Guard"]
    ROUTE["Capa de Rutas (*.routes.js): Mapeo URL + Middlewares de acceso"]
    AUTHMW["Capa de Seguridad (auth.middleware.js): verifyToken / requireSuperAdmin / requireTenantAccess / requireRole"]
    CTRL["Capa de Controladores (*.controller.js): Validación de entrada, manejo de errores Prisma y respuesta HTTP"]
    MCP["Puente Alterno MCP (mcp.routes.js + mcp.server.js): Auth x-api-key + Validación Zod"]
    SVC["Capa de Servicios (*.service.js): Reglas de negocio, prisma.$transaction, auditoría y hashing"]
    ORM["Capa de Datos (src/lib/prisma.js): PrismaClient + PrismaPg Adapter"]
    PG["PostgreSQL en Neon"]

    REQ --> GMW
    GMW -->|"Rutas /api/*"| ROUTE
    GMW -->|"Ruta /mcp"| MCP
    ROUTE --> AUTHMW
    AUTHMW --> CTRL
    CTRL --> SVC
    MCP --> SVC
    SVC --> ORM
    ORM --> PG
```

### Estructura real del repositorio

```text
clase_2/
├── prisma/
│   └── schema.prisma                  # 17 modelos + 2 enums en PostgreSQL (3FN)
├── prisma7.config.js                  # Configuración de Prisma 7 (DATABASE_URL)
├── src/
│   ├── index.js                       # Entrypoint, trust proxy, CORS estricto, CSRF guard y montaje de rutas
│   ├── lib/
│   │   ├── prisma.js                  # Singleton PrismaClient con @prisma/adapter-pg
│   │   ├── jwt.js                     # Access JWT (15m), generador de refresh token y hash SHA-256
│   │   └── cookies.js                 # Flags HttpOnly/Secure/SameSite y helpers set/clear cookies
│   ├── middlewares/
│   │   └── auth.middleware.js         # verifyToken, requireSuperAdmin, requireTenantAccess, requireRole
│   └── modules/
│       ├── auth/                      # login, bootstrap-super-admin, refresh, logout, logout-all, me
│       ├── modulo1-admin/             # UC1..UC9 (Super Admins, catálogos, planes, onboarding, pagos, cron, auditoría)
│       ├── modulo2-usuarios/          # CRUD base de usuarios (/api/users)
│       └── mcp/                       # Transporte Streamable HTTP stateless + 10 tools MCP
├── postman/                           # Colecciones modulares actualizadas a Cookies HttpOnly y MCP
└── docs/
    ├── arq/                           # Documentación de arquitectura (este archivo)
    ├── auth/                          # Contrato backend-frontend y presentación JWT
    ├── modulo1/                       # Documentación y diagramas del Módulo 1
    └── MCP/                           # Guía de pruebas y configuración del servidor MCP
```

---

## 4. Pipeline de Seguridad, CORS y Cadena de Middlewares

El backend aplica controles diferenciados según el tipo de endpoint:

```mermaid
flowchart TD
    IN["Petición HTTP"] --> CORS["CORS: Lista blanca CORS_ORIGINS / FRONTEND_URL (credentials: true, sin *)"]
    CORS --> PARSE["express.json + cookie-parser"]
    PARSE --> SPLIT{"Prefijo de ruta"}

    SPLIT -->|"/api/health"| HOK["Controlador Health (SELECT 1 en Neon)"]

    SPLIT -->|"/api/*"| CSRF{"Método mutador (POST/PUT/PATCH/DELETE) con Origin no permitido?"}
    CSRF -->|"Sí"| E403["403 Forbidden: Origen bloqueado (CSRF)"]
    CSRF -->|"No"| API{"Módulo destino"}

    API -->|"/api/auth/login, bootstrap, refresh, logout"| AUTHPUB["Controlador Auth Público (gestiona cookies HttpOnly)"]
    API -->|"/api/auth/me, logout-all"| VT1["verifyToken: valida cookie access_token"] --> AUTHPRIV["Controlador Auth Protegido"]
    API -->|"/api/users/*"| VT2["verifyToken: valida cookie access_token"] --> USRCTRL["Controlador Usuarios"]
    API -->|"/api/admin/*"| VT3["verifyToken"] --> SA["requireSuperAdmin: verifica activo y esSuperAdmin en BD"] --> ADMCTRL["Controlador Módulo 1 Admin"]
    API -->|"Futuros módulos 2..6 multi-tenant"| VT4["verifyToken"] --> TEN["requireTenantAccess: x-fraternidad-id + membresía + estado Activa/Gracia"] --> RBAC["requireRole: Presidente / Tesorero / Guia / Fraterno"] --> FUT["Controlador Multi-Tenant"]

    SPLIT -->|"/mcp"| APIKEY{"verifyMcpApiKey (x-api-key con timingSafeEqual)"}
    APIKEY -->|"Inválida"| E401MCP["401 JSON-RPC Unauthorized"]
    APIKEY -->|"Válida"| METHOD{"Método HTTP"}
    METHOD -->|"POST"| MCPEXEC["StreamableHTTPServerTransport (stateless) -> McpServer"]
    METHOD -->|"GET / DELETE"| E405["405 Method Not Allowed"]
```

---

## 5. Flujo de Autenticación con Cookies `HttpOnly` y Rotación de Refresh Tokens

Ningún endpoint devuelve tokens en el cuerpo JSON. La sesión combina un **access token JWT corto (15 min)** y un **refresh token opaco (7 días)** persistido como hash SHA-256 en la tabla `RefreshToken` con **rotación atómica** y **detección de reutilización**.

```mermaid
sequenceDiagram
    actor User as Usuario / Frontend
    participant API as Backend (/api/auth)
    participant DB as PostgreSQL (Neon)

    Note over User,DB: 1. Inicio de sesión (POST /api/auth/login)
    User->>API: POST /api/auth/login (email, password, credentials: include)
    API->>DB: Busca User activo + Membresias y verifica bcrypt
    API->>DB: INSERT RefreshToken (tokenHash SHA-256, expiresAt +7d)
    API-->>User: 200 OK { user } + Set-Cookie access_token (15m, /api) y refresh_token (7d, /api/auth)

    Note over User,DB: 2. Acceso a recursos protegidos
    User->>API: GET /api/auth/me o /api/admin/* (envía cookie access_token)
    API->>API: verifyToken valida JWT y claim type=access
    API-->>User: 200 OK (datos solicitados)

    Note over User,DB: 3. Renovación cuando expira access_token (15 min)
    User->>API: GET /api/admin/* (access_token expirado)
    API-->>User: 401 Unauthorized
    User->>API: POST /api/auth/refresh (envía cookie refresh_token)
    API->>DB: Busca hash de refresh_token y verifica activo/no expirado
    API->>DB: Transacción: revoca token viejo (replacedByTokenHash) + crea nuevo RefreshToken
    API-->>User: 200 OK { user } + nuevas cookies access_token y refresh_token

    Note over User,DB: 4. Protección ante robo (detección de reutilización)
    User->>API: POST /api/auth/refresh (reutiliza un refresh_token ya revocado)
    API->>DB: UPDATE RefreshToken SET revokedAt = now WHERE userId = X
    API-->>User: 401 Unauthorized + clearAuthCookies (todas las sesiones revocadas)

    Note over User,DB: 5. Cierre de sesión (POST /api/auth/logout)
    User->>API: POST /api/auth/logout (envía cookie refresh_token)
    API->>DB: Marca RefreshToken como revokedAt = now
    API-->>User: 200 OK + clearAuthCookies (limpia access_token y refresh_token)
```

### Política de cookies según entorno (`src/lib/cookies.js`)

| Entorno | `HttpOnly` | `Secure` | `SameSite` | Uso típico |
| :--- | :---: | :---: | :--- | :--- |
| Desarrollo (`NODE_ENV=development`) | `true` | `false` | `Lax` | Pruebas en `http://localhost:3000` + `http://localhost:5173` / Postman |
| Producción cross-domain (`NODE_ENV=production`) | `true` | `true` | `None` | Frontend en Vercel + Backend en Render (valor por defecto) |
| Producción mismo dominio (override por `.env`) | `true` | `true` | `Lax` o `Strict` | Configurando `COOKIE_SAMESITE=lax` o `strict` |

> Si `COOKIE_SAMESITE=none`, el backend fuerza siempre `Secure=true` para cumplir con la política de los navegadores modernos.

---

## 6. Ciclo de Vida de Fraternidades y Suscripciones (Módulo 1 — SaaS)

El Módulo 1 administra las fraternidades como tenants y mantiene sincronizados `Fraternidad.estado` y `Suscripcion.estado`, registrando cada cambio en `AuditoriaLog`.

```mermaid
stateDiagram-v2
    [*] --> Activa: Onboarding atómico (POST /api/admin/fraternidades)
    [*] --> Pendiente: Alta inicial sin pago confirmado

    Pendiente --> Activa: Pago registrado (POST /api/admin/pagos-plataforma)
    Activa --> Gracia: Vence fechaVencimiento (Cron UC9 o PATCH estado)
    Gracia --> Activa: Pago registrado o reactivación
    Gracia --> Suspendida: Supera días de gracia (Cron UC9)
    Activa --> Suspendida: Suspensión manual (PATCH estado)
    Suspendida --> Activa: Pago registrado o reactivación manual
    Activa --> Baja: Baja definitiva (PATCH estado)
    Suspendida --> Baja: Baja definitiva (PATCH estado)
    Gracia --> Baja: Baja definitiva (PATCH estado)
```

### Operaciones atómicas destacadas del Módulo 1

- **Onboarding (`POST /api/admin/fraternidades`):** dentro de una sola `prisma.$transaction`, crea la `Fraternidad`, su `Suscripcion` inicial, siembra los 4 roles base (`Presidente`, `Tesorero`, `Guia`, `Fraterno`), busca o crea el `User` del primer presidente, crea su `Membresia` (`Activo Antiguo`) y registra la acción `CREAR_FRATERNIDAD` en `AuditoriaLog`. Luego encola la notificación de bienvenida de forma asíncrona (`setImmediate`).
- **Control de acceso por estado:** el middleware `requireTenantAccess` únicamente permite operar en una fraternidad si su estado es `Activa` o `Gracia`; en `Pendiente`, `Suspendida` o `Baja` bloquea la petición con `403`.

---

## 7. Modelo de Datos en PostgreSQL / Prisma (3FN)

El esquema de `prisma/schema.prisma` cuenta con **17 tablas** normalizadas en 3FN, organizadas en dos dominios: **Plataforma Global / Auth** (en uso activo) y **Operación Multi-Tenant por Fraternidad** (roles y membresías ya en uso; resto listo para Módulos 2–6).

### 7.1 Dominio Global, Autenticación y SaaS (Implementado)

```mermaid
erDiagram
    User ||--o{ RefreshToken : "mantiene sesiones"
    User ||--o{ PagoPlataforma : "registra como admin"
    User ||--o{ AuditoriaLog : "ejecuta acciones"

    Danza ||--o{ Fraternidad : "clasifica"
    Ciudad ||--o{ Asociacion : "agrupa"
    Ciudad ||--o{ Fraternidad : "ubica"
    Asociacion ||--o{ Fraternidad : "afilia (opcional)"

    Fraternidad ||--o{ Suscripcion : "contrata"
    Plan ||--o{ Suscripcion : "define limites"
    Suscripcion ||--o{ PagoPlataforma : "recibe pagos"

    User {
        int id PK
        string ci UK
        string email UK
        string name
        string password
        boolean esSuperAdmin
        boolean activo
    }

    RefreshToken {
        int id PK
        string tokenHash UK
        int userId FK
        datetime expiresAt
        datetime revokedAt
        string replacedByTokenHash
    }

    Fraternidad {
        int id PK
        string nombre
        string slug UK
        int danzaId FK
        int ciudadId FK
        int asociacionId FK
        enum estado
    }

    Plan {
        int id PK
        string nombre UK
        int limiteFraternos
        decimal precioMensual
        decimal precioAnual
    }

    Suscripcion {
        int id PK
        int fraternidadId FK
        int planId FK
        datetime fechaInicio
        datetime fechaVencimiento
        enum estado
    }

    PagoPlataforma {
        int id PK
        int suscripcionId FK
        decimal monto
        string metodoPago
        int registradoPor FK
    }

    AuditoriaLog {
        int id PK
        int usuarioId FK
        string accion
        string entidadAfectada
        int entidadId
        json detalleCambio
    }
```

### 7.2 Dominio Multi-Tenant de Fraternidades (Base activa + Tablas listas para Módulos 2–6)

```mermaid
erDiagram
    Fraternidad ||--o{ Rol : "define roles"
    Fraternidad ||--o{ Bloque : "organiza bloques"
    Fraternidad ||--o{ Membresia : "tiene miembros"
    Fraternidad ||--o{ Gestion : "planifica gestiones"

    User ||--o{ Membresia : "pertenece a"
    Rol ||--o{ Membresia : "asigna permisos"
    Bloque ||--o{ Membresia : "agrupa (opcional)"

    Gestion ||--o{ Evento : "programa"
    Gestion ||--o{ Cuota : "establece"

    Evento ||--o{ Asistencia : "controla"
    Membresia ||--o{ Asistencia : "registra"

    Membresia ||--o{ CargoMembresia : "adeuda"
    Cuota ||--o{ CargoMembresia : "genera cargo"
    Asistencia ||--o{ CargoMembresia : "genera multa"
    CargoMembresia ||--o{ Pago : "se salda con"

    Rol {
        int id PK
        int fraternidadId FK
        string nombre
        json permisos
    }

    Membresia {
        int id PK
        int usuarioId FK
        int fraternidadId FK
        int rolId FK
        int bloqueId FK
        string estado
        string codigoQr UK
    }

    Gestion {
        int id PK
        int fraternidadId FK
        int anio
        string titulo
        boolean activa
    }

    Evento {
        int id PK
        int gestionId FK
        string titulo
        string tipo
        datetime fechaHora
        decimal montoMultaFalta
    }

    Cuota {
        int id PK
        int gestionId FK
        string concepto
        decimal montoBase
        datetime fechaLimite
    }

    CargoMembresia {
        int id PK
        int membresiaId FK
        int cuotaId FK
        int asistenciaId FK
        decimal montoTotal
        string estado
    }

    Pago {
        int id PK
        int cargoMembresiaId FK
        decimal montoPagado
        string metodo
        string estado
    }
```

---

## 8. Arquitectura del Servidor MCP (`/mcp`)

El proyecto expone un servidor **Model Context Protocol** usando transporte **Streamable HTTP en modo stateless** (`sessionIdGenerator: undefined`), lo cual permite desplegarlo en infraestructura sin estado compartido (como Render) y conectar agentes de IA sin reescribir la lógica de negocio.

```mermaid
flowchart LR
    CLIENT["Agente IA / MCP Inspector"] -->|"POST /mcp + header x-api-key"| GUARD["verifyMcpApiKey (crypto.timingSafeEqual)"]
    GUARD --> TRANS["StreamableHTTPServerTransport (instancia por petición, stateless)"]
    TRANS --> SRV["createMcpServer (fraternidades-mcp-server v1.0.0)"]

    SRV --> ZOD["Validación de argumentos con Zod"]

    ZOD --> T1["7 Tools de Plataforma: listar_fraternidades, obtener_fraternidad, listar_catalogos, listar_planes, crear_danza, cambiar_estado_fraternidad, consultar_auditoria"]
    ZOD --> T2["3 Tools de Usuarios: listar_usuarios, obtener_usuario, crear_usuario"]

    T1 --> ASVC["admin.service.js"]
    T2 --> USVC["user.service.js"]

    ASVC --> DB["Prisma -> PostgreSQL (Neon)"]
    USVC --> DB
```

---

## 9. Inventario de Endpoints Activos

### Salud y Autenticación (`/api/health`, `/api/auth`)

| Método | Ruta | Autenticación | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Pública | Verifica estado del servidor y conexión a Neon (`SELECT 1`) |
| `POST` | `/api/auth/bootstrap-super-admin` | Pública | Crea/actualiza Super Admin inicial y emite cookies `HttpOnly` |
| `POST` | `/api/auth/login` | Pública | Valida credenciales, responde `{ user }` y establece cookies `HttpOnly` |
| `POST` | `/api/auth/refresh` | Cookie `refresh_token` | Rota `refresh_token` en transacción atómica y renueva `access_token` |
| `POST` | `/api/auth/logout` | Cookie `refresh_token` (opcional) | Revoca el `refresh_token` actual en BD y limpia ambas cookies |
| `POST` | `/api/auth/logout-all` | Cookie `access_token` | Revoca todas las sesiones activas del usuario y limpia cookies |
| `GET` | `/api/auth/me` | Cookie `access_token` | Devuelve perfil autenticado y membresías detalladas |

### Módulo 1 — Administración Global (`/api/admin`, requiere `verifyToken` + `requireSuperAdmin`)

| Caso de Uso | Rutas |
| :--- | :--- |
| **UC1 — Super Admins** | `GET /super-admins`, `POST /super-admins`, `PATCH /super-admins/:id` |
| **UC2 — Catálogos Base** | `GET /catalogos`, `POST/PUT /catalogos/danzas`, `POST/PUT /catalogos/ciudades`, `POST/PUT /catalogos/asociaciones` |
| **UC3 & UC4 — Fraternidades y Onboarding** | `GET /fraternidades`, `GET /fraternidades/:id`, `POST /fraternidades`, `PUT /fraternidades/:id` |
| **UC5 — Planes y Precios** | `GET /planes`, `POST /planes`, `PUT /planes/:id` |
| **UC6 — Pagos de Plataforma** | `GET /pagos-plataforma`, `POST /pagos-plataforma` |
| **UC7 — Ciclo de Vida / Estados** | `PATCH /fraternidades/:id/estado` |
| **UC8 — Auditoría** | `GET /auditoria` (filtros: `accion`, `entidadAfectada`, `limit`) |
| **UC9 — Vencimientos (Cron)** | `POST /suscripciones/verificar-vencimientos` |

### Módulo 2 Base — Usuarios (`/api/users`, requiere `verifyToken`) y MCP (`/mcp`)

| Módulo | Rutas | Seguridad |
| :--- | :--- | :--- |
| **Usuarios** | `GET /api/users`, `GET /api/users/:id`, `POST /api/users`, `PUT /api/users/:id`, `DELETE /api/users/:id` | Cookie `access_token` |
| **Servidor MCP** | `POST /mcp` (`GET` y `DELETE` devuelven `405`) | Header `x-api-key` (`MCP_API_KEY`) |
