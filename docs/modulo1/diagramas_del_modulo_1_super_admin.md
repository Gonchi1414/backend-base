# Documentación Técnica y Diagramas - Módulo 1: Administración Global y Autenticación JWT

Este documento detalla la arquitectura y el diseño técnico en **Tercera Forma Normal (3FN)** del **Módulo 1 (Super Admin)** junto con el **Módulo Transversal de Autenticación JWT (`src/modules/auth/`)**, encargados de la seguridad de acceso, el aprovisionamiento de fraternidades (*tenants*), los planes de suscripción y el aislamiento de datos.

---

## 1. Diagrama de Casos de Uso (Auth JWT + Módulo 1)

Define las interacciones de autenticación con **JWT** (`Login`, `Bootstrap Super Admin`, `Perfil y Roles`), las operaciones exclusivas del **Super Admin** (`UC1` a `UC8`) y el proceso automatizado de vencimientos (*Cron Job* `UC9`).

```mermaid
flowchart LR
    USER(["👤 Usuario / Presidente / Fraterno"])
    SA(["🛡️ Super Admin"])
    CRON(["⚙️ Sistema / Cron Job"])

    subgraph AuthMod ["Módulo Transversal: Autenticación JWT (/api/auth)"]
        UCA1("Bootstrap Primer Super Admin")
        UCA2("Iniciar Sesión y Emitir JWT<br/>(Incluye Roles por Fraternidad)")
        UCA3("Consultar Perfil y Membresías (/me)")
    end

    subgraph Modulo1 ["Módulo 1: Administración Global (/api/admin)"]
        UC1("UC1: Gestionar Super Admins")
        UC2("UC2: Gestionar Catálogos Base 3FN<br/>(Danzas, Ciudades, Asociaciones)")
        UC3("UC3: Registrar / Editar Fraternidad")
        UC4("UC4: Asignar Primer Presidente y Roles Base<br/>(Onboarding Atómico)")
        UC5("UC5: Gestionar Planes y Precios")
        UC6("UC6: Registrar Pagos de Plataforma")
        UC7("UC7: Suspender / Reactivar Fraternidad")
        UC8("UC8: Consultar Logs de Auditoría")
        UC9("UC9: Verificar Vencimiento de Suscripciones")
    end

    USER --> UCA2
    USER --> UCA3
    SA --> UCA1
    SA --> UCA2
    SA --> UCA3

    SA --> UC1
    SA --> UC2
    SA --> UC3
    UC3 -.->|include| UC4
    SA --> UC5
    SA --> UC6
    SA --> UC7
    SA --> UC8

    CRON --> UC9
    UC9 -.->|extend| UC7
```

---

## 2. Diagrama Entidad-Relación (DER en 3FN) - Auth + Módulo 1

Este modelo se encuentra normalizado en **Tercera Forma Normal (3FN)**:
* **Sin redundancia de catálogos:** `DANZA`, `CIUDAD` y `ASOCIACION` están separadas de `FRATERNIDAD`, y `ASOCIACION` referencia a `CIUDAD` (`ciudad_id FK`) eliminando dependencias transitivas.
* **Facturación SaaS desacoplada:** `PLAN`, `SUSCRIPCION` y `PAGO_PLATAFORMA` están separadas de `FRATERNIDAD`.
* **Soporte RBAC Multi-Tenant para JWT:** Incluye `ROL` (por fraternidad) y `MEMBRESIA` ($N:M$ entre `USUARIO` y `FRATERNIDAD`), necesarias tanto para la transacción de Onboarding (`UC4`) como para armar el payload de roles en el token JWT durante el Login.

```mermaid
erDiagram
    USUARIO ||--o{ AUDITORIA_LOG : "genera"
    USUARIO ||--o{ PAGO_PLATAFORMA : "registra cobro"
    USUARIO ||--o{ MEMBRESIA : "posee"

    DANZA ||--o{ FRATERNIDAD : "clasifica"
    CIUDAD ||--o{ ASOCIACION : "ubica asociacion"
    CIUDAD ||--o{ FRATERNIDAD : "ubica fraternidad"
    ASOCIACION |o--o{ FRATERNIDAD : "afilia"
    
    FRATERNIDAD ||--o{ SUSCRIPCION : "contrata"
    PLAN ||--o{ SUSCRIPCION : "define"
    SUSCRIPCION ||--o{ PAGO_PLATAFORMA : "recibe"

    FRATERNIDAD ||--o{ ROL : "posee roles"
    FRATERNIDAD ||--o{ MEMBRESIA : "vincula"
    ROL ||--o{ MEMBRESIA : "asigna rol"

    USUARIO {
        int id PK
        string ci UK
        string nombre_completo
        string telefono
        string email UK
        string password_hash
        boolean es_super_admin
        boolean activo
        datetime creado_en
    }

    DANZA {
        int id PK
        string nombre UK "Morenada, Caporales, Tinku, Diablada"
    }

    CIUDAD {
        int id PK
        string nombre UK "La Paz, El Alto, Oruro, Cochabamba"
        string departamento
    }

    ASOCIACION {
        int id PK
        string nombre UK "ACFGP, ACFO, etc."
        int ciudad_id FK
    }

    FRATERNIDAD {
        int id PK
        string nombre
        string slug UK
        int danza_id FK
        int ciudad_id FK
        int asociacion_id FK
        string logo_url
        string estado "Pendiente, Activa, Gracia, Suspendida, Baja"
        datetime fecha_creacion
    }

    PLAN {
        int id PK
        string nombre UK "Basico, Estandar, Institucional"
        int limite_fraternos
        decimal precio_mensual
        decimal precio_anual
        json caracteristicas
        boolean activo
    }

    SUSCRIPCION {
        int id PK
        int fraternidad_id FK
        int plan_id FK
        datetime fecha_inicio
        datetime fecha_vencimiento
        string estado "Activa, Gracia, Vencida, Cancelada"
    }

    PAGO_PLATAFORMA {
        int id PK
        int suscripcion_id FK
        decimal monto
        string metodo_pago "QR Simple, Transferencia, Efectivo"
        string comprobante_url
        int registrado_por FK "usuario_id Super Admin"
        datetime fecha_pago
    }

    AUDITORIA_LOG {
        int id PK
        int usuario_id FK
        string accion "CREAR_FRATERNIDAD, ALTA_SUPER_ADMIN, etc."
        string entidad_afectada
        int entidad_id
        json detalle_cambio
        string ip_origen
        datetime fecha_hora
    }

    ROL {
        int id PK
        int fraternidad_id FK
        string nombre "Presidente, Tesorero, Guia, Fraterno"
        json permisos
    }

    MEMBRESIA {
        int id PK
        int usuario_id FK
        int fraternidad_id FK
        int rol_id FK
        string estado "Activo Nuevo, Activo Antiguo, Pasivo"
        datetime fecha_ingreso
    }
```

---

## 3. Diagrama de Secuencia: Autenticación JWT y Flujo de Onboarding

Detalla primero la obtención del token **JWT** (`POST /api/auth/login`) y luego la transacción atómica protegida por `verifyToken` + `requireSuperAdmin` cuando el Super Admin da de alta una nueva fraternidad y habilita el acceso a su primer Presidente.

```mermaid
sequenceDiagram
    autonumber
    actor SA as Super Admin
    participant Web as Cliente / Postman
    participant Auth as Módulo Auth (/api/auth)
    participant MW as Middleware JWT (verifyToken + requireSuperAdmin)
    participant API as Módulo 1 (/api/admin)
    participant DB as PostgreSQL (Neon 3FN)
    participant Notif as Servicio Notificaciones (Email / WhatsApp)

    Note over SA,DB: Fase 1: Autenticación y Emisión de JWT
    SA->>Web: Ingresa credenciales (email, password)
    Web->>Auth: POST /api/auth/login
    Auth->>DB: SELECT USUARIO + MEMBRESIAS + ROLES
    Auth->>Auth: Verifica hash bcrypt y firma JWT (sub, esSuperAdmin, membresias)
    Auth-->>Web: 200 OK { token, user }
    Web->>Web: Guarda token en variable {{jwt_token}}

    Note over SA,Notif: Fase 2: Onboarding Atómico de Fraternidad (UC3 + UC4)
    SA->>Web: Envía datos de Fraternidad, Plan y Presidente
    Web->>MW: POST /api/admin/fraternidades (Authorization: Bearer {{jwt_token}})
    MW->>MW: Verifica firma JWT (verifyJwt)
    MW->>DB: Verifica usuario activo y es_super_admin = true
    MW->>API: Pasa control con req.superAdminId

    rect rgb(240, 248, 255)
        Note over API,DB: Inicio de Transacción SQL (prisma.$transaction)
        API->>DB: INSERT en FRATERNIDAD (estado: Activa)
        DB-->>API: Retorna fraternidad_id
        API->>DB: INSERT en SUSCRIPCION (vincula plan_id y fecha_vencimiento)
        API->>DB: SEED en ROL para el tenant (Presidente, Tesorero, Guia, Fraterno)
        API->>DB: Busca o INSERT en USUARIO del Presidente (password con hash bcrypt)
        API->>DB: INSERT en MEMBRESIA (usuario_id + fraternidad_id + rol Presidente)
        API->>DB: INSERT en AUDITORIA_LOG (CREAR_FRATERNIDAD)
        Note over API,DB: Commit de Transacción
    end

    API->>Notif: Encola envío asíncrono de invitación con link de activación
    Notif-->>SA: (Asíncrono) Envía enlace al Presidente
    API-->>Web: 201 Created (Fraternidad, Suscripción, Presidente y Notificación)
```

---

## 4. Diagrama de Estados: Ciclo de Vida de la Suscripción

Define las reglas de negocio que evalúa el *middleware* `requireTenantAccess` en cada petición de los usuarios pertenecientes a una fraternidad y las transiciones automáticas ejecutadas por el verificador de vencimientos (`UC9`).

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

---

## 5. Diagrama de Componentes: Arquitectura Modular + JWT Multi-Tenant

La aplicación implementa **Base de Datos Compartida en 3FN con Columna Discriminadora (`fraternidad_id`)**, organizada en módulos independientes bajo `src/modules/` y protegida por una cadena de 4 middlewares en `src/middlewares/auth.middleware.js`.

```mermaid
flowchart TB
    subgraph Clientes ["Capa de Presentación / Pruebas"]
        Postman["Colecciones Modulares Postman (00_auth, 01_admin, 02_usuarios)"]
        WebAdmin["Panel Web Super Admin"]
        WebDir["Panel Web Directiva"]
        AppMovil["App Móvil / PWA Fraternos"]
    end

    subgraph Seguridad ["Capa de Autenticación y Guardias JWT (src/middlewares/auth.middleware.js)"]
        Gateway["Express Router (src/index.js)"]
        VerifyMW["1. verifyToken (Valida firma JWT con src/lib/jwt.js)"]
        SuperMW["2. requireSuperAdmin (Verifica es_super_admin = true en BD)"]
        TenantMW["3. requireTenantAccess (Valida x-fraternidad-id y estado Activa/Gracia)"]
        RoleMW["4. requireRole (Autorización RBAC: Presidente, Tesorero, Guia, Fraterno)"]
    end

    subgraph Modulos ["Módulos de Negocio (src/modules/)"]
        ModAuth["src/modules/auth/ (/api/auth: Login, Bootstrap, Perfil)"]
        Mod1["src/modules/modulo1-admin/ (/api/admin: UC1 a UC9)"]
        Mod2["src/modules/modulo2-usuarios/ (/api/users y Módulos Operativos)"]
    end

    subgraph Datos ["Capa de Persistencia (PostgreSQL Único en 3FN)"]
        TablasGlobales[("Tablas Globales 3FN (User, Danza, Ciudad, Asociacion, Fraternidad, Plan, Suscripcion, PagoPlataforma, AuditoriaLog)")]
        TablasAisladas[("Tablas Multi-Tenant 3FN (Rol, Membresia, Bloque, Gestion, Evento, Asistencia, Cuota, CargoMembresia, Pago)")]
    end

    Postman --> Gateway
    WebAdmin --> Gateway
    WebDir --> Gateway
    AppMovil --> Gateway

    Gateway -->|"/api/auth/*"| ModAuth
    Gateway -->|"/api/admin/* o /api/tenant/*"| VerifyMW
    VerifyMW -->|"/api/admin/*"| SuperMW
    SuperMW --> Mod1

    VerifyMW -->|"/api/tenant/*"| TenantMW
    TenantMW -->|"Suscripción Activa / Gracia"| RoleMW
    TenantMW -.->|"Suscripción Suspendida (HTTP 403)"| WebDir
    RoleMW --> Mod2

    ModAuth --> TablasGlobales
    ModAuth --> TablasAisladas
    Mod1 --> TablasGlobales
    Mod1 --> TablasAisladas
    Mod2 --> TablasAisladas
```
