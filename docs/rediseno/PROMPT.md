Vamos a pasar el rediseño de Club H1 a esta app. El diseño ya está decidido y está en el repo.

Antes de tocar nada, leé en este orden:
1. CLAUDE.md
2. DESIGN-SYSTEM.md (la versión nueva)
3. docs/rediseno/LEEME.md
4. docs/rediseno/TIPOGRAFIA.md
5. El prototipo: docs/rediseno/index.html, club.js, canchas.html, escena.js y tipo.css

Después mirá el código actual de frontend/src y cómo se crean las reservas en el backend.

Reglas:
- La portada, el recorrido, los colores y la tipografía están aprobados. No los rediseñes.
- La interfaz de la pantalla de horarios sí hay que rediseñarla. Cuando lleguemos a ese paso, mostrame 2 opciones funcionando antes de elegir. Tienen que hacer juego con la portada.
- Nunca mostrar cuántas canchas o quinchos hay, ni dejar elegir una cancha puntual.
- No cambies el pago, la sesión ni el tiempo para pagar la seña.
- Trabajá en una rama nueva por paso y un PR por paso, en el orden de LEEME.md. No sigas con el siguiente hasta que yo apruebe.
- En cada paso corré lint, tests y build, y contame qué probaste y qué no.
- No hagas merge, no apliques migraciones y no despliegues sin que te lo pida.
- Si algo del código contradice al diseño, preguntame en vez de decidir solo.

Ahora no escribas código. Pasame el plan: qué archivos cambian en cada paso, qué riesgos ves y qué dudas tenés. Cuando te diga que sí, empezá por el paso 1.
