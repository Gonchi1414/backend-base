# Documentación Técnica y Diagramas - Módulo 1: Administración Global (Super Admin)

Este documento detalla la arquitectura y el diseño técnico del **Módulo 1**, encargado de la gestión de la plataforma, el aprovisionamiento de fraternidades (tenants), los planes de suscripción y el aislamiento de datos.

---

## 1. Diagrama de Casos de Uso

Define las interacciones del **Super Admin** y de los procesos automatizados del sistema (*Cron Jobs*) sobre la plataforma global.

```mermaid
flowchart LR
    SA(["👤 Super Admin"])
    CRON(["⚙️ Sistema / Cron Job"])

    subgraph Modulo1 ["Módulo 1: Administración Global"]
        UC1("Gestionar Super Admins")
        UC2("Gestionar Catálogos Base<br/>(Danzas, Ciudades, Asociaciones)")
        UC3("Registrar / Editar Fraternidad")
        UC4("Asignar Primer Presidente<br/>(Onboarding)")
        UC5("Gestionar Planes y Precios")
        UC6("Registrar Pagos de Plataforma")
        UC7("Suspender / Reactivar Fraternidad")
        UC8("Consultar Logs de Auditoría")
        UC9("Verificar Vencimiento de Suscripciones")
    end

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

## 2. Diagrama Entidad-Relación (DER) - Módulo 1

Este modelo se enfoca exclusivamente en las tablas globales, catálogos compartidos, facturación de la plataforma y auditoría, independientes de los datos internos de cada fraternidad.

```mermaid
erDiagram
    USUARIO ||--o{ AUDITORIA_LOG : "genera"
    DANZA ||--o{ FRATERNIDAD : "clasifica"
    CIUDAD ||--o{ FRATERNIDAD : "ubica"
    ASOCIACION ||--o{ FRATERNIDAD : "afilia"
    
    FRATERNIDAD ||--o{ SUSCRIPCION : "contrata"
    PLAN ||--o{ SUSCRIPCION : "define"
    SUSCRIPCION ||--o{ PAGO_PLATAFORMA : "recibe"

    USUARIO {
        int id PK
        string ci UK
        string nombre_completo
        string email UK
        string password_hash
        boolean es_super_admin
        boolean activo
        datetime creado_en
    }

    DANZA {
        int id PK
        string nombre "Morenada, Caporales, Tinku, Diablada"
    }

    CIUDAD {
        int id PK
        string nombre "La Paz, El Alto, Oruro, Cochabamba"
        string departamento
    }

    ASOCIACION {
        int id PK
        string nombre "ACFGP, ACFO, etc."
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
        string nombre "Básico, Estándar, Institucional"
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
        date fecha_inicio
        date fecha_vencimiento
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
        string accion "CREAR_FRATERNIDAD, SUSPENDER, etc."
        string entidad_afectada
        int entidad_id
        json detalle_cambio
        string ip_origen
        datetime fecha_hora
    }
```

---

## 3. Diagrama de Secuencia: Flujo de Onboarding de una Fraternidad

Detalla la transacción atómica necesaria cuando un Super Admin da de alta una nueva fraternidad y habilita el acceso a su primer Presidente.

```mermaid
sequenceDiagram
    autonumber
    actor SA as Super Admin
    participant Web as Panel Web Global
    participant API as Backend API
    participant DB as Base de Datos
    participant Notif as Servicio Notificaciones<br/>(Email / WhatsApp)

    SA->>Web: Completa formulario (Fraternidad, Plan, CI/Email del Presidente)
    Web->>API: POST /api/admin/fraternidades
    API->>API: Valida permisos de Super Admin y datos

    rect rgb(240, 248, 255)
        Note over API,DB: Inicio de Transacción SQL
        API->>DB: INSERT en FRATERNIDAD (estado: Activa)
        DB-->>API: Retorna fraternidad_id
        API->>DB: INSERT en SUSCRIPCION (vincula plan_id y fechas)
        API->>DB: SEED de ROLES base para el tenant (Presidente, Tesorero, Guía, Fraterno)
        API->>DB: Busca o crea USUARIO del Presidente
        API->>DB: INSERT en MEMBRESIA (vincula usuario + fraternidad_id + Rol Presidente)
        API->>DB: INSERT en AUDITORIA_LOG
        Note over API,DB: Commit de Transacción
    end

    API->>Notif: Encola envío de invitación con enlace de activación
    Notif-->>SA: (Asíncrono) Envía credenciales/link al Presidente
    API-->>Web: 201 Created (Datos de la fraternidad creada)
    Web-->>SA: Muestra confirmación de alta exitosa
```

---

## 4. Diagrama de Estados: Ciclo de Vida de la Suscripción

Define las reglas de negocio que evaluará el *middleware* de acceso en cada petición de los usuarios pertenecientes a una fraternidad.

```mermaid
stateDiagram-v2
    [*] --> Pendiente : Super Admin registra fraternidad
    Pendiente --> Activa : Activación / Primer pago confirmado
    Activa --> PeriodoGracia : Vence fecha de suscripción
    PeriodoGracia --> Activa : Pago renovado
    PeriodoGracia --> Suspendida : Fin de días de gracia (bloqueo de acceso)
    Activa --> Suspendida : Suspensión manual por Super Admin
    Suspendida --> Activa : Regularización de pago / Reactivación
    Suspendida --> BajaDefinitiva : Cierre de cuenta / Inactividad prolongada
    BajaDefinitiva --> [*]
```

---

## 5. Diagrama de Componentes: Arquitectura Multi-Tenant

Para este tipo de aplicación en Bolivia (donde el costo de infraestructura debe mantenerse optimizado mientras se escalan decenas o cientos de fraternidades), la estrategia recomendada es **Base de Datos Compartida con Columna Discriminadora (`fraternidad_id`)** reforzada por un *Middleware de Aislamiento* y/o políticas *Row-Level Security (RLS)*.

### ¿Por qué Columna Discriminadora en lugar de Esquemas Separados?
* **Menor costo operativo:** Una sola base de datos PostgreSQL maneja fácilmente cientos de fraternidades y cientos de miles de registros de asistencia/pagos.
* **Mantenimiento ágil:** Las migraciones de base de datos se ejecutan una sola vez para todas las fraternidades.
* **Soporte multi-fraternidad nativo:** Facilita que un mismo usuario (`usuario_id`) consulte sus membresías en diferentes fraternidades desde un solo inicio de sesión.

```mermaid
flowchart TB
    subgraph Clientes ["Capa de Presentación"]
        WebAdmin["Panel Web Super Admin"]
        WebDir["Panel Web Directiva"]
        AppMovil["App Móvil / PWA Fraternos"]
    end

    subgraph Seguridad ["Capa de Acceso y Aislamiento (Backend)"]
        Gateway["API Gateway / Router"]
        AuthMW["Middleware JWT<br/>(Identifica usuario_id y es_super_admin)"]
        TenantMW["Middleware Multi-Tenant<br/>(Extrae fraternidad_id del header/token<br/>y valida estado de suscripción)"]
    end

    subgraph Servicios ["Capa de Lógica de Negocio"]
        Mod1["Módulo 1: Admin Global<br/>(Solo es_super_admin = true)"]
        ModTenant["Módulos 2 a 6: Operativos<br/>(Kardex, Asistencia, Finanzas)<br/>Inyectan WHERE fraternidad_id = X"]
    end

    subgraph Datos ["Capa de Persistencia (PostgreSQL Único)"]
        TablasGlobales[("Tablas Globales<br/>(usuarios, planes, danzas,<br/>fraternidades, suscripciones)")]
        TablasAisladas[("Tablas Multi-Tenant<br/>(membresias, eventos, cuotas, pagos)<br/>Aislamiento lógico por fraternidad_id + RLS")]
    end

    WebAdmin --> Gateway
    WebDir --> Gateway
    AppMovil --> Gateway

    Gateway --> AuthMW
    AuthMW -->|"Ruta /api/admin/*"| Mod1
    AuthMW -->|"Ruta /api/tenant/*"| TenantMW
    TenantMW -->|"Suscripción Activa / Gracia"| ModTenant
    TenantMW -.->|"Suscripción Suspendida<br/>(HTTP 403 Forbidden)"| WebDir

    Mod1 --> TablasGlobales
    ModTenant --> TablasAisladas
    ModTenant -.->|"Lectura catálogos"| TablasGlobales
```