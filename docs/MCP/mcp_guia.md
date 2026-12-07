# Guía del Servidor MCP (Model Context Protocol)

Este proyecto expone un servidor **MCP** usando el transporte oficial **Streamable HTTP** en modo **stateless** bajo la ruta `/mcp`, coexistiendo sin interferir con los endpoints REST (`/api/auth`, `/api/admin`, `/api/users`, `/api/health`).

- **Endpoint MCP:** `POST /mcp`
- **Transporte:** `StreamableHTTPServerTransport` (`sessionIdGenerator: undefined`)
- **Autenticación:** Header `x-api-key` validado contra `process.env.MCP_API_KEY` (si la variable no está definida en desarrollo local, permite el paso mostrando una advertencia en consola).

---

## 1. Lista de Tools implementadas

Todas las herramientas reutilizan directamente los servicios existentes (`admin.service.js` y `user.service.js`) sin duplicar consultas a Prisma.

### Módulo 1 — Administración de Plataforma (`admin.service.js`)

| Tool | Tipo | Descripción | Parámetros (Zod) |
| :--- | :--- | :--- | :--- |
| `listar_fraternidades` | Lectura | Lista todas las fraternidades con su danza, ciudad, asociación y última suscripción. | _(Sin parámetros)_ |
| `obtener_fraternidad` | Lectura | Obtiene el detalle completo de una fraternidad (roles, suscripciones, pagos y membresías). | `id` (`number`, entero positivo, **obligatorio**) |
| `listar_catalogos` | Lectura | Devuelve los catálogos base: danzas, ciudades y asociaciones. | _(Sin parámetros)_ |
| `listar_planes` | Lectura | Lista los planes de suscripción disponibles con límites y precios. | _(Sin parámetros)_ |
| `crear_danza` | Escritura | Crea una nueva danza folklórica en el catálogo base. | `nombre` (`string`, mín. 2 caracteres, **obligatorio**) |
| `cambiar_estado_fraternidad` | Gestión | Cambia el estado de una fraternidad, sincroniza su última suscripción y registra auditoría. | `fraternidadId` (`number`, entero positivo, **obligatorio**)<br>`nuevoEstado` (`"Activa" \| "Gracia" \| "Suspendida" \| "Baja"`, **obligatorio**)<br>`superAdminId` (`number`, entero positivo, opcional; si se omite usa el primer Super Admin) |
| `consultar_auditoria` | Lectura | Consulta los logs de auditoría más recientes con filtros opcionales. | `accion` (`string`, opcional)<br>`entidadAfectada` (`string`, opcional)<br>`limit` (`number`, entero entre 1 y 100, opcional, defecto `20`) |

### Módulo 2 — Usuarios (`user.service.js`)

| Tool | Tipo | Descripción | Parámetros (Zod) |
| :--- | :--- | :--- | :--- |
| `listar_usuarios` | Lectura | Lista todos los usuarios registrados (solo campos públicos, sin contraseña). | _(Sin parámetros)_ |
| `obtener_usuario` | Lectura | Obtiene los datos públicos de un usuario por su ID numérico. | `id` (`number`, entero positivo, **obligatorio**) |
| `crear_usuario` | Escritura | Crea un nuevo usuario con contraseña encriptada (`bcrypt`). | `name` (`string`, mín. 2 caracteres, **obligatorio**)<br>`email` (`string`, formato email, **obligatorio**)<br>`password` (`string`, mín. 6 caracteres, **obligatorio**)<br>`ci` (`string`, opcional)<br>`telefono` (`string`, opcional)<br>`esSuperAdmin` (`boolean`, opcional, defecto `false`) |

---

## 2. Cómo probarlo con MCP Inspector

### A. Prueba en entorno local

1. Levanta el servidor Express en una terminal:
   ```bash
   npm run dev
   ```
   _(Si tienes `MCP_API_KEY` configurado en `.env`, ten ese valor a mano; si no lo definiste, el endpoint permitirá el acceso local con un warning en consola)._

2. En otra terminal, ejecuta el inspector oficial de MCP:
   ```bash
   npx @modelcontextprotocol/inspector
   ```

3. En la interfaz web que se abre en el navegador:
   - **Transport Type:** `Streamable HTTP`
   - **URL:** `http://localhost:3000/mcp`
   - **Custom Headers (Authentication):** agrega el header:
     - Name: `x-api-key`
     - Value: `<tu-MCP_API_KEY>` _(solo obligatorio si definiste `MCP_API_KEY` en `.env`)_
   - Haz clic en **Connect**, luego ve a la pestaña **Tools** → **List Tools** y prueba ejecutar cualquier herramienta (por ejemplo, `listar_catalogos` o `listar_fraternidades`).

También puedes lanzar el inspector en modo CLI directamente contra local:
```bash
npx @modelcontextprotocol/inspector --cli http://localhost:3000/mcp --transport http --header "x-api-key: mi-clave-mcp-2026" --method tools/list
```

### B. Prueba en producción (Render)

1. En el panel de **Render** → tu Web Service → **Environment**, agrega la variable:
   ```env
   MCP_API_KEY=mi-clave-mcp-2026
   ```
2. Haz `git push` a tu rama desplegada (`main`) y espera a que Render termine el despliegue.
3. Ejecuta el inspector desde tu máquina local:
   ```bash
   npx @modelcontextprotocol/inspector
   ```
4. Configura en la interfaz web:
   - **Transport Type:** `Streamable HTTP`
   - **URL:** `https://tu-backend.onrender.com/mcp`
   - **Header:** `x-api-key: mi-clave-mcp-2026`

O vía CLI contra Render:
```bash
npx @modelcontextprotocol/inspector --cli https://tu-backend.onrender.com/mcp --transport http --header "x-api-key: mi-clave-mcp-2026" --method tools/list
```

---

## 3. Configuración JSON para clientes MCP

### VS Code (`.vscode/mcp.json`)

```json
{
  "servers": {
    "fraternidades-mcp": {
      "type": "http",
      "url": "https://tu-backend.onrender.com/mcp",
      "headers": {
        "x-api-key": "mi-clave-mcp-2026"
      }
    }
  }
}
```

### Cursor (`.cursor/mcp.json` o configuración global de Cursor)

```json
{
  "mcpServers": {
    "fraternidades-mcp": {
      "url": "https://tu-backend.onrender.com/mcp",
      "headers": {
        "x-api-key": "mi-clave-mcp-2026"
      }
    }
  }
}
```

### Claude Desktop (`claude_desktop_config.json`)

Para clientes de escritorio que conectan servidores HTTP remotos mediante el puente `mcp-remote`:

```json
{
  "mcpServers": {
    "fraternidades-mcp": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://tu-backend.onrender.com/mcp",
        "--header",
        "x-api-key:mi-clave-mcp-2026"
      ]
    }
  }
}
```

> **Tip para pruebas locales:** En cualquiera de los ejemplos anteriores, reemplaza `https://tu-backend.onrender.com/mcp` por `http://localhost:3000/mcp`.
