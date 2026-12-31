# Rediseño de Club H1

Prototipo en HTML, CSS y JavaScript. Es la referencia visual, no código para copiar tal cual: hay que pasarlo a React + TypeScript + Tailwind en `frontend/`.

Para verlo, desde la raíz del repo: `npx serve docs/rediseno` (necesita internet: baja three.js y las letras).

## Archivos
| Archivo | Qué es |
|---|---|
| `index.html`, `club.js` | Portada: club de noche |
| `canchas.html` | Horarios. `#padel-club` y `#quincho-club` |
| `plano.js` | Posición de cada espacio, en metros. Con `index.html#acomodar` se pueden arrastrar y copiar las posiciones |
| `escena.js` | Motor 3D. `window.OPC` le pasa la cámara y los eventos de cada pantalla |
| `comun.js` | Datos de muestra. `ocupado()` y `oc1()` son inventadas |
| `tipo.css` | Las reglas de letra que valen. Pisa los tamaños de los otros CSS |
| `TIPOGRAFIA.md` | Medidas, pesos y cambios de letra archivo por archivo |
| `img/` | Fotos, también para cuando no hay 3D |

## Qué está aprobado y qué no
- **Aprobado:** colores, tipografía y la idea de la portada (club de noche en 3D y su recorrido), con los cambios de la sección siguiente.
- **Aprobado (30/12/2026):** la pantalla de horarios, con el espacio al costado y los horarios al lado (`/canchas/padel` en la web).

## Cambios pedidos después del prototipo (29/12/2026)
El prototipo ya los muestra.

- **Logo:** el menú usa `img/menu-blanco.svg`: el mismo dibujo sin cuadro blanco, con la H, el 1 y la pelota en blanco y las barras en `#7587B2`. El pie usa `img/club-h1-fondo-negro.svg`, tal cual está en el zip. En la pestaña va `img/club-h1-icono.svg` (H y 1 en azul, barras claras y pelota, sobre blanco), que es `club-h1-perfil-instagram.svg` del zip `Logos H1 - Opcion 1 Outfit.zip`.
- **Distribución del club, confirmada:** cuatro canchas en vertical, una al lado de la otra; cruzando un pasillo, los quinchos en vertical; desde la última cancha hacia la derecha, a la altura de los quinchos, dos filas de locales enfrentadas que forman un pasillo.
- Sin palabras escritas sobre el piso del 3D: "Pádel" y "Quinchos" están solo en las opciones de abajo.
- "Ver disponibilidad" con una sola línea, en lugar de "Ver horarios" con dos barras.
- Sin "Con paredes de vidrio", sin la sección de pádel y quinchos y sin la del paseo comercial. En su lugar va "Paseo H1".
- **Al bajar por la portada se retoma la web actual** (`abajo.css`, `abajo.js`, `barra.css`): menú fijo, Paseo H1 con su frase y las fotos que pasan solas (sin barras de avance), una fila con lo que tiene el club, cómo reservar sobre negro, tres preguntas y un pie corto: logo, lugar y horario en dos renglones, WhatsApp y cómo llegar. Sin líneas que dividan las secciones.
- La fila del club lleva solo palabras, sin números ni horario: Canchas de pádel, Quinchos con parrilla, Estacionamiento, Zona comercial. En celular, esa fila y los tres pasos siguen uno al lado del otro, más chicos.
- Turnos y botones con los colores y el movimiento de la web actual.
- Días: siete a la vista desde hoy, en un solo renglón. Una flecha pasa a los siete siguientes (hoy se reserva hasta 14 días) y vuelve.
- Horarios: solo día y horario, sin "Por día" ni "Semana completa". Sin "Volver al club": se vuelve con el logo.
- Al reservar, el mismo panel muestra el turno elegido, sin ventana encima.

## Disponibilidad y reserva: el cambio de fondo
Hasta el paso 5 se podía reservar un `space_id` con un `slot_id`; ahora la API lo rechaza. La persona elige **tipo de espacio, día y hora**, y el sistema asigna cuál.

- Un horario está libre si queda al menos un espacio activo de ese tipo sin reserva en esa fecha y hora.
- Los turnos se agrupan por hora de inicio y fin, no por `slot_id`: cada espacio tiene los suyos.
- Propuesta: un endpoint que devuelva la disponibilidad por tipo para un rango de días y que `POST /bookings` acepte tipo + horario además del `space_id` actual. La asignación va en el backend. Si el espacio elegido se ocupa en el momento, se intenta con el siguiente; si no queda ninguno, `ErrSlotNotAvailable`.
- El índice único `unique_active_booking` sigue siendo la garantía final. En Postgres, una violación aborta la transacción: cada reintento necesita su savepoint o una transacción nueva.
- La respuesta pública no tiene que decir cuántos espacios quedan.
- El precio es único por tipo de espacio (decidido el 29/12/2026).
- Nadie elige un espacio puntual, tampoco el personal del club (decidido el 29/12/2026): las reservas manuales, los turnos fijos y los bloqueos de mantenimiento también van por tipo. El espacio asignado queda guardado, pero no se muestra.
- `booking_batches.space_id` es obligatorio: los turnos fijos y bloqueos por tipo necesitan una migración.

## Cuidados
1. No cambiar el pago, la sesión ni la seña de 20 minutos.
2. `three` por npm (probado con 0.184.0) y letras con `@fontsource-variable`. La CSP de `vercel.json` bloquea los CDN de scripts.
3. Cargar el 3D aparte, con `React.lazy`, y liberar la escena al salir (`dispose` de geometrías, materiales, texturas y renderer).
4. Sin WebGL: foto y los mismos botones (`sin3D` en `escena.js`).
5. Frenar la animación cuando no se ve o la pestaña está oculta. En celular, sombras más livianas. Mantener la unión de mallas (`juntar` en `club.js`): baja mucho el trabajo de la placa.
6. `e2e/booking.spec.ts` entra a `/canchas/padel` y busca los grupos "Seleccioná el día" y "Turnos" y el botón "Reservar turno". Mantener esos nombres accesibles o actualizar la prueba en el mismo PR.
7. Los turnos salen de la API, no de la lista fija de 12 a 23 ni con duración fija de una hora. Por ahora quedan los que ya tiene el sistema; se revisan más adelante (decidido el 29/12/2026).
8. La portada muestra solo pádel y quinchos, que es lo construido. Los otros tipos (`cancha_futbol`, `cancha_padbol`, `cancha_beach_voley`) existen en la base: no borrarlos. Cuando se construya uno, se rediseña la portada.
9. Las posiciones que se arrastran en `#acomodar` son una herramienta del prototipo. No pasarla a la app.

## Orden, un PR por paso
1. **Guía:** `DESIGN-SYSTEM.md` y esta carpeta.
2. **Backend:** disponibilidad por tipo y asignación automática, con pruebas.
3. **Base:** letra, colores, botones, menú, pie y logo con letra Outfit.
4. **Pantalla de horarios**, con la interfaz rediseñada y sin 3D todavía (foto).
5. **Panel por tipo de espacio:** reservas manuales, turnos fijos, bloqueos y precio. Se deja de mostrar el espacio asignado (también en Mis reservas y en el mail) y se cierra la reserva de un espacio puntual. En dos PR: primero el panel, el precio y lo que se muestra; cuando eso está en producción, se cierra la reserva por espacio, para no cortar un panel que haya quedado abierto.
6. **Escena 3D** como componente, con su versión sin 3D, sumada a horarios. Está en `frontend/src/components/scene/`: solo pádel y quincho, los otros tipos muestran su foto.
7. **Portada** club de noche. En dos PR: primero el club en 3D con las opciones, después lo que se ve al bajar y la lista de espacios solo para el personal.
8. **Resto de pantallas.** En dos PR: primero login, contraseña, perfil, Mis reservas y pago; después el panel.
9. **Limpieza:** paleta verde y componentes de la portada vieja sin uso.

## Pendiente del club, no frena el arranque
- Qué pasa con el turno y la seña si llueve (las canchas son al aire libre).
- Fotos propias, también de los locales del paseo: las de `img/` son de muestra. Las del paseo son imágenes del proyecto y en dos se lee el cartel "UNO".
- WhatsApp y link de Google Maps reales en `landing/content.ts`. La localidad es Fray Mamerto Esquiú.
- Probar el 3D en celulares reales, incluido uno viejo.
