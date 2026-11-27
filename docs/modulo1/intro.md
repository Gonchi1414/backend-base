Para documentar y diseñar correctamente el **Módulo 1 (Administración Global / Super Admin)**, no necesitas llenar el proyecto de diagramas redundantes; con **4 diagramas clave** cubres tanto la lógica de negocio como la estructura técnica:

### 1. Diagrama de Casos de Uso

Define el alcance exacto de lo que puede hacer el **Super Admin** (y procesos automáticos del sistema, como el vencimiento de planes).

* **Qué debe incluir:** Gestión de otros Super Admins, alta/edición de fraternidades, asignación del primer Presidente (dueño del tenant), gestión de planes/suscripciones, suspensión manual de cuentas y consulta de logs de auditoría.

### 2. Diagrama Entidad-Relación (DER) específico del Módulo 1

Expande el DER general enfocándose solo en las tablas globales y de configuración que no dependen de un fraterno:

* **Tablas clave:** `SUPER_ADMIN` (o `USUARIO`), `FRATERNIDAD`, `PLAN`, `SUSCRIPCION`, `HISTORIAL_PAGOS_PLATAFORMA`, `AUDITORIA_LOG` y catálogos base (`DANZA`, `ASOCIACION`, `CIUDAD`).

### 3. Diagrama de Secuencia (Flujo de Onboarding)

Es el diagrama más importante a nivel de desarrollo para este módulo, porque muestra la cadena de acciones al dar de alta una nueva fraternidad:

1. El Super Admin registra los datos de la fraternidad y elige un plan.
2. El Backend crea el registro del *tenant* y siembra automáticamente los **roles por defecto** (Presidente, Tesorero, Guía, Fraterno).
3. El sistema crea o vincula al usuario que será el primer **Presidente**.
4. Se dispara un correo o mensaje de WhatsApp con el enlace de activación de cuenta.

### 4. Diagrama de Estados (Ciclo de Vida de la Suscripción)

Indispensable para programar los *middlewares* o guardias de acceso que bloquean a una fraternidad si deja de pagar o se da de baja.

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
