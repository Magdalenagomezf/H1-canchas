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
- **Por rediseñar:** la interfaz de `canchas.html`. El botón blanco "Reservar turno" y las cajas de los horarios no convencen. Tienen que hacer juego con la portada: líneas finas y línea de luz en lo elegido.

## Cambios pedidos después del prototipo (29/12/2026)
Pisan lo que muestran los HTML de esta carpeta hasta que se actualicen.

**General**
- Logo: el del icono del zip `Logos H1 - Opcion 1 Outfit.zip` (carpeta `Club H1/3 Icono`), tal cual está. A confirmar cuál de los dos archivos.

**Portada**
- "Pádel" escrito en grande sobre el piso choca con "Reservá tu turno": hay que resolverlo.
- "Quinchos" se escribe una sola vez en la escena, no una por quincho.
- Distribución del club visto desde arriba (a confirmar con un dibujo): cuatro canchas en vertical, una al lado de la otra; debajo, pasando un pasillo, los quinchos en vertical; a la derecha, a la altura de los quinchos, dos filas de locales enfrentadas que forman un pasillo hacia los quinchos y el pádel.
- "Ver horarios" pasa a "Ver disponibilidad", sin las dos barras.
- Sacar "Con paredes de vidrio".
- Sacar la sección "Canchas de pádel y quinchos". En su lugar puede ir el paseo y sus locales, con fotos reales que todavía hay que sacar.
- "Reservás en tres pasos": sin el fondo azul.
- Sacar "Las canchas están dentro de un paseo comercial" y lo que sigue debajo.
- Revisar las preguntas frecuentes.

**Horarios**
- Sacar "Por día" y "Semana completa": queda solo la elección de día y horario.
- El botón "Volver al club" no convence.
- Rehacer el cuadro blanco que aparece al tocar "Reservar turno".

## Disponibilidad y reserva: el cambio de fondo
Hoy se reserva un `space_id` con un `slot_id`. En el diseño nuevo la persona elige **tipo de espacio, día y hora**, y el sistema asigna cuál.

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
6. `e2e/booking.spec.ts` entra a `/canchas/:id` y busca los grupos "Seleccioná el día" y "Turnos" y el botón "Reservar turno". Mantener esos nombres accesibles o actualizar la prueba en el mismo PR.
7. Los turnos salen de la API, no de la lista fija de 12 a 23 ni con duración fija de una hora. Por ahora quedan los que ya tiene el sistema; se revisan más adelante (decidido el 29/12/2026).
8. La portada muestra solo pádel y quinchos, que es lo construido. Los otros tipos (`cancha_futbol`, `cancha_padbol`, `cancha_beach_voley`) existen en la base: no borrarlos. Cuando se construya uno, se rediseña la portada.
9. Las posiciones que se arrastran en `#acomodar` son una herramienta del prototipo. No pasarla a la app.

## Orden, un PR por paso
1. **Guía:** `DESIGN-SYSTEM.md` y esta carpeta.
2. **Backend:** disponibilidad por tipo y asignación automática, con pruebas.
3. **Base:** letra, colores, botones, menú, pie y logo con letra Outfit.
4. **Pantalla de horarios**, con la interfaz rediseñada y sin 3D todavía (foto).
5. **Panel por tipo de espacio:** reservas manuales, turnos fijos, bloqueos y precio. Se deja de mostrar el espacio asignado (también en Mis reservas y en el mail) y se cierra la reserva de un espacio puntual.
6. **Escena 3D** como componente, con su versión sin 3D, sumada a horarios.
7. **Portada** club de noche.
8. **Resto de pantallas:** login, Mis reservas, perfil, pago y panel.
9. **Limpieza:** paleta verde y componentes de la portada vieja sin uso.

## Pendiente del club, no frena el arranque
- Distribución real de canchas y quinchos, y si las canchas tienen techo.
- Fotos propias: las de `img/` son de muestra y pueden verse marcas de otros lugares.
- WhatsApp y link de Google Maps reales en `landing/content.ts`. La localidad es Fray Mamerto Esquiú.
- Probar el 3D en celulares reales, incluido uno viejo.
