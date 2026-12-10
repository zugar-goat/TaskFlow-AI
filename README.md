# TaskFlow AI

Aplicación de gestión de tareas en español con autenticación, roles, asistente con contexto autorizado, integración MCP y suscripciones Stripe exclusivamente en modo de prueba.

> Estado: base funcional inicial añadida al repositorio. Antes de presentarla como despliegue productivo, configura los servicios, ejecuta las pruebas indicadas y publica las URLs reales. Este repositorio no incluye credenciales ni un despliegue creado automáticamente.

## Objetivo e integrantes
- **Objetivo:** organizar tareas mediante interfaz conversacional y gestión visual, limitando el contexto a la cuenta autenticada.
- **Integrantes:** completar con nombres del equipo.
- **Repositorio:** https://github.com/zugar-goat/TaskFlow-AI
- **Producción:** pendiente de desplegar; añadir URL aquí.

## Arquitectura

```text
Navegador (Next.js / HTTPS)
  ├─ Registro, sesión HttpOnly, tareas y chat
  ├─ Chat IA (OpenAI) ── cliente interno de herramientas MCP
  ├─ /api/mcp (JSON-RPC 2.0: initialize, tools/list, tools/call)
  ├─ Stripe Checkout + webhook verificado
  ├─ PostgreSQL / Prisma: usuarios, roles, tareas, estado de suscripción
  └─ MongoDB: actividad/contexto de la cuenta
```

### Bases de datos
1. **PostgreSQL** (`DATABASE_URL`): fuente transaccional. `User` tiene rol y estado Stripe; `Task.userId` referencia `User.id` y tiene índice por usuario/fecha. Prisma ORM; toda lectura/escritura de tareas filtra por `userId` obtenido de la sesión, nunca del cliente.
2. **MongoDB** (`MONGODB_URI`, `MONGODB_DATABASE`): colección `activity`, eventos de actividad con `userId`, tipo, detalle y fecha. No hay relación referencial entre motores; el vínculo es el identificador de usuario PostgreSQL. Consultas de actividad siempre filtran por el `userId` autenticado. La pérdida de actividad no rompe el CRUD de tareas.

## Requisitos
- Node.js 20+, npm
- PostgreSQL y MongoDB accesibles (locales o administrados)
- OpenAI API key para habilitar respuestas del asistente
- Stripe en modo test para checkout/webhook

## Instalación local

```bash
npm install
cp .env.example .env
# Completa las variables localmente; nunca subas .env
npx prisma generate
npx prisma db push
npm run dev
```

La aplicación estará en `http://localhost:3000`. Las variables de `.env.example` son nombres/ejemplos no secretos. Define `SESSION_SECRET` con al menos 32 caracteres aleatorios. MongoDB se conecta bajo demanda cuando se registra actividad.

### Variables
- `DATABASE_URL`: URL PostgreSQL.
- `MONGODB_URI`, `MONGODB_DATABASE`: conexión y base Mongo.
- `APP_URL`: URL pública de la aplicación.
- `SESSION_SECRET`: secreto de firma de sesiones, solo servidor.
- `OPENAI_API_KEY`, `OPENAI_MODEL`: proveedor y modelo IA, solo servidor.
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID`: credenciales/precio Stripe de prueba, solo servidor.
- Para crear admin mediante `npm run db:seed`: `ADMIN_EMAIL` y `ADMIN_PASSWORD` (mínimo 12 caracteres), solo durante el seed. No hay alta pública de administradores.

## Autenticación, roles y autorización
- Registro/login con contraseñas bcrypt (factor 12) y cookie JWT HttpOnly, SameSite=Lax, Secure en producción, vencimiento de 7 días.
- `USER` es rol predeterminado. El rol `ADMIN` solo se asigna con seed/operación controlada en base de datos.
- Verificación de sesión en servidor en cada endpoint. Tareas se consultan/modifican/eliminan únicamente si coinciden `userId` y usuario autenticado. El MCP recibe la misma sesión de navegador y no acepta un ID de usuario suministrado por el cliente.
- `admin_task_summary` está restringida en servidor al rol ADMIN.

## Herramientas MCP
Endpoint: `POST /api/mcp`, protocolo JSON-RPC 2.0 y herramientas autenticadas; requiere cookie de sesión válida. `initialize` responde con versión `2024-11-05`; `tools/list` descubre el catálogo; `tools/call` ejecuta herramientas. El chat descubre su catálogo de operaciones configurado en servidor y usa las mismas operaciones protegidas (cliente IA integrado).

| Herramienta | Entradas | Salida | Permisos |
|---|---|---|---|
| `get_account` | `{}` | perfil propio, rol y estado de suscripción | usuario autenticado |
| `list_tasks` | `{completed?: boolean}` | hasta 100 tareas propias | usuario autenticado |
| `create_task` | `{title: string, description?: string}` | tarea creada | usuario autenticado; validar intención |
| `recent_activity` | `{limit?: 1..20}` | actividad propia de MongoDB | usuario autenticado |
| `admin_task_summary` | `{}` | conteos globales de tareas | solo ADMIN |

Errores MCP: JSON-RPC `-32600` solicitud inválida, `-32601` método desconocido, `-32602` argumentos inválidos, `-32001` sesión ausente; errores de ejecución retornan `isError: true`. Datos de herramientas serializados como contenido de texto y `structuredContent`. No se exponen secretos, hashes de contraseñas ni datos de otros usuarios. Limita la conectividad MCP a HTTPS y clientes de confianza al desplegar.

**Demostración local reproducible:** iniciar sesión en la app; desde DevTools/cliente HTTP autenticado enviar `POST /api/mcp` con `{ "jsonrpc":"2.0", "id":1, "method":"tools/list" }`; después `tools/call` con `params: {"name":"list_tasks","arguments":{}}`. Confirmar que `recent_activity` devuelve eventos propios y probar `admin_task_summary` como usuario normal (debe dar error) y como admin seed.

## Pagos (solo test)
1. Crear producto/precio recurrente en Stripe **test mode** y configurar `STRIPE_PRICE_ID` de prueba.
2. Configurar `STRIPE_SECRET_KEY=sk_test_...`; no aceptar claves live en esta entrega.
3. En desarrollo: `stripe listen --forward-to localhost:3000/api/billing/webhook`; guardar el `whsec_...` proporcionado en `STRIPE_WEBHOOK_SECRET`.
4. Iniciar sesión y usar “Ver plan (prueba)”. Stripe Checkout crea/recupera cliente, inicia suscripción y webhook firmado actualiza estado en PostgreSQL ante eventos `customer.subscription.created/updated/deleted`.
5. Usar únicamente tarjetas de prueba publicadas por Stripe (por ejemplo, la tarjeta de éxito `4242 4242 4242 4242`, fecha futura y CVC cualquiera) y datos ficticios. Nunca ingresar tarjeta real.

Para operación real habría que crear un precio live y sustituir credenciales de forma coordinada, habilitar HTTPS, revisar cumplimiento legal/fiscal, privacidad, cancelaciones, reembolsos, idempotencia/entrega duplicada de webhooks y monitoreo. Esta aplicación está configurada/documentada para pruebas, no cobros reales.

## Despliegue
Arquitectura sugerida: Next.js en Vercel; PostgreSQL y MongoDB administrados con backups y restricciones de red. Configura variables en el gestor de secretos de hosting, `APP_URL` HTTPS, dominios permitidos, webhook Stripe apuntando a `/api/billing/webhook` y las variables de test. Ejecuta `npx prisma db push` (o migraciones revisadas) durante el despliegue. Añade aquí URL de producción y evidencia una vez que el equipo despliegue; no se puede generar sin acceso/cuentas del proveedor.

## Pruebas y evidencia
No se incluyen credenciales de servicios ni se afirma que pruebas remotas o despliegue estén hechos. Antes de la revisión:
- [ ] Alta/login/logout, credenciales incorrectas y duplicado de email.
- [ ] Usuario A no puede listar/editar/eliminar tareas de B (esperar 404/ausencia).
- [ ] Validación de entradas vacías/largas y sesión ausente (401/400).
- [ ] CRUD verifica PostgreSQL; actividad MCP verifica MongoDB.
- [ ] `tools/list` descubre al menos seis herramientas? **Actual:** cinco herramientas; añadir una más para cumplir el hito de avance 3.
- [ ] Probar autorización de herramienta admin con USER y ADMIN.
- [ ] Asistente consulta datos reales autorizados; crear tarea solo ante solicitud clara.
- [ ] Stripe Checkout en modo test y eventos de suscripción mediante webhook verificado; firma inválida rechazada.
- [ ] Adjuntar capturas/video de flujos y respuestas MCP, sin exponer correo/tokens/secretos.

## Limitaciones conocidas
- Sin `OPENAI_API_KEY`, la interfaz devuelve un error de configuración explícito.
- Requiere provisionar dos bases de datos; no contiene servicios embebidos.
- MCP HTTP implementa initialize/list/call básicos y usa cookie de sesión; clientes MCP remotos deben gestionar autenticación compatible y HTTPS.
- Webhook procesa estados básicos de suscripción; producción requiere idempotencia y cubrir eventos adicionales.
- No hay tests automatizados todavía, moderación avanzada, límites de tasa ni panel administrativo.
- El despliegue de producción y la evidencia deben ser aportados por el equipo.

## Seguridad
Secretos solo en entorno servidor. No prefijar claves privadas con `NEXT_PUBLIC_`. Mantener HTTPS, backups, logs sin datos sensibles, actualizar dependencias y añadir rate limiting/CSP antes de exponer ampliamente el servicio.
