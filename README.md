<p align="center"><img src="docs/img/logo.png" alt="Imageniero's Ultra Off Road 2027" width="520"></p>

# Imageniero's Ultra Off Road 2027

Un homenaje en 3D a los arcades de carreras off-road de toda la vida: vista cenital, 8 coches por carrera, nitro, circuitos de tierra y un montón de eventos locos.

▶ **Jugar en el navegador:** https://imageniero.github.io/ultra-off-road-2027/
⬇ **Descargar para Windows (.exe portable):** [Releases](../../releases/latest)

![Portada](docs/img/portada.png)

## Qué trae
- **1–4 jugadores** en pantalla compartida, con teclado y/o mandos. Hasta **8 coches** por carrera.
- **11 circuitos**, entre ellos la *Torre del Vértigo*, con saltos y caídas a la pista de abajo.
- **Carrera rápida, Campeonato** (las copas desbloquean coches especiales) y **Modo Carrera** con mejoras.
- **Eventos especiales**: lluvia, tornado, kaiju, ovni, lluvia de meteoritos (dejan hoyos en la pista), vacas, helicóptero de la tele, tormenta de arena… y Imageniero DJ.
- **Música dinámica** de *El Mundo es Simulado (Off Road Remix)*, de Imageniero, con una sección y una mezcla distintas para cada circuito.
- **Contrarreloj** contra el coche fantasma de tu mejor vuelta.
- **También en el móvil**, con controles táctiles.
- **Tutorial** incluido.

| | |
|---|---|
| ![Dunas](docs/img/dunas.png) | ![Caldera](docs/img/caldera.png) |

## Controles
| | Teclado | Mando |
|---|---|---|
| Acelerar | W / ↑ | RT |
| Girar | A D / ← → | Stick izquierdo |
| Frenar | S / ↓ | LT |
| Nitro | Espacio | X / RB |
| Recolocar | R | Y |
| Pausa | Esc | Start |

En el móvil: palanca a la izquierda (el coche va hacia donde señalas) y botones de nitro y freno a la derecha. En *Opciones → Control táctil* puedes cambiar a volante + gas.

## Jugar en local
Abre `index.html` con doble clic (o sirve la carpeta con cualquier servidor estático). No hace falta instalar nada.

## Desarrollo
```
npm install
npm run build          # compila src/ en dist/game.js
npm run dev            # servidor de desarrollo en http://localhost:8123
```
`dist/music.js` contiene los stems de la música ya codificados; `dist/game.js` es el resultado de `npm run build`.

## Compilar el .exe
En Windows, con Node.js 20 o superior:
```
cd desktop
npm install
npm run dist           # genera desktop/dist/UltraOffRoad2027.exe
```
También se genera solo en GitHub: sube una etiqueta (`git tag v1.0.0 && git push --tags`) y el workflow *Release (exe + zip web)* adjunta el `.exe` y el zip de la versión web a la Release.

## Créditos
- Juego, código y circuitos: **Imageniero & Claude (Anthropic)**
- Música: **Imageniero** — *El Mundo es Simulado (Off Road Remix)*, exclusiva del juego — [www.imageniero.com](https://www.imageniero.com)
- Motor 3D: [three.js](https://threejs.org)

## Licencia
© Imageniero. Todos los derechos reservados salvo que se indique otra cosa. La música y las imágenes de Imageniero no pueden reutilizarse sin permiso.
