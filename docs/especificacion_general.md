# Especificación de Aplicación para Fraternidades Folklóricas (Bolivia)

Para una aplicación orientada a una o varias fraternidades folklóricas en Bolivia, lo ideal es una **arquitectura Multi-Tenant (Multi-inquilino)**. Esto permite que una sola plataforma aloje a múltiples fraternidades (Morenadas, Caporales, Tinkus, Diabladas, etc.) manteniendo sus datos, finanzas y miembros completamente aislados, pero permitiendo que un mismo usuario pueda bailar o administrar más de una institución.

---

## 1. Requerimientos Principales

### Funcionales
* **Aislamiento de datos (Multi-tenancy):** Cada fraternidad ve únicamente sus miembros, cuotas, ensayos y reportes.
* **Control de acceso basado en roles (RBAC):** Un usuario puede ser "Fraterno" en una Morenada y "Guía de Bloque" o "Tesorero" en un Caporal.
* **Soporte offline parcial:** Indispensable para el registro de asistencia en ensayos o entradas (Gran Poder, 16 de Julio, Oruro, Urkupiña, etc.) donde la señal móvil suele saturarse.
* **Integración de pagos locales:** Soporte para registro o conciliación de pagos mediante **QR Simple (Bolivia)** y transferencias bancarias, además de efectivo.
* **Carnetización digital:** Generación de credenciales con código QR único por fraterno para agilizar el control en ensayos, recepciones sociales y recorridos.

### No Funcionales
* **Seguridad:** Encriptación de datos personales (CI, teléfonos) y auditoría de movimientos financieros (quién registró, editó o anuló un pago).
* **Escalabilidad:** Capacidad de soportar picos de tráfico en fechas clave (convites, ensayos generales y días de entrada).
* **Multiplataforma:** Panel web administrativo para la directiva y aplicación móvil (Android/iOS o PWA) para los fraternos y guías.

---

## 2. Módulos del Sistema

### Módulo 1: Administración Global (Super Admin)
* **Gestión de Super Admins:** Alta, baja y bitácora de acciones de los administradores del sistema.
* **Registro de Fraternidades:** Creación del perfil institucional (Nombre, Danza, Asociación a la que pertenece ej. ACFO, ACFGP, fecha de fundación, logo, colores, ciudad).
* **Suscripciones y Planes:** Control de activación/suspensión de fraternidades según plan de uso o cantidad de fraternos activos.

### Módulo 2: Seguridad, Usuarios y Roles por Fraternidad
* **Registro Único de Usuarios:** Datos base (CI, nombre completo, fecha de nacimiento, teléfono/WhatsApp, foto, talla de ropa/calzado).
* **Gestión de Membresías:** Vinculación de un usuario a una o más fraternidades con su estado (*Activo Nuevo, Activo Antiguo, Pasivo, Suspendido*) y años de antigüedad.
* **Roles y Permisos:**

| Rol | Alcance principal |
| :--- | :--- |
| **Super Admin** | Control total de la plataforma y creación de fraternidades. |
| **Presidente / Directorio** | Configuración de la fraternidad, aprobación de presupuestos, reportes globales. |
| **Pasantes / Presteres** | Gestión de eventos, recepciones, bandas y control de invitados/aportes de gestión. |
| **Secretaría de Hacienda (Tesorero)** | Creación de cuotas, validación de pagos QR, multas y rendición de cuentas. |
| **Secretaría de Kardex / Actas** | Inscripciones, control de antigüedad, emisión de carnets y sanciones. |
| **Guía / Jefe de Bloque** | Control de asistencia de su bloque o tropa y comunicación directa. |
| **Fraterno (Danzante)** | Ver su carnet QR, historial de asistencias, estado de cuentas y calendario. |

### Módulo 3: Estructura Interna y Kardex
* **Bloques y Tropas:** División de la fraternidad (ej. Bloque Varones, Bloque Mujeres, Tropa de Morenos, Achachis, Figuras, Chinas).
* **Kardex Digital:** Historial de gestiones bailadas, requisitos cumplidos para elecciones internas y registro de faltas o sanciones disciplinarias.

### Módulo 4: Ensayos, Eventos y Asistencia
* **Calendario de Actividades:** Ensayos ordinarios, convites, veladas, misas, recepciones sociales y entradas.
* **Control de Asistencia por QR:** Escaneo rápido desde el celular del guía o encargado, con registro de puntualidad, retrasos y licencias justificadas.
* **Generación Automática de Multas:** Reglas configurables (ej. si falta a un ensayo sin licencia, se carga automáticamente una multa en el módulo de Finanzas).

### Módulo 5: Finanzas y Aportes
* **Gestión de Cuotas:** Configuración de matrículas, cuotas ordinarias, extraordinarias (bandas, locales) y cuotas de traje.
* **Registro de Pagos:** Carga de comprobantes de QR Simple / transferencia por parte del fraterno y aprobación por Hacienda.
* **Transparencia:** Estado de cuenta individual en tiempo real y balance de ingresos/egresos de la gestión para rendición de cuentas en asamblea.

### Módulo 6: Logística Folklórica (Funcionalidades Posteriores)
* **Gestión de Trajes y Bordadores:** Registro de medidas de los fraternos, asignación a bordadores/talleres, control de adelantos y fechas de entrega.
* **Bandas y Contratos:** Seguimiento de contratos con bandas de música, locales de ensayo y amplificación.
* **Notificaciones:** Avisos masivos por Push o integración con WhatsApp para cambios de lugar de ensayo o recordatorios de pago.

---

## 3. Diagrama Entidad-Relación (Mermaid)

Este modelo refleja la base de datos central para soportar múltiples fraternidades, roles dinámicos, bloques, asistencias y pagos:

```mermaid
erDiagram
    USUARIO ||--o{ MEMBRESIA : "pertenece a"
    FRATERNIDAD ||--o{ MEMBRESIA : "tiene"
    ROL ||--o{ MEMBRESIA : "define permisos"
    
    FRATERNIDAD ||--o{ BLOQUE : "se divide en"
    BLOQUE ||--o{ MEMBRESIA : "agrupa"
    
    FRATERNIDAD ||--o{ EVENTO : "organiza"
    EVENTO ||--o{ ASISTENCIA : "registra"
    MEMBRESIA ||--o{ ASISTENCIA : "marca"
    
    FRATERNIDAD ||--o{ CUOTA : "establece"
    CUOTA ||--o{ PAGO : "genera"
    MEMBRESIA ||--o{ PAGO : "realiza"

    USUARIO {
        int id PK
        string ci UK
        string nombre_completo
        string telefono
        string email UK
        string password_hash
        boolean es_super_admin
    }

    FRATERNIDAD {
        int id PK
        string nombre
        string danza
        string ciudad
        string asociacion
        string estado_suscripcion
    }

    ROL {
        int id PK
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
        string estado "Activo Nuevo, Antiguo, Pasivo"
        string codigo_qr UK
        date fecha_ingreso
    }

    EVENTO {
        int id PK
        int fraternidad_id FK
        string titulo
        string tipo "Ensayo, Convite, Entrada, Asamblea"
        datetime fecha_hora
        string ubicacion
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
        int fraternidad_id FK
        string concepto "Inscripcion, Banda, Traje, Multa"
        decimal monto
        date fecha_limite
    }

    PAGO {
        int id PK
        int cuota_id FK
        int membresia_id FK
        decimal monto_pagado
        string metodo "QR Simple, Efectivo, Transferencia"
        string comprobante_url
        string estado "Pendiente, Aprobado, Rechazado"
        datetime fecha_pago
    }
```

---

## 4. Diagrama de Componentes (Arquitectura Multi-Tenant)

La plataforma adopta una arquitectura **Multi-Tenant con Base de Datos Compartida y Columna Discriminadora (`fraternidad_id`)**, complementada con políticas *Row-Level Security (RLS)*. Esto permite alojar múltiples fraternidades con bajo costo operativo, facilitar que un usuario pertenezca a varias instituciones con una sola cuenta y escalar los 6 módulos del sistema.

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
        AuthMW["Middleware Autenticación JWT (usuario_id, es_super_admin)"]
        TenantMW["Middleware Multi-Tenant y RBAC (fraternidad_id, rol, estado suscripción)"]
    end

    subgraph Negocio ["Capa de Lógica de Negocio (Módulos)"]
        Mod1["Módulo 1: Administración Global (Tenants, Planes, Auditoría)"]
        Mod2["Módulo 2: Usuarios, Membresías y Roles"]
        Mod3["Módulo 3: Estructura Interna (Bloques y Kardex)"]
        Mod4["Módulo 4: Eventos, Asistencia QR y Multas"]
        Mod5["Módulo 5: Finanzas, Cuotas y Aportes"]
        Mod6["Módulo 6: Logística (Trajes, Bandas, Avisos)"]
        CronJobs["Procesos Programados (Cron Vencimientos y Multas)"]
    end

    subgraph Externos ["Servicios Externos"]
        PagosQR["Conciliación / QR Simple Bolivia"]
        Notif["Notificaciones (WhatsApp, Email, Push)"]
        Storage["Almacenamiento Archivos (Fotos, Logos, Comprobantes)"]
    end

    subgraph Datos ["Capa de Persistencia (PostgreSQL)"]
        DBGlobal[("Tablas Globales (Usuarios, Fraternidades, Planes, Suscripciones, Catálogos)")]
        DBTenant[("Tablas Multi-Tenant (Membresías, Bloques, Eventos, Asistencias, Cuotas, Pagos)")]
    end

    AppMovil <--> OfflineSync
    WebAdmin --> Gateway
    WebDir --> Gateway
    AppMovil --> Gateway

    Gateway --> AuthMW
    AuthMW -->|"Rutas Globales (/api/admin/*)"| Mod1
    AuthMW -->|"Rutas por Fraternidad (/api/tenant/*)"| TenantMW

    TenantMW --> Mod2
    TenantMW --> Mod3
    TenantMW --> Mod4
    TenantMW --> Mod5
    TenantMW --> Mod6

    CronJobs --> Mod1
    CronJobs --> Mod4

    Mod1 --> DBGlobal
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
