# Marcador de Taekwondo WT (Kyorugi)

Marcador electrónico funcional para combates de Taekwondo, basado en las reglas
de competición WT, pensado para operarse con mandos Xbox/PlayStation, teclado
y mouse durante un torneo real.

---

## 1. Tecnología utilizada y por qué

| Necesidad | Tecnología | Motivo |
|---|---|---|
| Interfaz | HTML + CSS + **JavaScript vanilla (ES Modules)**, sin framework | Se pidió explícitamente NO meter todo en un solo archivo. Los módulos ES nativos del navegador permiten separar responsabilidades sin necesitar un bundler (Webpack/Vite) ni una build previa: se abre `index.html` y funciona. |
| Mandos Xbox/PlayStation | **Gamepad API** (`navigator.getGamepads()`) | Es la única API real y estándar (W3C) que expone mandos físicos a una página web. No existe forma de acceder a un gamepad desde JS sin ella. |
| Teclado | `KeyboardEvent` nativo (`keydown`/`keyup`, usando `event.code`) | API estándar; `code` se usa en vez de `key` para que el mapeo sea independiente del idioma del teclado. |
| Temporizador | `setInterval` + `Date.now()` (recalculando contra un timestamp objetivo) | Evita el "drift" acumulado de un simple contador `segundos--`. |
| Sonidos | **Web Audio API** (`AudioContext`, osciladores) | Genera los sonidos por síntesis, sin depender de archivos de audio externos que no se pueden incluir de forma fiable en este entregable. Es trivial reemplazarlo por archivos `.mp3/.wav` propios si se prefiere. |
| Pantalla completa | **Fullscreen API** (`element.requestFullscreen()`) | Estándar de navegador. |
| Persistencia de configuración | `localStorage` | La app corre 100% en el navegador del operador; no requiere servidor ni base de datos para guardar la configuración de un equipo/torneo. |
| Exportar JSON/CSV | Generación de `Blob` + descarga | Nativo del navegador. |
| Exportar PDF | Reporte HTML imprimible + `window.print()` | Los navegadores **no exponen una API nativa para generar un PDF binario desde JavaScript sin una librería externa** (ej. jsPDF/pdf-lib). En vez de inventar una API inexistente, se genera un reporte HTML y se usa el diálogo de impresión del navegador, donde el operador elige "Guardar como PDF" (funciona 100% offline, sin instalar nada). Si se prefiere un PDF generado directamente sin diálogo, se puede integrar jsPDF fácilmente en `js/export/exportManager.js`. |

No se usó React/Vue ni backend: es una aplicación de un solo usuario (el equipo
de mesa) corriendo localmente en una laptop/PC durante el combate, por lo que
un framework y un servidor añadirían complejidad sin beneficio real.

---

## 2. Arquitectura

```
taekwondo-scoreboard/
├── index.html                  # Estructura de todas las pantallas
├── css/styles.css              # Tema visual (alto contraste, azul/rojo)
├── package.json                # Scripts de test
├── js/
│   ├── main.js                 # Punto de entrada: conecta todo con el DOM
│   ├── config/config.js        # Configuración editable + persistencia (localStorage)
│   ├── state/
│   │   ├── matchState.js       # Máquina de estados del combate
│   │   └── matchController.js  # "Cerebro": orquesta timer+scoring+votación+historial
│   ├── timer/timer.js          # Temporizador de cuenta regresiva
│   ├── scoring/scoring.js      # Traducción acción -> puntos, según reglamento configurado
│   ├── judges/judgeVoting.js   # Lógica de mayoría de jueces
│   ├── controls/
│   │   ├── gamepadManager.js   # Lectura de mandos (Gamepad API)
│   │   ├── keyboardManager.js  # Lectura de teclado
│   │   └── inputRouter.js      # Traduce (rol, acción) -> llamada al controller
│   ├── history/history.js      # Registro de acciones + deshacer
│   ├── audio/soundManager.js   # Sonidos sintetizados (Web Audio API)
│   ├── export/exportManager.js # Exportar JSON / CSV / PDF
│   └── tests/tests.js          # Pruebas automatizadas (ver sección 7)
```

**Principio de diseño (sección 36 del pedido):** el *motor* del marcador
(`matchController.js`, `matchState.js`, `judgeVoting.js`, `scoring.js`) no
contiene ningún valor fijo del reglamento. Todos los valores (puntos por tipo
de golpe, jueces requeridos, duración de rounds, criterio de empate) viven en
`config/config.js` y se pueden editar desde la pantalla de "Configuración
avanzada" sin tocar el código. Cambiar de un perfil "WT estándar" a uno
"Personalizado" es solo cambiar esos valores.

---

## 3. Cómo funciona la votación de jueces

Cada juez tiene un control (o tecla) asignado. Al presionar un botón, su voto
se agrupa por **color + tipo de golpe** (ej. "azul + patada al peto") dentro
de una ventana de tiempo configurable (por defecto 1.5s, en
`Configuración avanzada → Jueces`).

- 1 juez activo → se necesita 1 voto (se resuelve al instante).
- 2 jueces activos → se necesitan los 2 votos, coincidiendo en color y tipo.
- 3 jueces activos → se necesitan al menos 2 de 3 votos coincidentes.

Si al cerrarse la ventana no se alcanzó la mayoría, el punto se descarta y
**no se modifica el marcador**. Nunca se suma un punto por cada juez: los
jueces votan si la acción es válida, no puntúan individualmente.

La cantidad de jueces se pregunta **al inicio de cada round** y puede
cambiar entre rounds (Round 1 con 3 jueces, Round 2 con 1 juez, etc.).

---

## 4. Cómo se detectan los mandos Xbox/PlayStation y sus limitaciones reales

La Gamepad API tiene limitaciones que **no se pueden evitar desde el
navegador** (no son un descuido de esta implementación):

1. Un mando solo aparece en `navigator.getGamepads()` **después** de que el
   usuario presiona al menos un botón o mueve un stick en él (medida de
   privacidad del propio estándar web). Por eso la pantalla de "Controles"
   pide presionar un botón en cada mando antes de listarlos.
2. El navegador no expone marca/modelo de forma 100% fiable multiplataforma;
   solo un `id` de texto descriptivo (útil para mostrarlo en pantalla, no
   para lógica). El **mapeo de botones** (A/B/X/Y, LB/RB, etc.) sigue el
   "Standard Gamepad" del W3C cuando el navegador reconoce el mando como
   estándar, lo cual cubre la gran mayoría de mandos Xbox y PlayStation
   modernos conectados por USB o Bluetooth.
3. No existe un evento 100% fiable de desconexión instantánea en todos los
   sistemas operativos; se combina el evento `gamepaddisconnected` con
   verificación continua durante el sondeo (polling) de 60 veces por
   segundo (`requestAnimationFrame`).
4. Varios mandos simultáneos se manejan de forma nativa: cada mando tiene un
   `index` fijo mientras esté conectado, y la app permite asignar cada
   `index` a un rol (Juez 1/2/3/Operador) desde la pantalla de Controles.

---

## 5. Instalación y ejecución

No requiere instalación de dependencias para usarse: es HTML/CSS/JS puro.

### Opción A — abrir directamente
Abrir `index.html` con doble clic. Nota: algunos navegadores restringen
`type="module"` al abrir con `file://`; si ves un error de módulos en la
consola, usa la Opción B.

### Opción B — servidor local simple (recomendado)
```bash
cd taekwondo-scoreboard
npx http-server -p 8080 .
# o: python3 -m http.server 8080
```
Luego abrir `http://localhost:8080` en Chrome, Edge o Firefox.

### Ejecutar las pruebas automatizadas
Requiere Node.js 18+:
```bash
npm test
# equivalente a: node js/tests/tests.js
```

---

## 6. Manual rápido

### Conectar controles Xbox/PlayStation
1. Conecta el mando por USB o Bluetooth (empareja según tu sistema operativo).
2. En la app, ve a **Controles**.
3. Presiona cualquier botón en el mando: aparecerá en "Controles conectados".
4. En "Asignación de roles", elige si ese mando es Juez 1, Juez 2, Juez 3 u Operador.
5. Usa "Prueba de controles" para verificar que cada botón dispara la acción esperada antes del combate.

### Configurar jueces
- Al iniciar cada round, la app pregunta cuántos jueces participan (1, 2 o 3).
- Puedes cambiar esta cantidad round a round.

### Configurar un combate
1. En la pantalla inicial, completa nombre/club/país de cada competidor.
2. Define número de rounds, rounds necesarios para ganar, duración de round y descanso.
3. (Opcional) Entra a "Configuración avanzada" para ajustar puntuación, Golden Point, duración individual por round, sonidos, etc.
4. Pulsa "Continuar" y luego "Iniciar" el primer round.

### Controles del operador (pantalla de combate)
`▶ Iniciar` · `⏸ Pausar` · `▶ Reanudar` · `⏹ Finalizar round` · `↩ Deshacer`
(o `Ctrl+Z`) · `+5/-5 segundos` · `Gam-jeom Azul/Rojo` · `🔄 Reiniciar combate`
(con confirmación).

---

## 7. Pruebas realizadas

Ver `js/tests/tests.js`. Cubre los 8 casos pedidos en la sección 41 del
requerimiento (votación 3/2/1 juez, mayorías alcanzadas y no alcanzadas,
Gam-jeom, fin de round por tiempo, y finalización automática del combate
al ganar 2 rounds). Todas pasan (`npm test` → 18/18 aserciones OK).

---

## 8. Funcionalidades implementadas

Temporizador con ajuste manual · rounds y descansos configurables por
round · puntuación configurable (peto/cabeza/giro/puño) · Gam-jeom ·
votación de jueces por mayoría (1/2/3 jueces, configurable por round) ·
controles por Gamepad API (Xbox/PlayStation) con mapeo remapeable ·
control por teclado remapeable · historial completo con filtros ·
deshacer (Ctrl+Z y botón) · pausa/reanudación · Golden Point ·
determinación automática de ganador de round y de combate · estadísticas
por competidor · exportación JSON/CSV/PDF · pantalla completa · modo
operador vs. modo marcador · modo entrenamiento con prueba de controles ·
confirmaciones para acciones destructivas (reiniciar combate) ·
persistencia de configuración entre sesiones.

## 9. Funcionalidades que dependen de hardware/SO externo

- **Detección de mandos**: requiere que el sistema operativo ya tenga el
  mando emparejado/conectado (Bluetooth o USB) — el navegador no empareja
  dispositivos por sí mismo.
- **Exportar a PDF real (binario) sin diálogo de impresión**: requiere una
  librería adicional (jsPDF/pdf-lib) no incluida por defecto; se documenta
  la alternativa funcional (imprimir a PDF) en la sección 1.
- **Sonido de voz** (anuncios hablados): el toggle existe en configuración,
  pero no se incluye síntesis de voz por defecto; se puede conectar la
  Web Speech API (`speechSynthesis`) si el navegador la soporta.
