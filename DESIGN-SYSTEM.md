# Club H1: guía de diseño

Reemplaza a la guía anterior (verde, Outfit y DM Serif). Actualizada el 29/12/2026.
Referencia visual: `docs/rediseno/index.html` y `docs/rediseno/canchas.html`. Medidas de letra: `docs/rediseno/TIPOGRAFIA.md`.

## Idea
El club visto desde arriba, de noche y en 3D, con gente jugando. Es lo único llamativo: todo lo demás es sobrio, recto y con mucho aire.

## Marca
- El sitio de reservas es **Club H1**. **Paseo H1** es la marca de los locales.
- En el menú va solo el H1 con la pelota: H y 1 en blanco, barras celestes. El logo completo va en el pie, de 200 px de ancho o más.
- Ubicación: Fray Mamerto Esquiú, Catamarca.

## Colores
| Nombre | Valor | Uso |
|---|---|---|
| `night` | `#04060C` | Fondo de la escena 3D |
| `black` | `#000000` | Fondo de página y paneles |
| `navy` | `#1B2E5A` | Azul de marca, superficies destacadas |
| `bar` | `#7587B2` | Celeste de las barras, turnos libres en la semana |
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
- Elemento propio: la **línea de luz**. Lo elegido se marca con una línea blanca que se enciende con brillo azul.
- El movimiento grande es solo del 3D. En la interfaz, transiciones de 200 a 700 ms.
- Con `prefers-reduced-motion`, sin animación automática.
- Foco de teclado visible: borde blanco de 2 px.

## Pantallas
**Portada `/`:** un rayo de luz abre la página y aparece el club completo. Al tocar "Pádel" la cámara se acerca a todas las canchas juntas; al tocar "Quinchos", al quincho. Recién ahí aparece "Ver horarios". Tocar de nuevo lo elegido, tocar el piso o Escape vuelve a la vista general. Más abajo: espacios, tres pasos, el complejo, preguntas y pie.

**Horarios:** el espacio en 3D y el selector al costado (abajo en celular), con vista "Por día" y "Semana completa". Elegir una hora mueve la pelota.

**Resto (login, Mis reservas, perfil, pago, panel):** mismos colores, letra y botones, sin 3D.

## Lo que NO va
- Decir cuántas canchas o quinchos hay, en ninguna parte. Tampoco "quedan 2" en un turno: está libre o está tachado.
- Elegir una cancha puntual, tampoco desde el panel. El sistema asigna una libre.
- Precio u horarios en la portada.
- Botones en caja azul, un botón "Ver todo el club", el texto "¿Qué reservás hoy?" o el nombre del deporte en letra gigante.
- Horarios dibujados sobre el piso o un control deslizante para la hora.
