# Brain Smooch — UI actual y flujos

Descripción de la interfaz tal como está hoy, para rediseñarla. Al final hay un apartado
para escribir lo que se quiere cambiar.

## 1. Qué es el producto (contexto para el diseño)

App de autocontrol con YouTube para una sola persona en su PC con Windows + Firefox:

- Un **servicio local** (Python, `http://127.0.0.1:8765`) guarda la política, llama a un
  juez (LLM) y lleva el cupo diario.
- Una **extensión de Firefox** decide cada vídeo de YouTube con ese juez: **NO** (bloqueado),
  **LIMITADO** (se ve gastando un cupo diario, 30 min por defecto) o **LIBRE** (se ve).
- La **política** es un texto con criterios: qué va en NO / LIMITADO / LIBRE, reglas fijas
  («No a directos», «No a vídeos con etiqueta IA»), listas de canales y webs bloqueadas.
- Un **candado** con contraseña que guarda otra persona (el «custodio»): endurecer es libre;
  relajar (quitar bloqueos, subir el cupo, editar la política…) pide la contraseña.

Tono: personal, con humor (estatuas que se encienden, cohete de lanzamiento, contador de
horas bloqueadas comparado con el Imperio romano). Usuario único y técnico.

## 2. Superficies

| Superficie | Dónde | Tecnología |
|---|---|---|
| **Web local** (onboarding + panel) | `http://127.0.0.1:8765/` | TS sin framework (`h()` crea elementos), un CSS global (`extension/options/options.css`), router por hash |
| **UI dentro de YouTube** | inyectada en youtube.com | Shadow DOM cerrado (aislado del CSS de YouTube), sin `innerHTML` |
| **Página de web bloqueada** | `blocked.html` de la extensión | mismo CSS que la web local |
| **Lanzador** | página de opciones de la extensión | solo redirige a la web local o explica cómo arrancar el servicio |

Código: web local en `extension/src/options/` (vistas en `views/`, piezas en `components/`,
asistente en `wizard/`, textos en `i18n/{es,en,ca}.ts`). YouTube: `extension/src/ui/`
(panel de etiquetado), `src/enforce/` (capa del gate, píldora del cupo), `src/feed/`
(miniaturas del feed).

## 3. Estética actual

- «Neón sobre casi negro»: verde neón `#39ff8b` y naranja neón `#ff7a1a` sobre `#050607`,
  rojo `#ff3d5e` para NO. Colores de nivel: LIBRE = verde, LIMITADO = naranja, NO = rojo.
- Paneles enmarcados con **marcas en las esquinas** y un **número índice grande** (01, 02…),
  esquinas casi rectas (radio 2 px), resplandor (glow), scanlines y grano sutiles.
- Tipografía del sistema (Segoe UI Variable); títulos «display» condensados; datos en monoespaciada.
- Arte SVG en línea: **estatua del herrero** (modo manual), **estatua del robot** (modo IA),
  **cohete**. Las estatuas se encienden por segmentos (base, piernas, torso, brazos, cabeza)
  al avanzar la configuración.
- Animación de lanzamiento a pantalla completa (el cohete despega); se anula con
  `prefers-reduced-motion`.
- Barra superior fija: marca, índice de la sección actual y selector de idioma EN/ES/CA.
- Solo modo oscuro.

Quejas del usuario sobre la UI actual: no le gusta la estética; las pantallas son largas y
obligan a hacer scroll (quiere que **todo quepa en una pantalla**); los **cuadros de texto
no se ajustan a su contenido** (deberían crecer con el texto).

## 4. Mapa de la web local (rutas por hash)

| Ruta | Pantalla |
|---|---|
| `#` (vacío) | **Portada**: configuración (antes de lanzar) o **Dashboard** (después) |
| `#configurar` | Portada de configuración aunque ya esté lanzado |
| `#manual` | Configuración manual (editor de la política) |
| `#agentica` | Asistente con IA (4 pasos) |
| `#probar` | Probar política |
| `#calibracion` | Portada con scroll a la tarjeta de calibración |
| `#canales` | Listas de canales |
| `#webs` | Bloquear webs extra |
| `#custodio` | Custodio y contraseña (justo antes de lanzar) |
| `#candado` | Desbloquear / ajustes protegidos |
| `#kit` | Kit de recuperación imprimible |

Todas las pantallas interiores comparten cabecera: enlace «volver», antetítulo, título
grande, entradilla y, a veces, una estatua.

## 5. Pantallas de la web local

### 5.1 Portada antes de lanzar (`#`, `#configurar`)
- **Hero**: antetítulo, título, entradilla.
- **Tres cuadros numerados**:
  - **01 Configuración manual** — estatua del herrero (encendida según el progreso) → `#manual`.
  - **02 Configuración agéntica** — estatua del robot → `#agentica`.
  - **03 Lanzar** — cohete; **bloqueado** hasta tener «política guardada» y «webs revisadas»;
    al pulsarlo: si no hay contraseña → `#custodio`; si la hay → animación de lanzamiento →
    Dashboard.
- **Pasos previos al lanzamiento** (dos enlaces grandes):
  - **A Canales** (opcional) con contador de canales fijados → `#canales`.
  - **B Webs extra** con contador → `#webs`.
- **Checklist**: ✓ política guardada, ✓ webs revisadas (lo que desbloquea el cohete).
- Nota: manual y agéntico editan la misma política.
- **Herramientas** (debajo, también en el dashboard):
  - Enlace a **Probar política** (`#probar`).
  - Tarjeta **Juez en directo**: elegir juez (los que no tienen clave salen desactivados, con
    precio), niveles de información A–F, cuándo se revela el veredicto en el panel de YouTube
    («tras etiquetar» / «siempre») y umbral de confianza del bloqueo. Guarda al cambiar.
  - Tarjeta **Calibración** (ver 5.9).
- Pie: estado de conexión con el servicio y versión de la política.

El progreso (política guardada, webs revisadas, lanzado, luz de cada estatua) vive en el
`localStorage` del navegador, no en el servicio.

### 5.2 Configuración manual (`#manual`)
- Estatua del herrero que se enciende un 25 % por sección completada y al 100 % al guardar.
- **Formulario de la política**:
  - Instrucciones generales (texto largo).
  - Descripción de **LIBRE**, **LIMITADO** y **NO** (tres textos largos, con insignia de color).
  - **Reglas fijas** (interruptores): «🚫 No a vídeos de IA (etiqueta de YouTube)», «📡 No a directos».
  - **Preguntas auxiliares** (lista editable: id, tipo, instrucción).
  - **Listas de canales** (tablero de chips, ver 5.6).
- Alternativa **«YAML avanzado»**: editar el fichero tal cual.
- **✨ Editar con IA**: caja para una instrucción («quita lo de Fireship»); Claude devuelve la
  política editada + una línea de cambios; se reemplaza el borrador, con deshacer. No guarda.
- Botones: **🧪 Probar política** (abre el probador sobre el borrador) y **Guardar** (sube la
  versión; si la edición relaja, pide la sesión de administrador del candado).

### 5.3 Asistente con IA (`#agentica`) — 4 pasos con indicador de pasos clicable
1. **Describir**: el usuario escribe con sus palabras qué va en NO, LIMITADO y LIBRE.
2. **Borrador**: Claude redacta la política; se ve editable al lado del texto del usuario,
   con un recuadro «por qué este borrador» (razonamiento + lista de cambios) y ✨ Editar con IA.
3. **Afinar**: el probador de políticas (5.4) sobre el borrador. Con menos de 10 etiquetas
   de prueba se puede saltar.
4. **Guardar**: revisar el borrador final y guardarlo.

La estatua del robot se enciende 25/50/75/100 % por paso. Lo escrito se guarda en local
para no perderlo al cerrar la pestaña.

### 5.4 Probar política (`#probar`, y paso 3 del asistente, y desde el editor manual)
- Elegir juez y configuración → **estimación de coste** antes de evaluar.
- Evaluar sobre las etiquetas del usuario (split *dev*) → **métricas** (acierto, falsos
  LIBRE…) y **tabla de vídeos mal clasificados**.
- **Mejorar con IA**: Claude propone una versión revisada → se ve como **diff palabra a
  palabra** (tachado / resaltado) + changelog → aceptar o descartar → guardar.

### 5.5 Bloquear webs extra (`#webs`)
- Lista de dominios como **chips** con un campo «añadir» (bloquea también los subdominios).
- Guardar marca «webs revisadas» (paso B). Quitar una web es relajar (pide contraseña).

### 5.6 Canales (`#canales`, también dentro del editor manual)
- Tres listas de chips de color: **NO**, **LIMITADO**, **LIBRE**. Añadir por nombre, quitar,
  mover entre listas; un canal está en una sola lista.
- Son reglas fijas que se aplican antes del modelo. También se fijan desde YouTube (7.1).

### 5.7 Custodio (`#custodio`) — último paso antes del cohete
- Nombre de la persona de confianza, contraseña dos veces, espera opcional de 24 h para relajar.
- Después: imprimir el **kit de recuperación** y lanzar.

### 5.8 Kit de recuperación (`#kit`)
- Página imprimible: nombre del custodio, fecha, qué desbloquea la contraseña y cómo usarla,
  y **líneas en blanco para escribir la contraseña a mano** (nunca se imprime).

### 5.9 Calibración (tarjeta en la portada; `#calibracion`)
- Cuenta de **etiquetas pendientes** (las que el usuario pone en YouTube, con motivo opcional);
  con 20 o más, el panel de YouTube sugiere refrescar.
- **Refrescar política**: Claude propone una versión revisada a partir de esas etiquetas (y de
  una indicación libre opcional) → **diff + changelog** → aceptar (guarda una versión nueva y
  marca las etiquetas como incorporadas; las estatuas «laten») o descartar.
- **✨ Modificar con IA**: una instrucción sobre la política guardada; con una propuesta
  abierta, la misma caja corrige la propuesta.

### 5.10 Dashboard (portada después de lanzar)
- Hero «Sistema activo» con punto «en vivo».
- Las dos estatuas en pequeño + **rejilla de datos**: juez activo (y su config), webs
  bloqueadas, canales fijados, etiquetas pendientes, **cupo LIMITADO de hoy** (minutos que
  quedan / total), versión de la política.
- **Medidor del cupo** (barra), se refresca cada 15 s.
- Tarjetas:
  - **⏳ Tiempo bloqueado**: horas totales de vídeo bloqueado, nº de vídeos (y cuántos del
    feed de Shorts) y la lista «que es lo mismo que…»: N × la independencia de Catalunya
    (8 s), N × «Los porros no dura» (3:06), N partidas de LoL, % de los minutos del Kun en el
    Barça, % de las pelis españolas con Óscar, % de lo que se tardó en vibecodear esto,
    % del Imperio romano.
  - **🛡 Protección**: bloqueo en Firefox on/off, regla del feed de Shorts, minutos del cupo
    diario (con el medidor). Endurecer guarda al momento; relajar pide la sesión.
  - **🔒 Candado**: desbloquear con la contraseña (sesión de 10 min), volver a bloquear,
    espera opcional para relajar, solicitudes de relajación pendientes (cancelables), kit.
  - **Capas de Windows**: estado de las capas E1–E9 (✓ / ✗ / pendiente / necesita admin),
    últimos intentos de manipulación reparados, navegadores vistos o cerrados. Refresco cada 30 s.
- **Volver a abrir**: botones a manual, agéntico, probar, calibración, canales, webs y
  «ver la pantalla de configuración».

### 5.11 Candado (`#candado`)
- Tarjeta del candado + tarjeta de protección. Todos los avisos «necesita la contraseña»
  enlazan aquí.

### 5.12 Estados comunes
- Cargando (spinner con texto), avisos, errores del servicio («no se puede leer la política»…),
  «necesita la contraseña» con enlace a `#candado`, espera creciente tras 3 fallos de contraseña.

## 6. Flujos de la web local

1. **Primera configuración**: instalar la extensión → se abre la web → elegir idioma → 01
   manual **o** 02 agéntico (o ambos) → guardar política → (A canales, opcional) → B webs →
   el cohete se desbloquea → pulsar → custodio + contraseña → kit → lanzar (animación) →
   Dashboard.
2. **Uso diario**: mirar el Dashboard (cupo, tiempo bloqueado, etiquetas pendientes) →
   calibrar cuando hay muchas pendientes → aceptar la propuesta.
3. **Relajar algo**: intentar el cambio → aviso «necesita contraseña» → `#candado` →
   contraseña → 10 min de sesión → repetir el cambio (si hay espera de 24 h, queda como
   solicitud pendiente).
4. **Endurecer algo**: se aplica al momento, sin contraseña.

## 7. UI dentro de YouTube

### 7.1 Panel de etiquetado (flotante, abajo a la derecha, 260 px)
- Botones **NO / LIMITADO / LIBRE** (atajos Alt+1/2/3), campo «motivo» opcional.
- Estado de los niveles de información L1–L4 de la ficha del vídeo.
- Insignias **IA** y **LIVE** cuando aplican.
- Veredicto del modelo («Modelo: LIBRE · 87 %», regla aplicada, «✓ coincide / ✗ no coincide»
  con tu etiqueta); oculto hasta etiquetar si así está configurado.
- **📌 Canal → NO / LIM / LIBRE**: fija el canal del vídeo en una lista (otro clic lo quita).
- Contador de etiquetas pendientes (sugiere calibrar a partir de 20).
- Línea del cupo cuando el vídeo es LIMITADO («quedan 12:34 de 30 min»).
- Botón ⚙ → abre la web local.

### 7.2 Capa del gate (pantalla completa sobre el reproductor, el panel sigue usable)
| Estado | Contenido | Acciones |
|---|---|---|
| **Decidiendo…** | el vídeo está en pausa hasta el veredicto | Volver |
| **Vídeo bloqueado** (NO) | motivo (canal en lista NO / directo / etiqueta IA / «el juez lo clasifica como NO (87 %)») | **Marcar como error** (elige LIMITADO o LIBRE + motivo; queda pendiente para calibrar, no desbloquea), Volver, Inicio |
| **Cupo agotado** | «ya has visto tus 30 min», medidor, se renueva a medianoche | Volver, Inicio, Panel |
| **Sigue mañana** | vídeo largo: posición guardada | Volver, Inicio |
| **Feed de Shorts bloqueado** | pasar de un Short a otro está bloqueado | Volver, Inicio |
| **Servicio no disponible** / **Sin veredicto** / **No se pudo decidir** | falla cerrado; muestra el comando para arrancar el servicio | **Reintentar**, Volver |

### 7.3 Píldora del cupo
- Arriba, centrada, sobre los vídeos LIMITADO: «LIMITADO · quedan 12:34», baja cada segundo
  mientras el vídeo suena en la pestaña visible; en rojo con < 1 min; variante «gracia».
  No recibe clics.

### 7.4 Feed (portada, recomendados, búsqueda)
- La página carga normal. Cada miniatura nueva se **desenfoca un poco** con una etiqueta gris
  «…» delante del título mientras se analiza.
- Al decidir: etiqueta **NO** (rojo), **LIMITADO** (naranja) o **ILIMITADO** (verde) delante
  del título; las **NO** además tapan la miniatura con una imagen propia (personaje amarillo
  de *Smiling Friends*, `extension/assets/feed-blocked.webp`).
- Si algo falla, la miniatura se queda como la pinta YouTube (falla abierto).
- Estas etiquetas están en el DOM de YouTube (no en Shadow DOM), con clases `bsd-feed-*`.

### 7.5 Página de web bloqueada
- Antetítulo, título con efecto «glitch», el dominio bloqueado, por qué, botones «Volver» y
  «Abrir mi perfil (webs)».

## 8. Restricciones técnicas para el rediseño

- **Tres idiomas** (es, en, ca): ningún texto fijo en el código; todo sale de
  `i18n/{es,en,ca}.ts` (es es la referencia; si falta una clave en otro idioma, no compila).
- **Sin red externa**: la web local la sirve el propio servicio y debe funcionar sin
  internet → sin CDNs ni Google Fonts; fuentes del sistema o incluidas en el bundle.
- **Sin framework** hoy (TS + esbuild + un CSS). Se puede cambiar, pero el bundle se genera
  con `extension/build.mjs` hacia `service/app/web/static/`.
- **YouTube**: la UI inyectada va en **Shadow DOM cerrado** y **sin `innerHTML`**
  (YouTube usa Trusted Types); no puede romper el reproductor ni capturar clics de más.
- **Accesibilidad**: `prefers-reduced-motion` debe anular las animaciones; contraste suficiente.
- Cada pantalla llama a endpoints del servicio (`docs/api-contract.md`); el rediseño no
  debería cambiar los datos que se muestran, solo cómo.

## 9. Lo que quiero cambiar

(Rellenar: estética objetivo, referencias, qué pantallas fusionar para que todo quepa en una
pantalla, qué sobra, qué falta…)
