# Ultra Off Road 2027 — v0.8

Carreras todoterreno en estadio, vista general fija, 1–4 jugadores en local.

## Jugar
Abre `index.html` con doble clic (Chrome o Edge). No necesita instalación ni conexión.

## Controles
- Mando: RT o A acelerar · LT o B frenar/marcha atrás · X o RB nitro · Y recolocar · Start pausa
- Teclado: WASD o flechas · Espacio nitro · R recolocar · Esc pausa
- Varios jugadores: primero los mandos conectados, después teclado WASD y teclado flechas.

## Desarrollo
- Código en `src/`, juego empaquetado en `dist/game.js`.
- `npm install` y `npm run build` para regenerar el paquete.
- Pruebas: `index.html?track=N&auto` arranca una carrera con piloto automático.

## v0.9.0
- Circuito nuevo "El Ocho del Puente" (Copa Extrema): cruce a dos niveles. La cubierta es una capa aparte (`field.deck`); `world.heightAt(x,z,y)` elige capa según la altura del coche.
- Eventos especiales (`src/events.js`): lluvia, tornado, kaiju, espontáneo, ovni. Opción "Eventos especiales" (Desactivados/Pocos/Normales/Locura).
- Pruebas: `?event=rain|tornado|kaiju|streaker|ufo` fuerza un evento; `node tools/events.mjs <evento> <seg> <pista>`; `node tools/bridge.mjs`.

## v0.9.5 — Torre del Vértigo
Circuito multinivel: dos tramos de puente abiertos (sin vallas) con un hueco que se salta con rampa. Si te sales del puente o no llegas al otro lado, caes a la pista inferior y pierdes posición (≈0.45 vuelta). Incluido en la Copa Extrema. Soporta varios puentes por circuito (`gaps`, `lip`, `open` en tracks.js).

## v0.9.6 — Música dinámica ("El Mundo es Simulado", stems)
`dist/music.js` (generado con `tools/make_music.py` a partir de los 11 stems; 135 BPM, 6 secciones de 16 compases en bucle × 8 grupos de stems) + `src/music.js` (motor). Cada circuito usa una sección y una mezcla distintas (`TRACK_MUSIC`): cuenta atrás sin batería ni voz, carrera con la mezcla del circuito, evento especial (baja la voz, sube FX/cuerdas), última vuelta → sección "fin" a toda mezcla. Menú y resultados usan la sección tranquila. Opción "Música" en Opciones. `index.html` carga `dist/music.js` antes de `dist/game.js`.

## v0.9.8 — Bucles de música sin huecos + temática Imageniero
- El tempo real de la canción es ~136,3 BPM (no 135): los cortes anteriores caían a media negra. Ahora la rejilla es 136,34 y los puntos de bucle se afinan sobre transitorios reales, con empalme equal-power (`tools/make_music.py`, `tools/seamcheck.py` comprueba el empalme). Fundidos entre secciones equal-power y fase de compás conservada.
- Homenaje a Super Off Road: título "Imageniero's Ultra Off Road 2027" con retrato de Imageniero en el menú, patrocinadores/vallas "IMAGENIERO(.COM)" y un piloto rival llamado Imageniero.

## v0.9.9 — 5 eventos nuevos + más Imageniero
Eventos: Meteoritos (círculos rojos de aviso, cráteres), Vacas cruzando, Helicóptero de la tele (ventarrón y foco), Tormenta de arena (niebla + viento lateral) e **Imageniero DJ** (los coches botan al ritmo de la música —`Music.beatIn()`— y son más difíciles de controlar; sube batería/bajo de la mezcla). `?event=meteors|cows|heli|sand|dj` para forzarlos.
Imageniero: pantalla de resultados con su retrato (¡VICTORIA!/¡AL PODIO!/¡ÁNIMO!), coche especial "Imageniero Mk.I" (se desbloquea ganando una carrera en la Torre del Vértigo) y fondo ajedrezado en el retrato del título.

## v0.9.11 — Tutorial y salida
Menú "Tutorial" (★ hasta completarlo): 2 vueltas en el Óvalo de las Dunas, sin eventos, con 8 pasos guiados que se completan al hacer la acción (acelerar, girar, frenar, nitro, saltar, recolocar, eventos, competir). Opción "Salir" en el menú principal. Carpeta `desktop/` (Electron → .exe) y `PUBLICAR.md`.

## v0.9.12
- Tutorial: los pasos ya no se atascan (detección más laxa, el progreso no retrocede y cada paso de acción se da por bueno a los 15 s).
- Pantalla completa: ahora es un icono en la esquina inferior derecha (también F11).
- Portada: nuevo retrato de Imageniero al volante (ComfyUI, RealVisXL + inpaint) pegado al título.
- Meteoritos: dejan hoyos reales en el terreno (del color de la tierra de cada circuito) que hacen botar y frenan.
- Imageniero DJ: aparece en su mesa de mezclas con animación (scratch, cabeceo, luces, platos, ecualizador).

## v1.0.0
- **Contrarreloj con coche fantasma**: solo contra tu mejor vuelta, con la diferencia en directo. Un fantasma por circuito; los tiempos salen en Récords.
- **Controles táctiles** para móvil y tableta: palanca para apuntar hacia donde quieres ir (o modo volante + gas en Opciones), freno, nitro, recolocar y pausa. Menús y marcador adaptados.
- **Jugadores y controles**: elige qué mando o teclado lleva cada jugador (menú principal → Jugadores → aceptar).
- Cada mando conserva su jugador aunque otro se desconecte; si se cae uno, la carrera se pausa con un aviso.
- Esc, P y Start ponen y quitan la pausa. El juego se pausa solo al cambiar de pestaña.
- Con varios jugadores, cuando llega el primero los demás tienen 30 s para terminar.
- Las copas muestran su número real de carreras. Los récords de vuelta solo cuentan coches sin mejoras.
- Arranque más rápido (la música se carga en segundo plano), circuitos ya visitados guardados en memoria y menos de la mitad de órdenes de dibujo.
- Calidad automática: baja sola si el juego no va fluido.
- `node tools/test_v1.mjs`: pruebas automáticas.

## v1.0.1
- Táctil: botón GAS a la derecha del freno también en modo apuntar. Da el acelerador a fondo; la palanca sola sigue dosificando.
