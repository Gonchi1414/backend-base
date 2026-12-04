# Especificación de Aplicación para Fraternidades Folklóricas (Bolivia)

Para una aplicación orientada a una o varias fraternidades folklóricas en Bolivia, lo ideal es una **arquitectura Multi-Tenant (Multi-inquilino)** con una base de datos relacional normalizada en **Tercera Forma Normal (3FN)**. Esto permite que una sola plataforma aloje a múltiples fraternidades (Morenadas, Caporales, Tinkus, Diabladas, etc.) manteniendo sus datos, finanzas y miembros completamente aislados, pero permitiendo que un mismo usuario pueda bailar o administrar más de una institución con un único inicio de sesión basado en **JWT (JSON Web Tokens)**.

---

## 1. Requerimientos Principales

### Funcionales
* **Aislamiento de datos (Multi-tenancy):** Cada fraternidad ve únicamente sus miembros, gestiones, cuotas, ensayos y reportes.
* **Autenticación JWT y Control de acceso basado en roles (RBAC):** Inicio de sesión unificado (`/api/auth/login`) que emite un token JWT firmado con la identidad global (`es_super_admin`) y las membresías/roles por fraternidad. Un usuario puede ser "Fraterno" en una Morenada y "Guía de Bloque" o "Tesorero" en un Caporal.
* **Soporte offline parcial:** Indispensable para el registro de asistencia en ensayos o entradas (Gran Poder, 16 de Julio, Oruro, Urkupiña, etc.) donde la señal móvil suele saturarse.
* **Integración de pagos locales:** Soporte para registro o conciliación de pagos mediante **QR Simple (Bolivia)** y transferencias bancarias, además de efectivo.
* **Carnetización digital:** Generación de credenciales con código QR único por membresía para agilizar el control en ensayos, recepciones sociales y recorridos.

### No Funcionales
* **Seguridad:** Encriptación de contraseñas con `bcryptjs`, tokens JWT firmados (`jsonwebtoken`), protección de datos personales (CI, teléfonos) y bitácora de auditoría (`AUDITORIA_LOG`) de acciones críticas y financieras.
* **Integridad y Normalización (3FN):** Modelo relacional sin redundancias ni dependencias transitivas, separando catálogos globales (`DANZA`, `CIUDAD`, `ASOCIACION`), facturación SaaS (`PLAN`, `SUSCRIPCION`, `PAGO_PLATAFORMA`), gestiones anuales (`GESTION`) y obligaciones financieras individuales (`CARGO_MEMBRESIA`).
* **Escalabilidad:** Capacidad de soportar picos de tráfico en fechas clave (convites, ensayos generales y días de entrada).
* **Multiplataforma:** Panel web administrativo para el Super Admin y la directiva, y aplicación móvil (Android/iOS o PWA) para los fraternos y guías.

---

## 2. Módulos del Sistema

### Módulo Transversal: Autenticación y Autorización (Auth JWT)
* **Bootstrap y Login JWT:** Creación del Super Admin inicial, inicio de sesión con validación de hash `bcrypt` y emisión de token JWT con expiración configurable.
* **Cadena de Middlewares Desacoplada:**
  * `verifyToken`: Verifica la firma del JWT en `Authorization: Bearer <token>`.
  * `requireSuperAdmin`: Autoriza operaciones globales de plataforma (Módulo 1).
  * `requireTenantAccess` + `requireRole`: Valida el header `x-fraternidad-id`, comprueba que la suscripción de la fraternidad esté `Activa` o en `Gracia` y verifica el rol de la membresía (Módulos 2 al 6).

### Módulo 1: Administración Global (Super Admin)
* **Gestión de Super Admins (`UC1`):** Alta, baja y bitácora de acciones de los administradores globales del sistema.
* **Catálogos Globales Normalizados (`UC2`):** Administración estandarizada de `DANZA`, `CIUDAD` y `ASOCIACION` (ej. ACFO, ACFGP).
* **Registro y Onboarding Atómico de Fraternidades (`UC3` y `UC4`):** Creación del perfil institucional, asignación de suscripción, sembrado automático (*seed*) de roles base del tenant, creación/vinculación del primer **Presidente** y envío asíncrono de invitación.
* **Planes, Suscripciones, Cobros y Vencimientos (`UC5`, `UC6`, `UC7`, `UC8`, `UC9`):** Configuración de planes, registro de pagos a la plataforma (`PAGO_PLATAFORMA`), suspensión/reactivación manual o automática por *Cron Job* y consulta de `AUDITORIA_LOG`.

### Módulo 2: Seguridad, Usuarios y Roles por Fraternidad
* **Registro Único de Usuarios:** Datos personales base sin duplicidad (`ci`, `nombre_completo`, `telefono`, `email`, `password_hash`).
* **Gestión de Membresías:** Vinculación $N:M$ de un usuario a una o más fraternidades con su rol, bloque, código QR único y estado (*Activo Nuevo, Activo Antiguo, Pasivo, Suspendido*).
* **Roles y Permisos:**

| Rol | Alcance principal |
| :--- | :--- |
| **Super Admin** | Control total de la plataforma, catálogos, planes y onboarding de fraternidades. |
| **Presidente / Directorio** | Configuración de la fraternidad, aprobación de presupuestos, reportes globales. |
| **Pasantes / Presteres** | Gestión de eventos, recepciones, bandas y control de invitados/aportes de gestión. |
| **Secretaría de Hacienda (Tesorero)** | Creación de cuotas, validación de pagos QR, multas y rendición de cuentas. |
| **Secretaría de Kardex / Actas** | Inscripciones, control de antigüedad, emisión de carnets y sanciones. |
| **Guía / Jefe de Bloque** | Control de asistencia de su bloque o tropa y comunicación directa. |
| **Fraterno (Danzante)** | Ver su carnet QR, historial de asistencias, estado de cuentas y calendario. |

### Módulo 3: Estructura Interna y Kardex
* **Gestiones Folklóricas (`GESTION`):** Separación anual de actividades y finanzas por fraternidad (ej. Gestión 2025, Gestión 2026).
* **Bloques y Tropas (`BLOQUE`):** División interna de la fraternidad (ej. Bloque Varones, Bloque Mujeres, Tropa de Morenos, Achachis, Figuras, Chinas).
* **Kardex Digital:** Historial de gestiones bailadas, requisitos cumplidos para elecciones internas y registro de faltas o sanciones disciplinarias.

### Módulo 4: Ensayos, Eventos y Asistencia
* **Calendario de Actividades (`EVENTO`):** Ensayos ordinarios, convites, veladas, misas, recepciones sociales y entradas asociados a una gestión.
* **Control de Asistencia por QR (`ASISTENCIA`):** Escaneo rápido desde el celular del guía o encargado, con registro de puntualidad, retrasos y licencias justificadas.
* **Generación Automática de Multas:** Si un fraterno registra falta sin licencia en `ASISTENCIA`, se genera un cargo individual en `CARGO_MEMBRESIA` vinculado directamente a esa inasistencia.

### Módulo 5: Finanzas y Aportes
* **Conceptos de Cuota (`CUOTA`) y Cargos Individuales (`CARGO_MEMBRESIA`):** Separación en 3FN entre la tarifa general definida por la fraternidad en una gestión y la deuda/cargo asignado a cada membresía (permitiendo pagos parciales, descuentos o multas individuales por inasistencia).
* **Registro de Pagos (`PAGO`):** Carga de comprobantes de QR Simple / transferencia por parte del fraterno sobre un cargo específico y aprobación por Hacienda.
* **Transparencia:** Estado de cuenta individual en tiempo real y balance de ingresos/egresos de la gestión para rendición de cuentas en asamblea.

### Módulo 6: Logística Folklórica (Funcionalidades Posteriores)
* **Gestión de Trajes y Bordadores:** Registro de medidas de los fraternos por gestión, asignación a bordadores/talleres, control de adelantos y fechas de entrega.
* **Bandas y Contratos:** Seguimiento de contratos con bandas de música, locales de ensayo y amplificación.
* **Notificaciones:** Avisos masivos por Push o integración con WhatsApp para cambios de lugar de ensayo o recordatorios de pago.

---

## 3. Diagrama Entidad-Relación Normalizado en 3FN (Mermaid)

### Justificación de Normalización (1FN, 2FN y 3FN)
1. **Primera Forma Normal (1FN - Atomicidad):** Todos los atributos contienen valores atómicos indivisibles y cada tabla posee una llave primaria única (`id PK`).
2. **Segunda Forma Normal (2FN - Dependencia Funcional Completa):** Las relaciones muchos a muchos ($N:M$) están descompuestas en tablas intermedias (`MEMBRESIA`, `SUSCRIPCION`, `ASISTENCIA`, `CARGO_MEMBRESIA`) donde cada atributo no clave depende íntegramente de la entidad.
3. **Tercera Forma Normal (3FN - Sin Dependencias Transitivas):**
   * **Catálogos extraídos de `FRATERNIDAD`:** `DANZA`, `CIUDAD` y `ASOCIACION` (donde `ASOCIACION` depende de `CIUDAD`) están en sus propias tablas.
   * **Suscripciones SaaS separadas de `FRATERNIDAD`:** El plan, fechas de vigencia y pagos de plataforma viven en `PLAN`, `SUSCRIPCION` y `PAGO_PLATAFORMA`.
   * **Gestiones Anuales (`GESTION`):** Evita repetir datos del año/gestión en cada `EVENTO` o `CUOTA`.
   * **Separación `CUOTA` vs `CARGO_MEMBRESIA` vs `PAGO`:** `CUOTA` define el concepto general de la fraternidad; `CARGO_MEMBRESIA` registra la obligación individual del fraterno (ya sea por una `CUOTA` general o por una multa nacida de una `ASISTENCIA`), y `PAGO` registra los abonos sobre ese cargo.

```mermaid
erDiagram
    %% Módulo 1: Catálogos, Fraternidades, Planes y Auditoría
    USUARIO ||--o{ AUDITORIA_LOG : "registra"
    USUARIO ||--o{ PAGO_PLATAFORMA : "valida cobro SaaS"
    DANZA ||--o{ FRATERNIDAD : "clasifica"
    CIUDAD ||--o{ ASOCIACION : "sede de"
    CIUDAD ||--o{ FRATERNIDAD : "ubica"
    ASOCIACION ||--o{ FRATERNIDAD : "afilia"

    FRATERNIDAD ||--o{ SUSCRIPCION : "contrata"
    PLAN ||--o{ SUSCRIPCION : "define"
    SUSCRIPCION ||--o{ PAGO_PLATAFORMA : "recibe"

    %% Módulo 2 y 3: Roles, Bloques, Membresías y Gestiones
    FRATERNIDAD ||--o{ ROL : "define roles"
    FRATERNIDAD ||--o{ BLOQUE : "se divide en"
    FRATERNIDAD ||--o{ GESTION : "apertura"

    USUARIO ||--o{ MEMBRESIA : "se vincula en"
    FRATERNIDAD ||--o{ MEMBRESIA : "integra"
    ROL ||--o{ MEMBRESIA : "otorga permisos"
    BLOQUE |o--o{ MEMBRESIA : "agrupa"

    %% Módulo 4: Eventos y Asistencia
    GESTION ||--o{ EVENTO : "programa"
    EVENTO ||--o{ ASISTENCIA : "controla"
    MEMBRESIA ||--o{ ASISTENCIA : "marca"

    %% Módulo 5: Cuotas, Cargos Individuales (Cuota o Multa) y Pagos
    GESTION ||--o{ CUOTA : "establece"
    CUOTA |o--o{ CARGO_MEMBRESIA : "asigna cargo"
    ASISTENCIA |o--o{ CARGO_MEMBRESIA : "genera multa"
    MEMBRESIA ||--o{ CARGO_MEMBRESIA : "adeuda"
    CARGO_MEMBRESIA ||--o{ PAGO : "se abona con"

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
        string nombre UK "La Paz, Oruro, Cochabamba"
        string departamento
    }

    ASOCIACION {
        int id PK
        string nombre UK "ACFGP, ACFO"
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
        int registrado_por FK
        datetime fecha_pago
    }

    AUDITORIA_LOG {
        int id PK
        int usuario_id FK
        string accion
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

    BLOQUE {
        int id PK
        int fraternidad_id FK
        string nombre
        string tipo "Tropa, Bloque, Figuras"
    }

    MEMBRESIA {
        int id PK
        int usuario_id FK
        int fraternidad_id FK
        int rol_id FK
        int bloque_id FK
        string estado "Activo Nuevo, Activo Antiguo, Pasivo, Suspendido"
        string codigo_qr UK
        datetime fecha_ingreso
    }

    GESTION {
        int id PK
        int fraternidad_id FK
        int anio "2025, 2026"
        string titulo "Entrada Gran Poder 2026"
        boolean activa
    }

    EVENTO {
        int id PK
        int gestion_id FK
        string titulo
        string tipo "Ensayo, Convite, Entrada, Asamblea"
        datetime fecha_hora
        string ubicacion
        decimal monto_multa_falta
    }

    ASISTENCIA {
        int id PK
        int evento_id FK
        int membresia_id FK
        string estado "Presente, Retraso, Falta, Licencia"
        datetime hora_registro
    }

    CUOTA {
        int id PK
        int gestion_id FK
        string concepto "Inscripcion, Banda, Traje, Extraordinaria"
        decimal monto_base
        date fecha_limite
    }

    CARGO_MEMBRESIA {
        int id PK
        int membresia_id FK
        int cuota_id FK "Nullable si es multa por asistencia"
        int asistencia_id FK "Nullable si proviene de cuota general"
        string descripcion
        decimal monto_total
        string estado "Pendiente, Parcial, Pagado, Anulado"
        date fecha_vencimiento
    }

    PAGO {
        int id PK
        int cargo_membresia_id FK
        decimal monto_pagado
        string metodo "QR Simple, Efectivo, Transferencia"
        string comprobante_url
        string estado "Pendiente, Aprobado, Rechazado"
        datetime fecha_pago
    }
```

---

## 4. Diagrama de Componentes (Arquitectura Multi-Tenant)

La plataforma adopta una arquitectura **Multi-Tenant con Base de Datos Compartida y Columna Discriminadora (`fraternidad_id`)**, complementada con autenticación **JWT** y políticas *Row-Level Security (RLS)*. Esto permite alojar múltiples fraternidades con bajo costo operativo, facilitar que un usuario pertenezca a varias instituciones con una sola cuenta y escalar los 6 módulos del sistema.

```mermaid
flowchart TB
    subgraph Clientes ["Capa de Presentación (Clientes)"]
        WebAdmin["Panel Web Super Admin"]
        WebDir["Panel Web Directiva (Presidente, Tesorero, Kardex)"]
        AppMovil["App Móvil / PWA (Fraternos y Guías)"]
        OfflineSync["Cola Local Offline (Escaneo QR en Entradas/Ensayos)"]
    end

    subgraph Seguridad ["Capa de Acceso y Seguridad (Backend API)"]
        Gateway["API Gateway / Router REST"]
        AuthMod["Módulo Auth (/api/auth: Login, Bootstrap, Perfil JWT)"]
        AuthMW["Middleware verifyToken (Valida JWT Bearer)"]
        SuperAdminMW["Middleware requireSuperAdmin (es_super_admin = true)"]
        TenantMW["Middleware requireTenantAccess + requireRole (x-fraternidad-id, suscripción, RBAC)"]
    end

    subgraph Negocio ["Capa de Lógica de Negocio (src/modules/)"]
        Mod1["Módulo 1: Administración Global (Catálogos, Planes, Onboarding, Auditoría)"]
        Mod2["Módulo 2: Usuarios, Membresías y Roles"]
        Mod3["Módulo 3: Estructura Interna (Gestiones, Bloques y Kardex)"]
        Mod4["Módulo 4: Eventos, Asistencia QR y Multas"]
        Mod5["Módulo 5: Finanzas (Cuotas, Cargos y Pagos)"]
        Mod6["Módulo 6: Logística (Trajes, Bandas, Avisos)"]
        CronJobs["Procesos Programados (Cron Vencimientos UC9 y Multas)"]
    end

    subgraph Externos ["Servicios Externos"]
        PagosQR["Conciliación / QR Simple Bolivia"]
        Notif["Notificaciones (WhatsApp, Email, Push)"]
        Storage["Almacenamiento Archivos (Fotos, Logos, Comprobantes)"]
    end

    subgraph Datos ["Capa de Persistencia (PostgreSQL en 3FN)"]
        DBGlobal[("Tablas Globales 3FN (USUARIO, DANZA, CIUDAD, ASOCIACION, FRATERNIDAD, PLAN, SUSCRIPCION, PAGO_PLATAFORMA, AUDITORIA_LOG)")]
        DBTenant[("Tablas Multi-Tenant 3FN (ROL, BLOQUE, MEMBRESIA, GESTION, EVENTO, ASISTENCIA, CUOTA, CARGO_MEMBRESIA, PAGO)")]
    end

    AppMovil <--> OfflineSync
    WebAdmin --> Gateway
    WebDir --> Gateway
    AppMovil --> Gateway

    Gateway -->|"POST /api/auth/*"| AuthMod
    Gateway -->|"Rutas Protegidas"| AuthMW
    AuthMW -->|"Ruta /api/admin/*"| SuperAdminMW
    SuperAdminMW --> Mod1
    AuthMW -->|"Ruta /api/tenant/*"| TenantMW

    TenantMW --> Mod2
    TenantMW --> Mod3
    TenantMW --> Mod4
    TenantMW --> Mod5
    TenantMW --> Mod6

    CronJobs --> Mod1
    CronJobs --> Mod4

    AuthMod --> DBGlobal
    AuthMod --> DBTenant
    Mod1 --> DBGlobal
    Mod1 --> DBTenant
    Mod2 --> DBGlobal
    Mod2 --> DBTenant
    Mod3 --> DBTenant
    Mod4 --> DBTenant
    Mod5 --> DBTenant
    Mod6 --> DBTenant

    Mod5 --> PagosQR
    Mod1 --> Notif
    Mod6 --> Notif
    Mod1 --> Storage
    Mod2 --> Storage
    Mod5 --> Storage
```
