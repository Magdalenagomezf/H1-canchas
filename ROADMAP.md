# Roadmap H1 Canchas

Objetivo: inaugurar las canchas en 1 o 2 meses (estimado al 2026-11-09). La app ya está publicada en servidores gratuitos.

Cómo se usa este archivo:
- **Decisiones pendientes:** lo que hay que definir antes de poder implementar. Cuando se decide, se anota la decisión y se pasa a la épica.
- **Épicas:** grupos de tareas. Se separan en "antes de la inauguración" y "después".
- **Ideas sueltas:** para anotar rápido sin clasificar. Se ordenan más tarde.
- El estado técnico (endpoints, decisiones ya tomadas, bugs) vive en `RESUMEN-PROYECTO.md`.

---

## Decisiones pendientes

| # | Decisión | Afecta a |
|---|----------|----------|
| D1 | **Servidores para producción:** seguir en planes gratuitos o pasar a pagos. Los gratuitos suelen "dormirse" sin uso (la primera carga tarda y puede demorar el aviso de pago de Mercado Pago) y tienen límites de base de datos y backups. **Se decide 2 o 3 semanas antes de inaugurar** (2026-11-09): CI, QA y el pipeline se arman en los planes gratuitos; lo que conviene pagar es PROD. **Pasó el 2026-11-10:** Supabase pausó la base de QA tras una semana sin uso y el sitio dejó de funcionar hasta reanudarla a mano desde el dashboard (los datos no se pierden). En PROD eso dejaría la app caída sin aviso. | E3, E4 |
| D3 | **Cuenta de Mercado Pago del negocio** y **política de cancelación y devolución de la seña.** Propuesta (2026-11-09), **a validar con el cliente**: para inaugurar, nivel 1 (abajo). Opción a ofrecerle: devolución si se cancela con más de 24 h. Revisar si aplica la normativa de defensa del consumidor (p. ej. "botón de arrepentimiento") a una reserva con fecha fija. | E4 |
| D9 | **Precios por horario y días especiales** (a hablar con el cliente): ¿cobran distinto de noche (por la luz) o los fines de semana? ¿Hay feriados o días cerrados? Hoy cada cancha tiene un solo precio y todos los turnos abren todos los días. Si aplica, se crea una épica. | — |
| D10 | **Porcentaje de la seña** (a hablar con el cliente): hoy es 15% (`DEPOSIT_PERCENTAGE`), un valor puesto por defecto. | E4 |
| D11 | **Facturación** (a hablar con el cliente): ¿cómo factura el complejo? Si tiene que emitir comprobantes electrónicos (ARCA, ex AFIP), puede ser un tema grande. Primero saber si aplica; no implica hacerlo ya. | — |
| D12 | **Dominio propio** (a hablar con el cliente): conviene que lo registre él, a su nombre, en NIC Argentina con su clave fiscal. Un `.com.ar` sale $8.500 por año (registro y cada renovación, tabla de nic.ar consultada el 2026-11-16) y hay que renovarlo todos los años. **2026-11-16: todavía no lo van a comprar.** Mientras tanto no hay mails reales en PROD (Resend), ni Google publicado con origen propio. | E5, E18 |

---

## Antes de la inauguración

### E3. Pipeline y entornos QA y producción
**Terminada el 2026-11-12**, salvo D1 (servidores pagos o gratuitos), que se decide 2 o 3 semanas antes de inaugurar.

Orden decidido (2026-11-09): primero CI, después QA y PROD. Modelo: Continuous Delivery, como en el TP6 de la materia: QA se actualiza solo y a PROD solo pasa lo que se aprobó, en el horario que se elija.

**CI (no depende de qué servidores se elijan):**
- [x] GitHub Actions en cada PR: `go test` con un Postgres de servicio (así los tests de integración del repository dejan de saltearse) + build del frontend + lint.
- [x] Protección de rama en `main`: no se mergea con el CI en rojo. Hecho el 2026-11-09 (PR #1): ruleset sin bypass, todo cambio entra por PR, 0 aprobaciones, checks `Backend (vet + tests)` y `Frontend (lint + build)` obligatorios.

**Entornos** (D2 decidido el 2026-11-09: pipeline en GitHub Actions, como en Mallki):
- [ ] Decidir D1.
- [x] Entorno QA: decidido el 2026-11-10 que **lo que ya estaba publicado pasa a ser QA** (tiene datos de prueba). Secrets configurados en GitHub (ver `docs/DEPLOY.md`).
- [x] Entorno PROD: se crea ahora en planes gratuitos aunque después se mude por D1 (decidido el 2026-11-10). Arranca con credenciales de **prueba** de Mercado Pago, en una aplicación de MP propia, hasta decidir D3. Pasos en `docs/DEPLOY.md`.
- [x] Apagar el auto-deploy de los proveedores: solo el pipeline publica, y siempre el commit que se verificó (Render con `ref=<sha>` en el deploy hook, Vercel con su CLI desde el checkout del commit; `vercel.json` apaga los deploys por Git).
- [x] Pipeline (`.github/workflows/deploy.yml`, armado el 2026-11-10; corrió completo de QA a PROD el 2026-11-11 y el 2026-11-12) con las etapas del modelo de Mallki (TP6/TP7), en este orden:
  1. **Build + tests** (CI, en cada PR y en `main`): build del backend y del frontend, lint, tests unitarios (service, controllers, Vitest) y tests de la base (repository contra un Postgres descartable; no pueden correr contra QA porque borran y recrean la base).
  2. **Deploy a QA** del commit que pasó la etapa 1.
  3. **Integración contra QA**: smoke test (la app responde, la base está conectada y corre el commit esperado) + pruebas de API sin navegador (`frontend/e2e/api.spec.ts`, `npm run test:api`): códigos de estado, permisos por rol, conflicto de reserva (409) y el contrato del JSON que lee el front. Corren antes de los E2E, en QA y también en el CI de cada PR contra el stack descartable (decidido el 2026-11-11, igual que los E2E: se quedan en el PR porque frenan un cambio roto antes de `main`).
  4. **E2E contra QA** con Playwright.
  5. **Aprobación manual** (environment `production` de GitHub, con los secrets de PROD solo ahí).
  6. **Deploy a PROD** + smoke.
- [x] Si fallan el smoke, la integración o los E2E de QA, PROD queda salteado y ni pide aprobación (el job `production` tiene `needs: qa`).
- [x] `/health` devuelve el commit que está corriendo (y ahora sí consulta la base: 503 si no responde). Hecho el 2026-11-09.
- [x] Smoke test después de cada deploy (script `scripts/smoke.sh` hecho el 2026-11-09; enganchado al deploy el 2026-11-10, pasó contra QA y PROD el 2026-11-11): la app responde y con el commit esperado (no solo "está viva"). Con reintentos por el cold start.
- [x] **Keep-alive** mientras QA o PROD estén en planes gratuitos: `.github/workflows/keep-alive.yml` (2026-11-11) corre `scripts/smoke.sh` contra QA y PROD cada 3 días (despierta Render y hace una consulta real a Supabase), para que la base no se pause por inactividad. Motivo: pausa de QA del 2026-11-10 (ver D1). Solo sirve para Supabase: Render se duerme a los 15 min y se despierta solo. Si se pasa la base de PROD a pago (D1), se saca PROD de la matriz; sigue sirviendo para QA. Ojo: GitHub apaga los workflows programados tras 60 días sin actividad en el repo.
- [x] Documentar cómo se pasa un cambio de QA a PROD y cómo se vuelve atrás (rollback): `docs/DEPLOY.md` (2026-11-10).

Si se cambia de proveedor, el CI, los tests y el proceso sobreviven enteros; se rehace solo el paso de deploy, las variables y la migración de la base (`pg_dump`/`pg_restore`). Con dominio propio, las URLs de Google, Mercado Pago y CORS no cambian.

### E4. Pagos reales con Mercado Pago
- [ ] Decidir D3 con el cliente.
- [ ] Mostrar la política de cancelación **antes de pagar** la seña.

Niveles de devolución de la seña (de menor a mayor trabajo). Hoy, con la seña paga, el cliente no puede cancelar desde la app: lo hace el staff, y cualquier devolución es manual desde Mercado Pago.
1. **Lo actual + política visible.** El staff decide cada caso y devuelve a mano. Sin código, salvo el texto. ← propuesto para inaugurar.
2. **Regla de 24 h, devolución manual.** El cliente cancela solo; con más de 24 h, la reserva queda en "devolución pendiente" en el panel y el recepcionista la devuelve desde Mercado Pago y la marca como hecha.
3. **Regla de 24 h, devolución automática** por la API de Mercado Pago. Lo más caro: necesita manejar devoluciones rechazadas o sin respuesta (estado intermedio, reintentos, aviso al staff). Solo si el volumen lo justifica.
- [ ] Pasar de `sandbox_init_point` a `init_point` en producción (hoy `SpaceDetailPage` usa siempre la URL de pruebas).
- [ ] Credenciales reales y URL del webhook de producción.
- [ ] Probar un pago real chico de punta a punta.

### E5. Cuentas en producción
- [ ] Deploy de "Mail y cuentas" (ver la sección del mismo nombre en `RESUMEN-PROYECTO.md`): migraciones `009` y `010`, variables, dominio propio en Resend.
- [ ] Google Cloud: agregar el dominio de producción y publicar la app para que entren clientes reales (hoy solo entran los usuarios de prueba).
- [x] Restablecer contraseña por mail (2026-11-13). Link de un solo uso que vence en 1 hora, pantallas `/recuperar-contrasena` y `/restablecer-contrasena`. Falta aplicar la migración `011` en QA y PROD antes de deployar.
- [ ] **Cerrar el riesgo de vinculación de Google por email** (D7, decidido el 2026-11-09: opción A del riesgo aceptado en `RESUMEN-PROYECTO.md`). Al vincular Google a una cuenta existente, se borra su contraseña: quien se registró con un email ajeno pierde el acceso. Si la cuenta era legítima, el dueño sigue entrando con Google y puede volver a tener contraseña con "restablecer contraseña", así que conviene hacerlo **después** de esa tarea. Avisarle al usuario al vincular que su contraseña anterior dejó de funcionar. Al terminar, actualizar la sección del riesgo en `RESUMEN-PROYECTO.md`.

### E6. Cobros en el complejo: saldo de la cancha y ventas extra
**Hueco encontrado (2026-11-09):** el backend ya permite cobrar el saldo (link de Mercado Pago con `kind: "balance"`, o marcarlo pagado en efectivo, transferencia o posnet con `PATCH /bookings/:id/payment`), pero **el panel no tiene ninguna de las dos opciones**. Hoy no se puede registrar desde la app que alguien pagó la cancha completa. Es la base del cierre de caja (E7).

Diseño decidido (2026-11-09, D4):
- **Catálogo:** productos con nombre, precio y tipo (alquiler o venta). **Solo el admin** crea productos y cambia precios; el recepcionista solo los usa al cobrar (un precio mal cargado afecta lo que se cobra y el cierre de caja).
- **Sin control de stock** para inaugurar (queda en E16).
- **Consumos:** producto + cantidad + **precio del momento** (si el precio cambia, las cuentas viejas no). Pueden ir colgados de una reserva o sueltos (venta de mostrador).
- **Una cuenta por reserva:** saldo de la cancha + consumos, cobrados juntos con un solo botón "Cobrar": efectivo, transferencia, posnet o un solo link de Mercado Pago por el total.
- **Panel del recepcionista:** en cada reserva, botones rápidos ("+ Raqueta", "+ Pelotas", "+ Coca") y "Cobrar". Botón aparte "Venta de mostrador" para compras sin reserva, cobradas en el momento.
- Ojo: si se genera el link de Mercado Pago y después se agrega un consumo, el link queda con el monto viejo; hay que regenerarlo o avisar.

Tareas:
- [x] "Cobrar" el saldo desde el panel (2026-12-06). Botón "Cobrar $X" en cada fila de la lista del día, con efectivo, transferencia o posnet; la fila muestra "Pagada", "Seña paga · falta $X" o "Sin pagar · $X". En reservas manuales y turnos fijos cobra seña + saldo juntos (se crean sin nada pago); no aparece en bloqueos ni en reservas pendientes. La transferencia la confirma el recepcionista mirando la cuenta; el control está en el cierre de caja (E7). El link de Mercado Pago para el saldo queda para después (necesita refrescar la fila cuando llega el aviso de MP).
- [x] **Cobrar solo reservas confirmadas (2026-12-23):** el backend rechaza el cobro manual de una reserva cancelada, vencida o sin confirmar, y de un bloqueo de mantenimiento, con un mensaje que dice el motivo. Vale también si la cancelan justo mientras se está cobrando. Anular un cobro de una reserva ya cancelada sigue siendo posible, y los pagos de Mercado Pago no cambian.
- [ ] Catálogo de productos.
- [ ] Consumos en una reserva y venta de mostrador.
- [ ] Cobro conjunto (saldo + consumos), con un solo link de Mercado Pago por el total.

### E7. Cierre de caja y reportes
Decidido (2026-11-09, D5):
- **Por día de cobro** (lo que entró ese día), no por día de la reserva: así cuadra con el cajón y con Mercado Pago. Ejemplo: una seña pagada el lunes para el sábado cuenta el lunes.
- **Separado por medio de pago:** efectivo (lo que tiene que haber en el cajón), transferencia, posnet y Mercado Pago.
- **El recepcionista cierra y el admin revisa.**
- **Correcciones:** al cerrar, el día queda bloqueado para el recepcionista (no puede cargar ni modificar cobros de esa fecha). Solo el admin corrige, y cada corrección queda registrada (qué cambió, quién, cuándo y por qué); el cierre muestra que fue corregido. Si al recepcionista se le pasó algo, le avisa al admin.
- La vista "por día de reserva" (cuánto facturó cada día de canchas) va en el resumen mensual, como información para el negocio.

**Hueco encontrado (2026-11-09):** los pagos manuales no guardan fecha ni hora. Cuando el staff marca un pago en efectivo, `bookings` guarda estado, medio y quién (`*_status`, `*_method`, `*_recorded_by`), pero no cuándo. Solo los pagos de Mercado Pago quedan con fecha en `payments`. Sin eso no hay cierre por día de cobro.

**Corrección (2026-12-14):** los cobros manuales sí tenían fecha. Desde julio cada uno escribe una fila en `payments` (`created_at`). Lo que faltaba era el medio y quién cobró en esa fila, anular la fila al deshacer un cobro, que la fecha de Mercado Pago fuera la del pago y no la del link, y que el cobro y su fila se guardaran juntos.

**Decidido (2026-12-14):** los cobros anteriores al registro quedan **fuera del cierre de caja**, porque son de prueba. Antes de inaugurar se vacía la base de PROD (ver E19).

**Decidido (2026-12-14):** **un cierre por día para todo el complejo**, no por turno ni por recepcionista. Más simple; la contra es que una diferencia de efectivo no dice de quién es si atienden varios en el día. Se puede pasar a cierre por turno más adelante.

**Pendiente (hablar con el cliente):** si el cajón arranca el día con un **fondo para cambio** y si se **saca plata del cajón** durante el día (compras, retiros del dueño). Hoy el efectivo esperado es solo lo cobrado en efectivo; si existe alguna de las dos cosas, el cierre marca diferencias que no son reales. Se suma sin rehacer el cierre.

Tareas:
- [x] **Registro de cobros (2026-12-14):** una fila por cada plata que entra, con monto, medio, fecha y hora, y quién cobró (migración `012`). El cobro y su fila se guardan juntos; cobrar dos veces lo mismo (doble clic o dos recepcionistas a la vez) no duplica la fila, y deshacer un cobro anula su fila. Por ahora cubre seña y saldo: los consumos y la venta de mostrador se suman con E6.
- [x] **Cierre del día (2026-12-14):** pestaña "Caja" del panel. Muestra lo que entró por medio de pago; el recepcionista carga el efectivo contado (y una nota si hace falta) y ve la diferencia antes de confirmar. El cierre guarda una foto de lo esperado (migración `013`) y no se puede cerrar dos veces el mismo día ni un día que no llegó. Si después del cierre cambia un cobro de ese día, la pantalla lo avisa (lo resuelve el bloqueo de abajo).
- [ ] Revisión del cierre por el admin.
- [x] **Bloqueo del día cerrado y correcciones del admin con registro (2026-12-14):** con el día cerrado, el recepcionista no puede cobrar ni deshacer cobros de ese día (la app le dice que le avise al admin). El admin sí, escribiendo el motivo; cada corrección actualiza lo esperado del cierre y queda en el registro con qué cambió, quién, cuándo y por qué (migración `014`). El admin también puede recontar el efectivo con "Corregir cierre", que además suma los pagos de Mercado Pago que entraron después del cierre. El cierre muestra "Corregido" con la lista. **Anular cobro:** solo el admin, siempre con motivo (si el recepcionista se equivoca de reserva o de medio, le avisa al admin); no se puede anular un pago de Mercado Pago. Lo anulado queda en el registro con quién y por qué, y la caja de ese día lo muestra en "Anulados" (migración `015`).
- [ ] Exportar el cierre a PDF.
- [ ] Resumen del mes (incluye la vista por día de reserva).

### E8. Legal y seguridad
D6 decidido (2026-11-09): las dos cosas, lo legal y lo técnico. Checklist armado a partir del estado del código a esa fecha; se puede completar con un test de seguridad externo.

**Lo que ya está bien:**
- Contraseñas guardadas con bcrypt (costo 12), nunca en texto plano.
- CORS limitado a un solo origen (`ALLOWED_ORIGIN`).
- El webhook de Mercado Pago no confía en lo que le mandan: vuelve a consultar el pago a la API de Mercado Pago.
- Los datos de tarjeta nunca pasan por la app: los maneja Mercado Pago.
- Login con Google verificado del lado del backend (firma, audiencia, emisor y email verificado).
- Permisos por rol en el backend (`RequireRole`), no solo escondiendo botones en el frontend.
- Los `.env` no se suben a git.

**Imprescindible antes de inaugurar:**
- [ ] **Términos y condiciones** y **Política de privacidad**: Google los puede pedir al publicar la app, y la app guarda nombre, teléfono y email, alcanzados por la Ley 25.326 de protección de datos personales. Incluir la política de cancelación (D3). Conviene que lo revise alguien con conocimiento legal.
- [x] **Límite de intentos** en login, registro, login con Google y restablecer contraseña (2026-12-16). Login: 5 intentos por teléfono cada 15 minutos (un login correcto vuelve a cero); un teléfono sin cuenta se bloquea igual, así la respuesta no revela si existe. Todo `/auth` (registro, login con Google y restablecer contraseña incluidos): 300 pedidos por minuto por IP, un freno contra avalanchas; restablecer contraseña además mantiene su límite de un mail cada 2 minutos. Pasado el límite, la app muestra "Demasiados intentos. Probá de nuevo en N minutos." Limitaciones aceptadas: los contadores viven en memoria (un reinicio del servidor los borra; si algún día hay más de un servidor, cada uno cuenta por su lado), la IP se puede falsear (por eso la barrera real es el límite por teléfono), y alguien que sepa el teléfono de otro puede dejarlo 15 minutos sin poder entrar con contraseña.
- [ ] **Backups de la base de PROD**, y probar al menos una vez que se pueden restaurar. Revisar qué incluye el plan del proveedor elegido (D1).
- [x] **Contraseña mínima de 8 caracteres** (2026-12-23; antes 6) al registrarse, crear cuentas de staff y restablecer. Las cuentas que ya tenían una más corta siguen entrando.
- [ ] **Contraseñas fuertes para las cuentas de staff** de PROD: se cargan en la puesta en marcha (E19).
- [ ] **Secretos de PROD:** solo en las variables del proveedor y en el environment `production` de GitHub. Rotar cualquiera que se haya compartido o pegado en un chat.
- [x] **Dependencias con vulnerabilidades conocidas** (2026-12-23): `govulncheck` (Go) y `npm audit` (frontend) corren todos los lunes y en cada PR que cambia dependencias, en un workflow aparte para no frenar deploys (ver `docs/DEPLOY.md`). Se actualizaron las que ya tenían avisos. Falta prender Dependabot en la configuración de GitHub.
- [ ] Cerrar el riesgo de vinculación de Google por email (ver E5).

**Conveniente:**
- [ ] **Sesiones de staff dado de baja:** hoy un token sigue valiendo hasta 24 h aunque se desactive el usuario. Para el staff conviene que el backend chequee en cada pedido que el usuario siga activo.
- [x] **Headers de seguridad** (HSTS, `X-Content-Type-Options`, `X-Frame-Options` o CSP), en Vercel y en el backend (2026-12-16). El backend manda la política más estricta (solo responde JSON). En Vercel (`frontend/vercel.json`) la CSP arrancó en modo "solo reportar" (el navegador avisa en la consola lo que bloquearía, sin bloquear) y después se activó (ver abajo).
- [x] **Activar la CSP del frontend** (2026-12-16): en QA no hubo ningún aviso en inicio, login con el botón de Google, lista de canchas y detalle de una cancha (el panel no se revisó con sesión iniciada). Si cambia la dirección de la API (dominio propio, otro servidor), agregarla en `connect-src` antes, o la app deja de poder hablar con el backend.
- [ ] **Escaneo de seguridad automático** contra **QA**, nunca contra PROD: por ejemplo, el baseline scan de OWASP ZAP, que es gratuito y busca problemas comunes.
- [ ] Revisar que los errores no muestren información interna y que los logs no guarden datos sensibles (contraseñas, tokens).

### E9. Calidad
- [x] Arreglar los errores de lint que ya existían (eran 11). Hecho el 2026-11-09 (PR #1).
- [x] Tests unitarios del frontend con **Vitest**, solo de lógica pura (no pantallas). Hecho el 2026-11-09: fechas y horas en `src/lib/dates.ts` y perfil en `src/lib/profile.ts`, corren en el CI.
- [x] E2E con **Playwright** (2026-11-09): entrar (y contraseña incorrecta), registrarse y reservar hasta llegar a Mercado Pago, reserva manual desde el panel. Corren en el CI contra un entorno descartable; cada test crea y limpia sus datos. Ya encontraron un bug: un turno sin horario dejaba en blanco la página de la cancha.
- [x] Apuntar los mismos E2E a QA (etapa 4 del pipeline; cambian solo `E2E_BASE_URL`, `E2E_API_URL` y el admin de QA en secrets). Corren en cada deploy desde el 2026-11-11. Más adelante, sumar el cierre de caja.
- [x] Decidir si el E2E local del CI se mantiene o se saca para quedar igual al modelo de Mallki: decidido el 2026-11-11 que **se mantiene**, porque frena un cambio roto antes de `main` (ver E3, etapa 3).
- [ ] Revisar que los tests del backend sigan cubriendo lo nuevo (hoy: service 82%, controllers 45%, repository 63%).
- [ ] Verificar mobile (375px y 768px).
- [ ] Probar el panel a mano (reserva manual, turno fijo, bloqueo, cancelar) y el flujo de reserva hasta el pago.
- [ ] Menores pendientes de la revisión de código (ver "Pendientes técnicos" en `RESUMEN-PROYECTO.md`).

### E10. Contenido y documentación
- [ ] Fotos faltantes (hero, "El complejo", padbol y beach vóley).
- [ ] Datos reales en `content.ts`: WhatsApp, link de Google Maps, dirección y cantidades.
- [ ] Reescribir `README.md` (hoy desactualizado).
- [x] Rehacer `DESIGN-SYSTEM.md` con el diseño nuevo de Club H1 (2026-12-29). El plan del rediseño está en `docs/rediseno/LEEME.md`.
- [ ] Borrar `frontend/README.md` (plantilla de Vite).

### E18. Monitoreo de PROD y dominio propio
- [ ] **Dominio propio** (p. ej. `h1canchas.com.ar`), **pendiente de D12** (2026-11-16: el cliente todavía no lo compra). Cuando exista: verificarlo en Resend, cambiar `EMAIL_FROM` y cargar `RESEND_API_KEY` en PROD. Lo necesitan Resend (dominio verificado, para no caer en spam), Google Cloud (origen autorizado) y Mercado Pago (webhook y URLs de vuelta). Con dominio propio, cambiar de servidor no obliga a cambiar esas URLs.
- [ ] **Aviso si la app se cae:** monitor de disponibilidad gratuito (p. ej. UptimeRobot) contra `/health` de PROD, con aviso por mail.
- [ ] **Aviso de errores:** herramienta tipo Sentry en backend y frontend, para enterarse de un error con su detalle antes de que un cliente se queje.

### E19. Puesta en marcha
- [ ] **Vaciar los datos de prueba de PROD** antes de cargar los reales (decidido el 2026-12-14): backup primero, y conservar lo que hace falta para arrancar (cuenta de admin, canchas y horarios). Con un script revisado, no a mano.
- [ ] **Carga de datos reales en PROD:** canchas, horarios, precios (D9), productos (E6) y cuentas del staff con contraseñas fuertes.
- [ ] **Guía corta para el recepcionista:** cómo reservar a mano, cobrar, cargar consumos y cerrar la caja.
- [ ] **Plan B si la app se cae** en plena jornada: cómo se anotan las reservas y los cobros (aunque sea en una planilla) para cargarlos después.

---

## Después de la inauguración

### E11. Avisos al cliente
Recordatorios de la reserva y mails de cancelación y de vencimiento, reusando el `EmailSender`.

### E12. Promociones para clientes frecuentes

### E13. Torneos y ranking

### E14. Partidos abiertos
Buscar jugadores con un ranking parecido. Quien reserva una cancha a cierta hora puede abrirla para que otros se sumen hasta completar la cantidad de jugadores.

### E15. Paginación
En `GET /bookings`, `GET /admin/bookings` y `GET /spaces`. Hace falta cuando crezca la cantidad de reservas.

### E16. Stock de productos
Control de stock del catálogo de E6: cantidades, compras al proveedor, ajustes por rotura o pérdida, aviso cuando se acaba y no alquilar lo que está en uso. Descartado para la inauguración (2026-11-09).

### E17. Más guardianes de calidad
- Umbral de cobertura en el CI, anclado a la medición real (no un número alto "porque sí").
- Análisis estático con CodeQL: busca vulnerabilidades leyendo el código. Gratis en repos públicos.

---

## Descartado por ahora
Para no volver a discutirlo sin un motivo nuevo:
- **Imágenes Docker y "build once, deploy many":** Vercel y Render construyen desde el repo, y `go.sum` y `package-lock.json` fijan las dependencias. Mucho trabajo para un riesgo chico a esta escala.
- **Blue-green, canary y feature flags:** pocos usuarios; una caída corta cuesta poco. Se reconsidera si el negocio crece.
- **Mutation testing:** solo como ejercicio puntual, no en el pipeline.

---

## Ideas sueltas

---

## Hecho
- **Mail y cuentas** (2026-11-09): mail de confirmación, login con Google, "Mi perfil", teléfono obligatorio para reservar. Falta solo su deploy (E5).
