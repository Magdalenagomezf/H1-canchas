# Club H1: tipografía

Actualizada el 29/12/2026. Solo cambia la letra: colores, 3D y recorrido quedan como están.

## Las dos letras

| Letra | Para qué | Pesos |
|---|---|---|
| **Outfit** | Logo, títulos y subtítulos | Light 300 en títulos, Regular 400 en subtítulos |
| **Manrope** | Todo lo demás: texto, menú, botones, formularios, horarios, precios y tablas | 400, 500 y 600 |

Se eliminan DM Serif Display, JetBrains Mono y Archivo.

## Escala

| Elemento | Letra | Tamaño | Peso | Interlineado | Espaciado |
|---|---|---|---|---|---|
| Título de portada | Outfit | `clamp(2.75rem, 5.6vw, 6.5rem)` | 300 | 1.0 | -0.02em |
| Título de página | Outfit | `clamp(2.75rem, 5.6vw, 5.75rem)` | 300 | 1.0 | -0.02em |
| Título de sección | Outfit | `clamp(1.75rem, 3.4vw, 2.5rem)` | 300 | 1.15 | -0.01em |
| Subtítulo, título de tarjeta o modal | Outfit | 1.25 a 1.5rem | 400 | 1.25 | 0 |
| Texto | Manrope | 1rem | 400 | 1.55 | 0 |
| Botones | Manrope | 1rem (1.125rem en la acción de la portada) | 600 | 1.2 | 0 |
| Menú | Manrope | 0.9375rem | 500 | 1.2 | 0 |
| Preguntas frecuentes | Manrope | 1.125rem | 500 | 1.5 | 0 |
| Horarios, fechas y tablas | Manrope + `tabular-nums` | 1rem (0.9375rem en celular) | 500, 600 el elegido | 1.3 | 0 |
| Precio destacado | Manrope + `tabular-nums` | 1.5rem | 600 | 1.1 | 0 |
| Etiquetas y ayudas | Manrope | 0.875 a 1rem | 400 | 1.4 | 0 |

## Reglas

1. Outfit Light nunca por debajo de 28px. Entre 20 y 28px, Outfit Regular. Más chico, Manrope.
2. Títulos en minúscula normal ("Reservá tu turno"). Las mayúsculas separadas quedan solo para el logo.
3. Sobre una foto o el 3D, el título en Light necesita fondo oscuro detrás (degradado). Si no alcanza el contraste, subir a 400.
4. Horarios, precios y tablas siempre con `tabular-nums`: sin eso, las cifras de Manrope tienen anchos distintos y las columnas quedan torcidas.
5. Los campos de formulario, de 16px o más: con menos, el iPhone hace zoom al tocarlos.
6. Manrope tiene un solo ancho: sacar `font-expanded` y cualquier `font-stretch`.

## Cambios en `frontend/`

```bash
npm i @fontsource-variable/outfit @fontsource-variable/manrope
npm uninstall @fontsource/jetbrains-mono @fontsource-variable/archivo
```

**`src/main.tsx`**: sacar las líneas de JetBrains Mono y Archivo y dejar

```ts
import '@fontsource-variable/outfit';
import '@fontsource-variable/manrope';
```

**`src/index.css`**: borrar el `@import` de Google Fonts de la primera línea. En `body`, usar `font-family: var(--font-text);`. En `@theme`:

```css
--font-title: 'Outfit Variable', sans-serif;
--font-text: 'Manrope Variable', sans-serif;
--font-arch: var(--font-text); /* provisorio: borrar cuando no quede ningún font-arch */
--font-jb: var(--font-text); /* provisorio: borrar cuando no quede ningún font-jb */
```

**`tailwind.config.ts`**:

```ts
fontFamily: {
  sans: ["Manrope Variable", "sans-serif"],
  title: ["Outfit Variable", "sans-serif"],
},
```

**Componentes**

| Buscar | Cambiar por |
|---|---|
| Títulos grandes con `font-arch font-expanded ... font-extrabold uppercase` | `font-title font-light` + medidas de la escala, sin `uppercase` |
| Títulos chicos (`text-xl`, `text-2xl`) con `font-arch font-expanded font-bold uppercase` | `font-title font-normal`, sin `uppercase` |
| `font-jb` (días, horarios, etiquetas) | `font-sans font-medium tabular-nums` |
| `font-serif` en `SpaceCard.tsx` (precio) | `font-sans font-semibold tabular-nums` |
| Cualquier otro `font-arch` | `font-sans` |
| Texto del logo en `Navbar.tsx` y `LandingNav.tsx` | El SVG del logo (abajo) |

Con las fuentes instaladas ya no se piden a Google. Después se pueden sacar `fonts.googleapis.com` y `fonts.gstatic.com` de la CSP en `vercel.json`, si nada más los usa.

## Logo en la página

Archivos: `Logos H1 - Opcion 1 Outfit.zip`. Usar siempre el SVG; no escribir "Club H1" con la fuente.

- **Pestaña:** `3 Icono/club-h1-perfil-instagram.svg`, tal cual está, con su fondo blanco.
- **Menú, sobre negro:** `img/menu-blanco.svg`, el mismo dibujo con la H, el 1 y la pelota en blanco y las barras en `#7587B2`.
- **Pie de página:** logo completo (`2 Fondo negro/club-h1-fondo-negro.svg`), de 200px de ancho o más.
- **No usar `club-h1-fondo-negro.svg` en chico sobre la página oscura:** el azul marino casi no contrasta con el fondo.

## Para terminar

- `npm run build` sin errores y revisar en celular (375px) que ningún título se corte.
- Buscar `font-serif`, `font-jb`, `font-arch`, `font-expanded`, `DM Serif`, `JetBrains` y `Archivo`: no debería quedar ninguno.
