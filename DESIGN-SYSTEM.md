# Club H1: guía de diseño

Reemplaza a la guía anterior (verde, Outfit y DM Serif). Actualizada el 29/12/2026.
Referencia visual: `docs/rediseno/index.html` y `docs/rediseno/canchas.html`. Medidas de letra: `docs/rediseno/TIPOGRAFIA.md`.

## Idea
El club visto desde arriba, de noche y en 3D, con gente jugando. Es lo único llamativo: todo lo demás es sobrio, recto y con mucho aire.

## Marca
- El sitio de reservas es **Club H1**. **Paseo H1** es la marca de los locales.
- En el menú, sobre negro, va el icono sin cuadro, con la H, el 1 y la pelota en blanco y las barras en azul claro. El logo completo va en el pie, tal cual está en el zip, de 200 px de ancho o más.
- Ubicación: Fray Mamerto Esquiú, Catamarca.

## Colores
| Nombre | Valor | Uso |
|---|---|---|
| `night` | `#04060C` | Fondo de la escena 3D |
| `black` | `#000000` | Fondo de página y paneles |
| `navy` | `#1B2E5A` | Azul de marca, superficies destacadas |
| `bar` | `#7587B2` | Celeste de las barras |
| `accent` | `#3F66D4` | Luz azul y botones al pasar el mouse |
| `slot` | `#1A2132` | Turno libre |
| `line` | `#2B3244` | Líneas y bordes |
| `muted` | `#A9B1C4` | Texto secundario |
| `white` | `#FFFFFF` | Texto y selección |

Sin dorado y sin verde en la interfaz. Degradados solo para oscurecer detrás de un texto sobre el 3D o una foto.

## Letra
- **Outfit**: Light 300 en títulos (nunca por debajo de 28 px) y Regular 400 en subtítulos (20 a 24 px).
- **Manrope**: todo lo demás, en 400, 500 y 600. Texto de 16 px.
- Horarios, fechas y precios siempre con `tabular-nums`.
- Sin mayúsculas sostenidas. Nombres con tilde: Pádel, Quinchos.

## Forma y movimiento
- Esquinas rectas. Sin sombras en tarjetas.
- Zonas para tocar de 44 px de alto como mínimo.
- **Botones:** caja azul `#2B3F6B` con texto blanco; al pasar el mouse se iluminan y la flecha avanza. Las acciones secundarias son texto con una línea que crece desde la izquierda.
- **Menú:** fijo. Transparente sobre el 3D y negro al bajar, con el botón "Reservar".
- **Turnos:** libre en gris oscuro, reservado apagado y tachado, elegido en azul con la línea de luz.
- Elemento propio: la **línea de luz**. Lo elegido se marca con una línea blanca que se enciende con brillo azul.
- El movimiento grande es solo del 3D. En la interfaz, transiciones de 200 a 700 ms.
- Con `prefers-reduced-motion`, sin animación automática.
- Foco de teclado visible: borde blanco de 2 px.

## Pantallas
**Portada `/`:** un rayo de luz abre la página y aparece el club completo. Al tocar "Pádel" la cámara se acerca a todas las canchas juntas; al tocar "Quinchos", al quincho. Recién ahí aparece "Ver disponibilidad". Tocar de nuevo lo elegido, tocar el piso o Escape vuelve a la vista general. Más abajo: Paseo H1 sobre blanco (la única sección clara), cómo reservar, pocas preguntas y un pie corto. Sin líneas entre secciones.

**Horarios:** el espacio en 3D y el selector al costado (abajo en celular), para elegir día y horario. Elegir una hora mueve la pelota.

**Login, contraseña, perfil, Mis reservas y pago:** el mismo armado que horarios, con una foto en lugar del 3D: imagen y título a la izquierda (arriba en celular) y el contenido al lado. Sin cartel "H1/" encima del título.

**Panel:** mismos colores, letra y botones, sin foto ni 3D. Cada sección abre con su título y sus acciones (`PanelHeader`), las listas son filas que en el celular se apilan, y todo lo que no se puede deshacer pide confirmación (`ConfirmDialog`).

## Lo que NO va
- Decir cuántas canchas o quinchos hay, en ninguna parte. Tampoco "quedan 2" en un turno: está libre o está tachado.
- Elegir una cancha puntual, tampoco desde el panel. El sistema asigna una libre.
- Precio o turnos disponibles en la portada.
- Un botón "Ver todo el club", el texto "¿Qué reservás hoy?" o el nombre del deporte en letra gigante.
- Horarios dibujados sobre el piso o un control deslizante para la hora.
