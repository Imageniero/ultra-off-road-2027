// Ultra Off Road 2027 — punto de entrada y flujo de juego.
import * as THREE from 'three';
import { TRACKS } from './tracks.js';
import { createWorld, fitCamera, loadDetail } from './world.js';
import { buildTrack } from './track.js';
import { Race, PRIZES } from './race.js';
import { COLORS, UPGRADES, NITRO_PRICE, upgradePrice, MODELS, buildTruckMesh, loadPaint } from './truck.js';
import { Sound } from './fx.js';
import { EVENT_LEVELS } from './events.js';
import { pollUI, clearUI, pushUI, padCount, deviceName, setTextMode, assignDevices, lostPlayer, DEVICES, optionName } from './input.js';
import { initTouch, touchOn, setTouchMode, touchHud, touchRelease } from './touch.js';
import { GhostRun, getGhost, clearGhosts } from './ghost.js';
import { Music, MENU_MIX, FIN_MIX, trackMusic } from './music.js';
import { esc, tutShow, showMenu, hideMenu, menuActive, menuInput, refreshMenu, hudShow, hudUpdate, loading, money, fmtTime } from './ui.js';

const VERSION = '1.0.1';
const SAVE_KEY = 'ultra-offroad-2027-save';
const params = new URLSearchParams(location.search);

// ---------- datos de modos ----------
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
const CUP_BONUS = [40000, 25000, 15000, 10000, 6000, 4000, 2000, 1000];
const BASE_NITRO = 5;
const CUPS = [
  { name: 'Copa Polvo', tracks: ['dunas', 'pinar', 'canon'], unlock: 'coupe' },
  { name: 'Copa Barro', tracks: ['cienaga', 'bahia', 'sabana'], unlock: 'muscle' },
  { name: 'Copa Extrema', tracks: ['ventisca', 'caldera', 'rusa', 'ocho', 'torre'], unlock: 'monster' },
];
const trackIdx = (id) => TRACKS.findIndex((t) => t.id === id);
const modelIdx = (key) => MODELS.findIndex((m) => m.key === key);
const SPECIAL = { coupe: 'Gana la Copa Polvo', muscle: 'Gana la Copa Barro', monster: 'Gana la Copa Extrema', buggy: 'Gana las tres copas', imageniero: 'Gana una carrera en la Torre del Vértigo' };

// ---------- guardado ----------
const newProfile = (i) => ({ name: '', color: i, model: 0 });
const newCareerPlayer = () => ({ money: 30000, nitro: BASE_NITRO, up: { motor: 0, speed: 0, tires: 0, shocks: 0 } });
const newCareer = () => ({ players: [0, 1, 2, 3].map(newCareerPlayer), round: 0, season: 0, cup: 0, run: null, titles: 0 });
function defaultSave() {
  return { v: 2, players: [0, 1, 2, 3].map(newProfile), numPlayers: 1, unlocked: [], cupsWon: [], best: {}, devices: ['auto', 'auto', 'auto', 'auto'], career: newCareer(), cupRun: null,
    settings: { laps: 4, difficulty: 1, volume: 0.7, quality: 2, auto: true, autoLevel: null, touch: 'aim', retro: false, cars: 8, events: 2 } };
}
let save = defaultSave();
try {
  const s = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (s && s.v === 2) save = { ...save, ...s, settings: { ...save.settings, ...s.settings } };
  else if (s && s.v === 1) {   // migración desde la primera estructura de guardado
    save.settings = { ...save.settings, ...s.settings }; save.best = s.best || {}; save.numPlayers = s.numPlayers || 1;
    s.players.forEach((p, i) => { save.players[i] = { name: p.name || '', color: p.color ?? i, model: MODELS[p.model || 0].special ? 0 : (p.model || 0) }; save.career.players[i] = { money: p.money, nitro: p.nitro, up: p.up }; });
    save.career.round = s.round || 0;
  }
} catch (e) { /* sin guardado */ }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* almacenamiento no disponible */ } };
const pname = (i) => save.players[i].name || 'Jugador ' + (i + 1);
// récord de vuelta de un circuito: { t, name, model, date } (los guardados antiguos solo tenían el tiempo)
const rec = (id) => { const r = save.best[id]; return !r ? null : typeof r === 'number' ? { t: r, name: '—', model: -1, date: '' } : r; };
const unlocked = (i) => !SPECIAL[MODELS[i].key] || save.unlocked.includes(MODELS[i].key);

// ---------- render ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(30, 16 / 9, 10, 1200);
const sound = new Sound(); sound.vol = save.settings.volume;
const music = new Music(sound); music.vol = save.settings.music ?? 0.6;

let musicKey = '', musicT = 0, tut = null;
let world = null, race = null, state = 'menu', currentTrack = 0, ctx = { mode: 'quick' }, lastTime = 0, hudT = 0;

// calidad en uso: la elegida a mano o la que decide el modo automático
const Q = () => { const s = save.settings; return s.auto ? (s.autoLevel ?? (touchOn() ? 0 : 2)) : s.quality; };
const nP = () => (ctx && ctx.solo ? 1 : save.numPlayers);   // jugadores en pista (tutorial y contrarreloj: siempre uno)
function applyResolution() {
  const w = window.innerWidth, h = window.innerHeight; const s = save.settings;
  const pr = s.retro ? Math.max(0.12, 300 / h) : Math.min(window.devicePixelRatio || 1, (touchOn() ? [1.25, 1.5, 2] : [1, 1.5, 2])[Q()]);
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  canvas.style.imageRendering = s.retro ? 'pixelated' : 'auto';
  fitCamera(camera, w / h);
  if (race) race.particles.mat.uniforms.scale.value = h * pr / (2 * Math.tan(camera.fov * Math.PI / 360));
}
window.addEventListener('resize', applyResolution);

// vista previa del vehículo en el garaje
// el marcador se repliega si algún coche pasa por debajo, para dejar la pista a la vista
let boardRect = null, tuckUntil = 0; const _v = new THREE.Vector3();
function updateBoardTuck() {
  const b = document.getElementById('board'); if (!b) return; const tucked = b.classList.contains('tuck');
  if (!tucked || !boardRect) { const r = b.getBoundingClientRect(); if (r.width > 0) boardRect = { l: r.left - 40, t: r.top - 40, r: r.right + 40, b: r.bottom + 40 }; }
  if (!boardRect) return;
  const W = window.innerWidth, H = window.innerHeight; let hit = false;
  for (const t of race.trucks) { _v.set(t.x, t.y, t.z).project(camera); const px = (_v.x * 0.5 + 0.5) * W, py = (-_v.y * 0.5 + 0.5) * H; if (px > boardRect.l && px < boardRect.r && py > boardRect.t && py < boardRect.b) { hit = true; break; } }
  const now = performance.now();
  if (hit) tuckUntil = now + 700;
  b.classList.toggle('tuck', now < tuckUntil);
}
let preview = null, previewOn = false;
const previewCam = new THREE.PerspectiveCamera(32, 1, 0.5, 400);
function clearPreview() { if (preview) { if (world) { world.scene.remove(preview.root); if (preview.lamp) world.scene.remove(preview.lamp); } preview.paint.dispose(); for (const m of preview.mats) { m.map.dispose(); m.dispose(); } preview = null; } }
function showcase(p, model) {
  const pl = save.players[p]; const rot = preview ? preview.root.rotation.y : 0.6; clearPreview(); if (!world) return;
  preview = buildTruckMesh(COLORS[pl.color].hex, pl.color, p + 1, model);
  preview.root.position.set(0, -0.3, 56); preview.root.rotation.y = rot; preview.root.visible = false; world.scene.add(preview.root);
  preview.lamp = new THREE.PointLight(0xfff4e0, 160, 40, 2); preview.lamp.position.set(-5, 9, 63); world.scene.add(preview.lamp);
  previewCam.position.set(0, 3.6, 66.5); previewCam.lookAt(0, 0.75, 56);
}
// modo automático: si el juego va a menos de ~42 imágenes por segundo, baja un escalón; si no sirve de nada, lo deshace y no insiste
const perf = { n: 0, t: 0, warm: 2, from: null, off: false, reset() { this.n = this.t = 0; this.warm = 2; }, tick(d) {
  if (this.off || !save.settings.auto || d > 0.5) return; if (this.warm > 0) { this.warm -= d; return; }
  this.n++; this.t += d; if (this.t < 3) return; const fps = this.n / this.t; this.reset();
  if (this.from && fps < this.from.fps * 1.1) { setAuto(this.from.q); this.from = null; this.off = true; return; }
  if (fps < 42 && Q() > 0) { this.from = { fps, q: Q() }; setAuto(Q() - 1); } else this.from = null;
} };
function setAuto(q) { save.settings.autoLevel = q; persist(); if (world) world.setQuality(q); applyResolution(); }
let oldWorld = null;
function buildWorld(idx) {
  clearPreview();
  if (race) { race.dispose(); race = null; }
  if (oldWorld) oldWorld.dispose(); oldWorld = world;   // el anterior se libera tras pintar el nuevo: así se aprovechan los shaders ya compilados
  world = createWorld(TRACKS[idx], renderer, Q()); currentTrack = idx; perf.reset();
}

// ---------- participantes ----------
const aiNames = ['Rayo', 'Tormenta', 'Imageniero', 'Coyote', 'Bisonte', 'Víbora', 'Halcón', 'Lince', 'Escorpión'];
const lvUp = (level, k) => { const lv = (o) => Math.max(0, Math.min(6, Math.round(level + o))); return { motor: lv(k % 2 ? 0.3 : -0.3), speed: lv(k % 3 ? -0.3 : 0.3), tires: lv(0), shocks: lv(0) }; };
// lista fija de rivales (se guarda con el campeonato para que la clasificación sea coherente)
function makeAI(count) {
  const seed = Math.floor(Math.random() * MODELS.length); const list = [];
  for (let k = 0; k < count; k++) { let m = (k * 3 + 1 + seed) % MODELS.length; list.push({ k, name: aiNames[k % aiNames.length], model: m, color: (k + 4) % COLORS.length }); }
  return list;
}
function buildEntrants(mode, ai) {
  const n = nP(); const used = []; const ents = []; const career = mode === 'career';
  const level = career ? Math.min(6, save.career.round * 0.3) : 0;
  const skill = [0.8, 0.88, 0.96][save.settings.difficulty] + (career ? Math.min(0.06, save.career.season * 0.02) : 0);
  for (let p = 0; p < n; p++) {
    const pl = save.players[p]; let c = pl.color; while (used.includes(c)) c = (c + 1) % COLORS.length; used.push(c);
    const cp = save.career.players[p];
    ents.push({ human: true, playerIndex: p, model: unlocked(pl.model) ? pl.model : 0, colorIdx: c, name: pname(p), up: career ? { ...cp.up } : { motor: 0, speed: 0, tires: 0, shocks: 0 }, nitro: career ? cp.nitro : BASE_NITRO });
  }
  for (const a of ai) {
    let c = a.color; while (used.includes(c)) c = (c + 1) % COLORS.length; used.push(c);
    ents.push({ human: false, model: a.model, colorIdx: c, name: a.name, up: lvUp(level, a.k), nitro: career ? 2 + Math.round(level) : BASE_NITRO, skill: skill + (a.k % 4) * 0.012 });
  }
  return ents;
}
function startDemo(idx) {
  buildWorld(idx ?? Math.floor(Math.random() * TRACKS.length));
  const ents = makeAI(8).map((a) => ({ human: false, model: a.model, colorIdx: a.k, name: a.name, up: lvUp(2, a.k), nitro: 3, skill: 0.93 + a.k * 0.012 }));
  music.play('menu', MENU_MIX, 2);
  race = new Race(world, { laps: 9999, demo: true, entrants: ents }, null);
  applyResolution(); hudShow(false); state = 'menu';
}
// c = { mode: 'quick' | 'cup' | 'career', ai: [...] }
function startRace(idx, c) {
  previewOn = false; loading(true, 'Preparando ' + TRACKS[idx].name + '…'); hideMenu(); hudShow(false); state = 'loading'; ctx = c;
  goFull(); assignDevices(nP(), save.devices);
  setTimeout(() => {
    buildWorld(idx); sound.ensure();
    race = new Race(world, { laps: c.tt ? Infinity : c.tutorial ? 2 : save.settings.laps, entrants: buildEntrants(c.mode, c.ai), cash: c.mode === 'career', autopilot: params.has('auto'), tt: c.tt ? (w) => new GhostRun(w, TRACKS[idx].id, ttLap) : null, ttNitro: TT_NITRO, events: c.tutorial || c.tt ? 0 : (save.settings.events ?? 2), forceEvent: params.get('event') || null }, sound);
    race.beatIn = () => music.beatIn(); tut = c.tutorial ? { i: 0, acc: 0, hold: 0 } : null; tutShow(null);
    const tm = trackMusic(TRACKS[idx].id); musicKey = ''; music.play(tm[0], { ...tm[1], drums: 0, vocals: 0, bvox: 0, fx: 0 }, 1.5, ['fin']);
    if (c.tt) race.humans[0].nitro = TT_NITRO;
    applyResolution(); loading(false); hudShow(true); clearUI(); touchRelease(); state = 'race'; if (document.hidden) hidden();
  }, 60);
}
// en el móvil, pantalla completa y apaisada (si el navegador lo permite)
function goFull() {
  if (!touchOn() || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  try { document.documentElement.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {}); } catch (e) { /* no disponible */ }
}

// ---------- contrarreloj ----------
const TT_NITRO = 3;
function ttLap(t, prev, better) {
  if (better) { race.setMessage(prev ? '¡RÉCORD! −' + (prev - t).toFixed(2) : '¡PRIMERA VUELTA!', 1.8); if (sound.ctx) sound.ok(); } else race.setMessage('+' + (t - prev).toFixed(2), 1.4);
}
function ttMenu() {
  previewOn = false; const id = () => TRACKS[quickIdx].id;
  showMenu({
    title: 'Contrarreloj', header: () => thumb(quickIdx) + LEGEND,
    items: [
      { label: 'Circuito', value: () => TRACKS[quickIdx].name, hint: () => { const g = getGhost(id()); return g ? `Tu fantasma: ${fmtTime(g.t)} · ${MODELS[g.model].name} · ${g.date}` : 'Aún no tienes fantasma aquí: tu primera vuelta lo creará'; }, onLeft: () => { quickIdx = cyc(quickIdx, TRACKS.length, -1); }, onRight: () => { quickIdx = cyc(quickIdx, TRACKS.length, 1); } },
      { label: '¡A correr!', hint: `Solo contra tu mejor vuelta. ${TT_NITRO} nitros por vuelta, sin rivales, objetos ni eventos. Sal desde la pausa.`, onAccept: () => garage(0, () => startRace(quickIdx, { mode: 'quick', ai: [], tt: true, solo: true }), { solo: true }, ttMenu) },
      { label: 'Borrar este fantasma', onAccept: () => { if (!getGhost(id())) return false; clearGhosts(id()); } },
      { label: 'Volver', onAccept: mainMenu },
    ], index: 1, onBack: mainMenu,
  });
}
// ---------- quién lleva qué mando ----------
function devicesMenu() {
  const n = save.numPlayers; const step = (i, d) => { save.devices[i] = DEVICES[cyc(Math.max(0, DEVICES.indexOf(save.devices[i])), DEVICES.length, d)]; persist(); };
  showMenu({ title: 'Jugadores y controles', subtitle: 'Pulsa un botón de cada mando para que el juego lo detecte.', items: [
    { label: 'Jugadores', value: () => save.numPlayers, onLeft: () => { save.numPlayers = cyc(save.numPlayers - 1, 4, -1) + 1; persist(); devicesMenu(); }, onRight: () => { save.numPlayers = cyc(save.numPlayers - 1, 4, 1) + 1; persist(); devicesMenu(); } },
    ...Array.from({ length: n }, (_, i) => ({ label: esc(pname(i)), value: () => optionName(save.devices[i] || 'auto'), hint: () => 'Usará: ' + deviceName(i, n, save.devices), onLeft: () => step(i, -1), onRight: () => step(i, 1) })),
    { label: 'Volver', onAccept: mainMenu },
  ], onBack: mainMenu });
}
const aiCount = () => Math.max(1, Math.min(8, save.settings.cars || 8) - save.numPlayers);

// ---------- miniaturas de trazado ----------
const thumbs = {};
function thumb(idx) {
  if (thumbs[idx]) return thumbs[idx];
  const def = TRACKS[idx], t = buildTrack(def); let d = '';
  for (let i = 0; i < t.N; i += 2) d += (i ? 'L' : 'M') + t.sx[i].toFixed(1) + ' ' + t.sz[i].toFixed(1);
  const col = (h) => '#' + h.toString(16).padStart(6, '0');
  let marks = '';
  for (const f of def.features) { const i = Math.floor(f.at * t.N) % t.N; const c = f.type === 'jump' ? '#ff3030' : f.type === 'plateau' ? '#ffd040' : f.type === 'hill' ? '#ff9a30' : f.type === 'dip' ? '#40a0ff' : '#ffffff'; marks += `<circle cx="${t.sx[i].toFixed(1)}" cy="${t.sz[i].toFixed(1)}" r="2.2" fill="${c}" stroke="#000" stroke-width="0.6"/>`; }
  for (const p of def.puddles || []) { const i = Math.floor(p.at * t.N) % t.N; marks += `<circle cx="${t.sx[i].toFixed(1)}" cy="${t.sz[i].toFixed(1)}" r="3" fill="${col(def.theme.water)}"/>`; }
  let deck = "";
  for (const dk of t.decks) { let dd = ''; for (let i = dk.ia; i <= dk.ib; i++) dd += (i > dk.ia ? 'L' : 'M') + t.sx[i].toFixed(1) + ' ' + t.sz[i].toFixed(1); deck += `<path d="${dd}" fill="none" stroke="#fff" stroke-width="12.6" stroke-linejoin="round"/><path d="${dd}" fill="none" stroke="#8a5a2c" stroke-width="10.4" stroke-linejoin="round" stroke-dasharray="1.4 0.8"/><path d="${dd}" fill="none" stroke="#fff" stroke-width="0.9" opacity="0.6"/>`; }
  const a = Math.atan2(t.tz[0], t.tx[0]) * 180 / Math.PI;
  return (thumbs[idx] = `<svg class="thumb" viewBox="-68 -40 136 80"><rect x="-67" y="-39" width="134" height="78" rx="4" fill="${col(def.theme.ground[1])}" stroke="#fff" stroke-width="1"/>` +
    `<path d="${d}Z" fill="none" stroke="#fff" stroke-width="12.6" stroke-linejoin="round"/><path d="${d}Z" fill="none" stroke="#d0181c" stroke-width="12.6" stroke-linejoin="round" stroke-dasharray="3 3"/>` +
    `<path d="${d}Z" fill="none" stroke="${col(def.theme.track[0])}" stroke-width="10.4" stroke-linejoin="round"/>${deck}${marks}` +
    `<g transform="translate(${t.sx[0].toFixed(1)} ${t.sz[0].toFixed(1)}) rotate(${a.toFixed(0)})"><rect x="-1" y="-5.2" width="2" height="10.4" fill="#fff"/><rect x="-1" y="-5.2" width="1" height="2.6" fill="#000"/><rect x="0" y="-2.6" width="1" height="2.6" fill="#000"/><rect x="-1" y="0" width="1" height="2.6" fill="#000"/><rect x="0" y="2.6" width="1" height="2.6" fill="#000"/><path d="M4 0 l-3 -2.4 v4.8z" fill="#fff"/></g></svg>`);
}
const LEGEND = '<div class="legend"><i style="background:#ff3030"></i>salto <i style="background:#ffd040"></i>meseta <i style="background:#ff9a30"></i>colina <i style="background:#40a0ff"></i>badén <i style="background:#fff"></i>baches <i style="background:#8a5a2c"></i>puente</div>';
const cupThumbs = (cup) => '<div class="cuprow">' + CUPS[cup].tracks.map((id) => `<div>${thumb(trackIdx(id))}<span>${TRACKS[trackIdx(id)].name}</span></div>`).join('') + '</div>';

// ---------- menús ----------
const cyc = (v, n, d) => (v + d + n) % n;
const lapsItem = () => ({ label: 'Vueltas', value: () => save.settings.laps, onLeft: () => { save.settings.laps = Math.max(2, save.settings.laps - 1); persist(); }, onRight: () => { save.settings.laps = Math.min(9, save.settings.laps + 1); persist(); } });
const carsItem = () => ({ label: 'Coches en carrera', value: () => save.settings.cars, onLeft: () => { save.settings.cars = Math.max(2, save.settings.cars - 1); persist(); }, onRight: () => { save.settings.cars = Math.min(8, save.settings.cars + 1); persist(); } });
const eventsItem = () => ({ label: 'Eventos especiales', value: () => EVENT_LEVELS[save.settings.events ?? 2], hint: 'Lluvia, tornado, kaiju, espontáneos y ovnis: imprevistos para todos por igual', onLeft: () => { save.settings.events = cyc(save.settings.events ?? 2, 4, -1); persist(); }, onRight: () => { save.settings.events = cyc(save.settings.events ?? 2, 4, 1); persist(); } });
const diffItem = () => ({ label: 'Dificultad', value: () => ['Fácil', 'Normal', 'Difícil'][save.settings.difficulty], onLeft: () => { save.settings.difficulty = cyc(save.settings.difficulty, 3, -1); persist(); }, onRight: () => { save.settings.difficulty = cyc(save.settings.difficulty, 3, 1); persist(); } });

function quitMenu() {
  showMenu({ title: '¿Salir del juego?', items: [
    { label: 'No, seguir jugando', onAccept: mainMenu },
    { label: 'Sí, salir', onAccept: () => {
      persist(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      window.close();   // en la versión .exe cierra la ventana; en el navegador solo funciona si el juego la abrió él
      setTimeout(() => showMenu({ title: 'Hasta pronto', subtitle: 'El navegador no deja cerrar esta pestaña desde el juego: ciérrala tú o vuelve cuando quieras.', items: [{ label: 'Volver al menú', onAccept: mainMenu }], onBack: mainMenu }), 250);
    } },
  ], onBack: mainMenu });
}
function creditsMenu() {
  const h = `<div class="sub" style="line-height:1.7">Juego, código y circuitos: <b>Imageniero &amp; Claude (Anthropic)</b><br>Música: <b>«El Mundo es Simulado (Off Road Remix)»</b>, de <b>Imageniero</b>, exclusiva para este juego<br><a href="https://www.imageniero.com" target="_blank" rel="noopener" style="color:#ffe680">www.imageniero.com</a></div>`;
  showMenu({ title: 'Créditos', header: h, items: [{ label: 'Volver', onAccept: optionsMenu }], onBack: optionsMenu });
}
function mainMenu() {
  state = 'menu'; hudShow(false); previewOn = false;
  showMenu({
    logo: true, className: 'main',
    items: [
      { label: 'Carrera rápida', hint: 'Una carrera suelta. Todos en igualdad: sin mejoras y con los mismos nitros.', onAccept: quickMenu },
      { label: 'Campeonato', hint: 'Una copa por puntos, en igualdad. Ganar copas desbloquea coches especiales.', onAccept: cupMenu },
      { label: 'Contrarreloj', hint: 'Tú solo contra el fantasma de tu mejor vuelta.', onAccept: ttMenu },
      { label: () => 'Tutorial' + (save.tutorialDone ? '' : ' ★'), hint: 'Aprende a conducir, usar el nitro, saltar y recolocarte. Recomendado la primera vez.', onAccept: startTutorial },
      { label: 'Modo Carrera', hint: () => `Progresa copa a copa con dinero y mejoras. Temporada ${save.career.season + 1} · ${CUPS[save.career.cup].name}`, onAccept: careerMenu },
      { label: 'Jugadores', value: () => save.numPlayers, hint: () => Array.from({ length: save.numPlayers }, (_, i) => `J${i + 1}: ${deviceName(i, save.numPlayers, save.devices)}`).join(' · ') + '. Acepta para elegir los controles',
        onAccept: devicesMenu,
        onLeft: () => { save.numPlayers = cyc(save.numPlayers - 1, 4, -1) + 1; persist(); }, onRight: () => { save.numPlayers = cyc(save.numPlayers - 1, 4, 1) + 1; persist(); } },
      { label: 'Récords', hint: 'Mejor vuelta de cada circuito y quién la consiguió', onAccept: recordsMenu },
      { label: 'Garaje', hint: 'Nombre, vehículo y color de cada piloto', onAccept: () => garage(0, mainMenu, {}) },
      { label: 'Opciones', onAccept: optionsMenu },
      { label: 'Salir', hint: 'Cerrar el juego', onAccept: quitMenu },
    ],
    footer: `v${VERSION} &nbsp;·&nbsp; Ⓐ / Intro: aceptar &nbsp;·&nbsp; ✚ / flechas: mover &nbsp;·&nbsp; Mandos detectados: ${padCount()}`,
  });
}
let quickIdx = 0;
function quickMenu() {
  previewOn = false;
  showMenu({
    title: 'Carrera rápida', header: () => thumb(quickIdx) + LEGEND,
    items: [
      { label: 'Circuito', value: () => TRACKS[quickIdx].name, hint: () => `${TRACKS[quickIdx].theme.name} · Mejor vuelta: ${(rec(TRACKS[quickIdx].id) ? fmtTime(rec(TRACKS[quickIdx].id).t) + ' (' + rec(TRACKS[quickIdx].id).name + ')' : '--')}`, onLeft: () => { quickIdx = cyc(quickIdx, TRACKS.length, -1); }, onRight: () => { quickIdx = cyc(quickIdx, TRACKS.length, 1); } },
      lapsItem(), carsItem(), diffItem(), eventsItem(),
      { label: '¡A correr!', hint: 'Antes pasarás por el garaje para elegir vehículo', onAccept: () => garage(0, () => startRace(quickIdx, { mode: 'quick', ai: makeAI(aiCount()) }), {}, quickMenu) },
      { label: 'Volver', onAccept: mainMenu },
    ], index: 4, onBack: mainMenu,
  });
}
let cupSel = 0;
function cupMenu() {
  previewOn = false;
  const run = save.cupRun;
  const items = [];
  if (run) items.push({ label: `Continuar ${CUPS[run.cup].name}`, hint: `Carrera ${run.race + 1} de ${CUPS[run.cup].tracks.length}`, onAccept: () => { save.numPlayers = run.n; nextRunRace(run); } });
  items.push({ label: 'Copa', value: () => CUPS[cupSel].name + (save.cupsWon.includes(cupSel) ? ' ★' : ''), hint: () => `Premio: desbloquea el ${MODELS[modelIdx(CUPS[cupSel].unlock)].name}` + (save.cupsWon.includes(cupSel) ? ' (ya ganada)' : ''), onLeft: () => { cupSel = cyc(cupSel, CUPS.length, -1); }, onRight: () => { cupSel = cyc(cupSel, CUPS.length, 1); } });
  items.push(lapsItem(), carsItem(), diffItem(), eventsItem());
  items.push({ label: 'Empezar copa', hint: () => `${CUPS[cupSel].tracks.length} carreras por puntos. Sin mejoras y con los mismos nitros para todos.`, onAccept: () => garage(0, () => { const r = newRun('cup', cupSel); save.cupRun = r; persist(); nextRunRace(r); }, {}, cupMenu) });
  items.push({ label: 'Volver', onAccept: mainMenu });
  showMenu({ title: 'Campeonato', header: () => cupThumbs(cupSel), className: 'wide', items, index: run ? 0 : items.length - 2, onBack: mainMenu });
}
function careerMenu() {
  previewOn = false; const c = save.career;
  const run = c.run;
  showMenu({
    title: 'Modo Carrera', className: 'wide',
    header: () => `<div class="wallet">Temporada ${c.season + 1} · ${CUPS[c.cup].name}${run ? ` · carrera ${run.race + 1} de ${CUPS[run.cup].tracks.length}` : ''} &nbsp;|&nbsp; Títulos: <b>${c.titles}</b> &nbsp;|&nbsp; ` +
      Array.from({ length: save.numPlayers }, (_, i) => `${pname(i)}: <b>${money(c.players[i].money)}</b>`).join(' · ') + '</div>' + cupThumbs(c.cup),
    items: [
      { label: run ? 'Continuar' : (c.round ? 'Siguiente copa' : 'Empezar'), hint: 'Pasarás por el taller antes de cada carrera', onAccept: () => { let r = c.run; if (!r) { r = c.run = newRun('career', c.cup); persist(); } else save.numPlayers = r.n; garage(0, () => nextRunRace(r), { career: true }, careerMenu); } },
      { label: 'Taller', hint: 'Compra mejoras y nitros con el dinero ganado', onAccept: () => garage(0, careerMenu, { career: true }, careerMenu) },
      lapsItem(), carsItem(), diffItem(), eventsItem(),
      { label: 'Reiniciar carrera desde cero', hint: 'Borra dinero, mejoras y progreso del Modo Carrera. Los coches desbloqueados se conservan.', onAccept: () => showMenu({ title: '¿Reiniciar el Modo Carrera?', subtitle: 'Se perderán el dinero, las mejoras y el progreso.', items: [{ label: 'No, volver', onAccept: careerMenu }, { label: 'Sí, empezar de cero', onAccept: () => { save.career = newCareer(); persist(); careerMenu(); } }], onBack: careerMenu }) },
      { label: 'Volver', onAccept: mainMenu },
    ], onBack: mainMenu,
  });
}
function recordsMenu() {
  let h = '<table class="res"><tr><th>Circuito</th><th>Mejor vuelta</th><th>Piloto</th><th>Vehículo</th><th>Fecha</th><th>Contrarreloj</th></tr>';
  for (const t of TRACKS) { const r = rec(t.id), g = getGhost(t.id); h += `<tr class="${r ? 'hum' : ''}"><td>${t.name}</td><td>${r ? fmtTime(r.t) : '--:--.--'}</td><td>${r ? r.name : ''}</td><td>${r && r.model >= 0 ? MODELS[r.model].name : ''}</td><td>${r ? r.date : ''}</td><td>${g ? fmtTime(g.t) : '--:--.--'}</td></tr>`; }
  h += '</table>';
  showMenu({ title: 'Récords de vuelta', subtitle: 'En carrera solo cuentan los coches sin mejoras.', className: 'results', header: h, items: [
    { label: 'Volver', onAccept: mainMenu },
    { label: 'Borrar récords', onAccept: () => showMenu({ title: '¿Borrar todos los récords?', items: [{ label: 'No, volver', onAccept: recordsMenu }, { label: 'Sí, borrar', onAccept: () => { save.best = {}; clearGhosts(); persist(); recordsMenu(); } }], onBack: recordsMenu }) },
  ], onBack: mainMenu });
}
function optionsMenu() {
  const s = save.settings;
  const setQ = (d) => { const i = cyc(s.auto ? 0 : s.quality + 1, 4, d); s.auto = i === 0; if (i) s.quality = i - 1; else { s.autoLevel = null; perf.off = false; } persist(); world.setQuality(Q()); applyResolution(); };
  const setT = () => { s.touch = s.touch === 'wheel' ? 'aim' : 'wheel'; setTouchMode(s.touch); persist(); };
  showMenu({
    title: 'Opciones', className: 'dense',
    items: [
      lapsItem(), carsItem(), diffItem(), eventsItem(),
      { label: 'Estilo gráfico', value: () => s.retro ? 'Retro pixelado' : 'Moderno HD', hint: 'Retro: baja resolución con píxel gordo, como en los 90', onLeft: () => { s.retro = !s.retro; persist(); applyResolution(); }, onRight: () => { s.retro = !s.retro; persist(); applyResolution(); } },
      { label: 'Calidad', value: () => { const n = ['Baja', 'Media', 'Alta']; return s.auto ? `Auto (${n[Q()]})` : n[s.quality]; }, hint: 'Auto: baja sola si el juego no va fluido. El detalle del terreno cambia en el siguiente circuito', onLeft: () => setQ(-1), onRight: () => setQ(1) },
      ...(touchOn() ? [{ label: 'Control táctil', value: () => (s.touch === 'wheel' ? 'Volante' : 'Apuntar'), hint: 'Apuntar: el coche va hacia donde señalas con la palanca. Volante: la palanca solo gira a izquierda y derecha', onLeft: setT, onRight: setT }] : []),
      { label: 'Música', value: () => Math.round((s.music ?? 0.6) * 10), onLeft: () => { s.music = Math.max(0, (s.music ?? 0.6) - 0.1); sound.ensure(); music.setVolume(s.music); persist(); }, onRight: () => { s.music = Math.min(1, (s.music ?? 0.6) + 0.1); sound.ensure(); music.setVolume(s.music); persist(); } },
      { label: 'Volumen', value: () => Math.round(s.volume * 10), onLeft: () => { s.volume = Math.max(0, s.volume - 0.1); sound.ensure(); sound.setVolume(s.volume); persist(); }, onRight: () => { s.volume = Math.min(1, s.volume + 0.1); sound.ensure(); sound.setVolume(s.volume); persist(); } },
      { label: 'Créditos', onAccept: creditsMenu },
      { label: 'Borrar todos los datos', hint: 'Pilotos, récords, coches desbloqueados y Modo Carrera', onAccept: () => showMenu({ title: '¿Borrar todo?', items: [{ label: 'No, volver', onAccept: optionsMenu }, { label: 'Sí, borrar todo', onAccept: () => { const st = save.settings; clearGhosts(); save = defaultSave(); save.settings = st; persist(); mainMenu(); } }], onBack: optionsMenu }) },
      { label: 'Volver', onAccept: mainMenu },
    ], onBack: mainMenu,
  });
}

// ---------- nombre del piloto ----------
const ABC = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ0123456789 ';
function nameEditor(p, back) {
  const pl = save.players[p]; let name = pl.name || '', li = 0;
  const type = (ch) => { if (ch === '\n') { if (spec.index === 0) finish(); else menuInput('accept', sound); return; } if (ch === '\b') name = name.slice(0, -1); else if (name.length < 10 && /[\p{L}\p{N} ]/u.test(ch)) name += ch.toUpperCase(); refreshMenu(); };
  function finish() { setTextMode(null); pl.name = name.trim(); persist(); back(); }
  setTextMode(type);
  const spec = {
    title: `Nombre · Jugador ${p + 1}`, header: () => `<div class="namebox">${name.replace(/ /g, '&nbsp;') || ''}<span class="caret">_</span></div><div class="nametip">⌨ Escribe con el teclado (Retroceso borra, Intro termina) &nbsp;·&nbsp; 🎮 o elige letra con el mando</div>`,
    items: [
      { label: 'Letra', value: () => `<b class="letter">${ABC[li] === ' ' ? '␣' : ABC[li]}</b>`, hint: 'Izquierda/derecha para elegir letra, aceptar para añadirla', onLeft: () => { li = cyc(li, ABC.length, -1); }, onRight: () => { li = cyc(li, ABC.length, 1); }, onAccept: () => { if (name.length >= 10) return false; name += ABC[li]; } },
      ...(touchOn() ? [{ label: 'Escribir con el teclado', onAccept: () => { const v = window.prompt('Nombre del piloto (máx. 10 letras)', name); if (v !== null) { name = ''; for (const ch of v) type(ch); } } }] : []),
      { label: 'Borrar letra', onAccept: () => { if (!name) return false; name = name.slice(0, -1); } },
      { label: 'Listo', onAccept: finish },
    ], onBack: finish, footer: 'Ⓐ / Intro: aceptar &nbsp;·&nbsp; Ⓑ / Esc: terminar &nbsp;·&nbsp; máx. 10 caracteres',
  };
  showMenu(spec);
}

// ---------- garaje (y taller en Modo Carrera) ----------
const pips = (lvl, max) => '<span class="pips">' + Array.from({ length: max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('') + '</span>';
const bar = (v) => { const n = Math.max(1, Math.min(6, Math.round(3.5 + (v - 1) * 12))); return pips(n, 6); };
function garage(p, done, opt, cancel) {
  state = 'menu'; hudShow(false);
  const n = opt.solo ? 1 : save.numPlayers;
  if (p >= n) { previewOn = false; done(); return; }
  const pl = save.players[p], cp = save.career.players[p];
  if (!pl.name && !pl.asked && !touchOn()) { pl.asked = true; previewOn = false; nameEditor(p, () => garage(p, done, opt, cancel)); return; }
  let view = pl.model; previewOn = true; showcase(p, view);
  const setView = (d) => { view = cyc(view, MODELS.length, d); if (unlocked(view)) { pl.model = view; persist(); } showcase(p, view); };
  const items = [
    { label: 'Nombre', value: () => pname(p), hint: 'Cambiar el nombre del piloto', onAccept: () => { previewOn = false; nameEditor(p, () => garage(p, done, opt, cancel)); } },
    { label: 'Vehículo', value: () => (unlocked(view) ? '' : '🔒 ') + MODELS[view].name + (SPECIAL[MODELS[view].key] ? ' ★' : ''),
      hint: () => { const m = MODELS[view], st = m.stats; return (unlocked(view) ? m.desc : `Bloqueado. ${SPECIAL[m.key]} para conseguirlo.`) + `<div class="stats">Aceleración ${bar(st.acc)} Punta ${bar(st.spd)} Agarre ${bar(st.grip)} Suspensión ${bar(2 - st.shk)}</div>`; },
      onLeft: () => setView(-1), onRight: () => setView(1) },
    { label: 'Color', value: () => `<span class="chip" style="background:${COLORS[pl.color].css}"></span>${COLORS[pl.color].name}`, onLeft: () => { pl.color = cyc(pl.color, COLORS.length, -1); persist(); showcase(p, view); }, onRight: () => { pl.color = cyc(pl.color, COLORS.length, 1); persist(); showcase(p, view); } },
  ];
  if (opt.career) {
    for (const u of UPGRADES) items.push({
      label: () => `${u.name} ${pips(cp.up[u.key], u.max)}`, value: () => cp.up[u.key] >= u.max ? 'MÁX' : money(upgradePrice(u, cp.up[u.key])), hint: u.desc,
      onAccept: () => { const lvl = cp.up[u.key]; const pr = upgradePrice(u, lvl); if (lvl >= u.max || cp.money < pr) return false; cp.money -= pr; cp.up[u.key]++; persist(); },
    });
    items.push({ label: () => `Nitro <b class="nit">×${cp.nitro}</b>`, value: money(NITRO_PRICE), hint: 'Una carga de nitro (máx. 99)', onAccept: () => { if (cp.money < NITRO_PRICE || cp.nitro >= 99) return false; cp.money -= NITRO_PRICE; cp.nitro++; persist(); } });
  }
  items.push({ label: p + 1 < n ? `Siguiente: ${pname(p + 1)}` : 'Listo', hint: () => unlocked(view) ? '' : `Ese vehículo está bloqueado: correrás con el ${MODELS[pl.model].name}`, onAccept: () => garage(p + 1, done, opt, cancel) });
  showMenu({
    title: `${opt.career ? 'Taller' : 'Garaje'} · ${pname(p)}`, className: 'shop', header: opt.career ? () => `<div class="wallet">Dinero: <b>${money(cp.money)}</b></div>` : undefined,
    items, index: items.length - 1, onBack: () => (p > 0 ? garage(p - 1, done, opt, cancel) : (cancel || mainMenu)()),
  });
}

// ---------- copas (Campeonato y Modo Carrera) ----------
function newRun(mode, cup) { const ai = makeAI(aiCount()); return { mode, cup, race: 0, n: save.numPlayers, ai, points: new Array(save.numPlayers + ai.length).fill(0) }; }
function nextRunRace(run) { startRace(trackIdx(CUPS[run.cup].tracks[run.race]), { mode: run.mode, ai: run.ai, run }); }
const runNames = (run) => { const names = [], cols = [], hum = []; for (let p = 0; p < run.n; p++) { names.push(pname(p)); cols.push(save.players[p].color); hum.push(true); } for (const a of run.ai) { names.push(a.name); cols.push(a.color); hum.push(false); } return { names, cols, hum }; };
function standings(run, lastCols) {
  const { names, hum } = runNames(run);
  const order = run.points.map((pts, i) => ({ i, pts })).sort((a, b) => b.pts - a.pts);
  const finished = run.race >= CUPS[run.cup].tracks.length; const career = run.mode === 'career';
  let h = '<table class="res"><tr><th>Pos</th><th>Piloto</th><th>Puntos</th>' + (finished && career ? '<th>Premio de copa</th>' : '') + '</tr>';
  order.forEach((o, k) => { h += `<tr class="${hum[o.i] ? 'hum' : ''}"><td>${k + 1}º</td><td><span class="chip" style="background:${COLORS[lastCols[o.i]].css}"></span>${names[o.i]}</td><td>${o.pts}</td>${finished && career ? `<td>${hum[o.i] ? money(CUP_BONUS[k] || 0) : ''}</td>` : ''}</tr>`; });
  h += '</table>';
  let items, title = `${CUPS[run.cup].name} · Clasificación tras la carrera ${run.race} de ${CUPS[run.cup].tracks.length}`;
  if (!finished) {
    items = [career ? { label: 'Ir al taller', onAccept: () => garage(0, () => nextRunRace(run), { career: true }, toMenu) } : { label: 'Siguiente carrera', hint: () => TRACKS[trackIdx(CUPS[run.cup].tracks[run.race])].name, onAccept: () => nextRunRace(run) },
      { label: 'Salir al menú', hint: 'El progreso queda guardado', onAccept: toMenu }];
  } else {
    title = `${CUPS[run.cup].name} · Clasificación final`;
    const won = hum[order[0].i]; const news = [];
    if (career) { order.forEach((o, k) => { if (hum[o.i]) save.career.players[o.i].money += CUP_BONUS[k] || 0; }); save.career.run = null; save.career.cup = (run.cup + 1) % CUPS.length; if (save.career.cup === 0) save.career.season++; if (won) save.career.titles++; }
    else save.cupRun = null;
    if (won) {
      if (!save.cupsWon.includes(run.cup)) save.cupsWon.push(run.cup);
      const give = (key) => { if (!save.unlocked.includes(key)) { save.unlocked.push(key); news.push(MODELS[modelIdx(key)].name); } };
      give(CUPS[run.cup].unlock); if (save.cupsWon.length >= CUPS.length) give('buggy');
      sound.ok();
    }
    persist();
    h = `<div class="record">${won ? `¡${names[order[0].i]} gana la ${CUPS[run.cup].name}!` : `Gana ${names[order[0].i]}. ¡A por la revancha!`}${news.length ? `<br>Vehículo desbloqueado: ${news.join(', ')} ★` : ''}</div>` + h;
    items = [{ label: 'Continuar', onAccept: toMenu }];
  }
  showMenu({ title, className: 'results', header: h, items });
}

function pauseMenu(note) {
  touchRelease(); state = 'paused'; if (sound.ctx) sound.ctx.suspend();
  const resume = () => { hideMenu(); if (sound.ctx) sound.ctx.resume(); state = 'race'; perf.reset(); };
  showMenu({ title: 'Pausa', subtitle: note, items: [
    { label: 'Continuar', onAccept: resume },
    { label: ctx.tt ? 'Empezar de nuevo' : 'Reiniciar carrera', onAccept: () => { if (sound.ctx) sound.ctx.resume(); startRace(currentTrack, ctx); } },
    { label: 'Salir al menú', hint: ctx.run ? 'La copa queda guardada en esta carrera' : '', onAccept: () => { if (sound.ctx) sound.ctx.resume(); toMenu(); } },
  ], onBack: resume });
}
function hidden() { if (state === 'race') pauseMenu(); else if (sound.ctx) sound.ctx.suspend(); }
function toMenu() { endTutorial(); ctx = { mode: 'quick' }; previewOn = false; hideMenu(); loading(true, 'Cargando…'); setTimeout(() => { startDemo(currentTrack); loading(false); mainMenu(); }, 40); }
function resultsScreen() {
  const wasTut = !!ctx.tutorial; if (wasTut) { save.tutorialDone = true; endTutorial(); }
  state = 'results'; hudShow(false); music.play('menu', MENU_MIX, 2.5);
  const res = race.results(); const run = ctx.run; const career = ctx.mode === 'career';
  let best = 0, bestBy = null; const cols = [];
  for (const r of res) {
    const t = r.truck; cols[t.index] = t.colorIdx;
    if (run) run.points[t.index] += POINTS[r.place - 1] || 0;
    if (t.human) {
      if (career) { const cp = save.career.players[t.playerIndex]; cp.nitro = t.nitro; cp.money += t.earned + r.prize; }
      if (t.bestLap && !Object.values(t.up).some(Boolean) && (!best || t.bestLap < best)) { best = t.bestLap; bestBy = t; }
    }
  }
  const id = TRACKS[currentTrack].id; let record = false;
  if (best && !params.has('auto') && (!rec(id) || best < rec(id).t)) { save.best[id] = { t: best, name: bestBy.name, model: bestBy.model, date: new Date().toLocaleDateString('es-ES') }; record = true; }
  if (run) run.race++; if (career) save.career.round++;
  persist();
  let h = '<table class="res"><tr><th>Pos</th><th>Piloto</th><th>Tiempo</th><th>Mejor vuelta</th>' + (run ? '<th>Puntos</th>' : '') + (career ? '<th>Premio</th>' : '') + '</tr>';
  for (const r of res) { const t = r.truck; h += `<tr class="${t.human ? 'hum' : ''}"><td>${r.place}º</td><td><span class="chip" style="background:${COLORS[t.colorIdx].css}"></span>${t.name}</td><td>${t.finished ? fmtTime(t.finishTime) : '≈ ' + fmtTime(r.est)}</td><td>${fmtTime(t.bestLap)}</td>${run ? `<td>+${POINTS[r.place - 1] || 0}</td>` : ''}${career ? `<td>${t.human ? money(r.prize + t.earned) : ''}</td>` : ''}</tr>`; }
  h += '</table>' + (record ? `<div class="record">¡Nuevo récord de vuelta: ${fmtTime(best)} de ${bestBy.name}!</div>` : '');
  const items = run
    ? [{ label: 'Ver clasificación', onAccept: () => standings(run, cols) }]
    : [{ label: 'Repetir', onAccept: () => (ctx.tutorial ? startTutorial() : startRace(currentTrack, ctx)) }, { label: 'Menú principal', onAccept: toMenu }];
  if (wasTut) h += '<div class="record">¡Tutorial completado! Ya sabes lo básico. ¡A por las copas!</div>';
  const hp = res.filter((r) => r.truck.human).map((r) => r.place); const bp = hp.length ? Math.min(...hp) : 9;
  if (id === 'torre' && bp === 1 && !params.has('auto') && !save.unlocked.includes('imageniero')) { save.unlocked.push('imageniero'); persist(); h += `<div class="record">¡Desbloqueado: ${MODELS[modelIdx('imageniero')].name}!</div>`; }
  showMenu({ title: 'Resultados · ' + TRACKS[currentTrack].name, className: 'results', header: h, items, mascot: bp === 1 ? '¡VICTORIA!' : bp <= 3 ? '¡AL PODIO!' : '¡ÁNIMO, PILOTO!' });
}

// ---------- bucle ----------
// mezcla dinámica: cuenta atrás (sin batería ni voz), carrera, últimas vueltas, eventos especiales
// ---------------------------------------------------------------- tutorial guiado
function startTutorial() {
  startRace(trackIdx('dunas'), { mode: 'quick', ai: makeAI(2), tutorial: true, solo: true });
}
function endTutorial() { tut = null; tutShow(null); }
const TUT_STEPS = [
  { t: 'Acelera', s: () => `Mantén <b>${K.acc}</b> para arrancar`, need: 1.2, ok: (t) => t.ctl.throttle > 0.3 },
  { t: 'Gira', s: () => `Dirige con <b>${K.steer}</b>. Las vallas te frenan: mantente en la pista`, need: 0.6, ok: (t) => Math.abs(t.ctl.steer) > 0.2 && t.speed > 3 },
  { t: 'Frena', s: () => `<b>${K.brake}</b> frena y, parado, da marcha atrás. Frena antes de las curvas`, need: 0.5, ok: (t) => t.ctl.brake > 0.2 },
  { t: 'Nitro', s: () => `Pulsa <b>${K.nitro}</b> para un empujón. Recoge los iconos <b>N</b> de la pista para tener más`, need: 0.1, ok: (t) => t.boost > 0 },
  { t: 'Salta', s: () => `Las rampas (marcas rojas en el mapa) te lanzan por el aire. Lánzate a por una a buena velocidad`, need: 0.1, ok: (t) => t.airTime > 0.35 },
  { t: 'Recolocar', s: () => `¿Atascado o boca abajo? Pulsa <b>${K.reset}</b> para volver a la pista`, need: 0.1, ok: (t) => t.ctl.reset },
  { t: 'Eventos especiales', s: () => `En carrera pueden aparecer tornados, vacas, ovnis, meteoritos… Esquívalos o perderás tiempo`, need: 4, ok: () => true },
  { t: '¡A competir!', s: () => `Completa las <b>2 vueltas</b> del Óvalo de las Dunas. Gana quien llegue primero`, need: 1e9, ok: () => false },
];
let K = {};
function tutorialTick(dt) {
  if (!tut) return; const t = race.humans[0]; if (!t) return;
  const pad = padCount() > 0;
  K = touchOn() && !pad ? (save.settings.touch === 'wheel' ? { acc: 'GAS', steer: 'la palanca izquierda', brake: 'FRENO', nitro: 'NITRO', reset: '↺' } : { acc: 'GAS (o inclina la palanca hacia donde quieras ir)', steer: 'la palanca: el coche va hacia donde señalas', brake: 'FRENO', nitro: 'NITRO', reset: '↺' }) : pad ? { acc: 'RT (o W / ↑)', steer: 'el stick izquierdo (o A/D)', brake: 'LT (o S / ↓)', nitro: 'X / RB (o Espacio)', reset: 'Y (o R)' } : { acc: 'W o ↑', steer: 'A/D o ←/→', brake: 'S o ↓', nitro: 'Espacio', reset: 'R' };
  if (race.state === 'countdown') { tutShow('¡Prepárate!', 'La carrera está a punto de empezar', 0); return; }
  const st = TUT_STEPS[tut.i]; if (!st) return;
  tut.time = (tut.time || 0) + dt; if (st.ok(t)) tut.acc += dt;   // el progreso solo suma; si te atascas 15 s, el paso se da por bueno
  tutShow(`${tut.i + 1}/${TUT_STEPS.length} · ${st.t}`, st.s(), tut.i === TUT_STEPS.length - 1 ? t.progress / (race.laps * race.track.N) : Math.min(1, tut.acc / st.need));
  if ((tut.acc >= st.need || (tut.time > 15 && st.need < 5)) && tut.i < TUT_STEPS.length - 1) { tut.i++; tut.acc = 0; tut.time = 0; if (sound.ctx) sound.ok(); race.setMessage('¡Bien!', 0.8); }
}
function raceMusic(dt) {
  musicT -= dt; if (musicT > 0) return; musicT = 0.3;
  const tm = trackMusic(TRACKS[currentTrack].id); const last = race.laps > 1 && race.humans.some((h) => h.lap >= race.laps - 1);
  const evt = !!(race.events && race.events.active);
  const eid = evt ? race.events.active.id : ''; const key = race.state === 'countdown' ? 'c' : (last ? 'f' : 'r') + (evt ? 'e' + eid : '');
  if (key === musicKey) return; musicKey = key;
  if (key === 'c') { music.play(tm[0], { ...tm[1], drums: 0, vocals: 0, bvox: 0, fx: 0 }, 1, ['fin']); return; }
  const base = last ? FIN_MIX : tm[1]; const m = { ...base };
  if (eid === 'dj') { m.drums = 1.3; m.bass = 1.3; m.synth = Math.max(m.synth, 1); m.vocals *= 0.5; m.fx = Math.max(m.fx, 0.6); } else if (evt) { m.vocals *= 0.35; m.bvox = Math.max(m.bvox, 0.7); m.fx = Math.max(m.fx, 0.9); m.strings = Math.max(m.strings, 0.7); }
  if (last && music.want && music.want.id !== 'fin') music.play('fin', m, 2.5, [tm[0]]); else if (!last && music.want && music.want.id !== tm[0]) music.play(tm[0], m, 1.5, ['fin']); else music.setMix(m, 1.2);
}
function frame(ms) {
  requestAnimationFrame(frame);
  const now = ms / 1000, raw = now - lastTime || 0.016; const dt = Math.min(0.05, raw); lastTime = now;
  music.tick();
  const acts = pollUI(now);
  for (const a of acts) {
    // en pausa el audio está suspendido a propósito: los menús no deben despertarlo
    if (menuActive()) { const quiet = state === 'paused'; if (!quiet) sound.ensure(); menuInput(a === 'esc' || (a === 'pause' && quiet) ? 'back' : a, quiet ? null : sound); }
    else if (state === 'race' && (a === 'pause' || a === 'esc')) pauseMenu();
  }
  if (state === 'race') { const l = lostPlayer(); if (l >= 0 && race.humans.length > l) pauseMenu(`Se ha desconectado el mando de ${esc(pname(l))}. Vuelve a conectarlo para seguir.`); }
  if (race && state !== 'paused' && state !== 'loading') {
    race.update(dt, nP());
    if (state === 'race') {
      if (race.state === 'racing') perf.tick(raw); touchHud(race.humans[0]);
      hudT -= dt; if (hudT <= 0) { hudT = 0.08; hudUpdate(race, COLORS, TRACKS[currentTrack].name); }
      if (race.state === 'done') resultsScreen();
      else { raceMusic(dt); tutorialTick(dt); }
    }
  }
  if (world) {
    const sh = race && state === 'race' ? race.shake : 0;
    const p0 = sh > 0 ? camera.position.clone() : null;
    if (sh > 0) { const k = Math.min(1, sh) * 0.55; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k * 0.7; camera.position.z += (Math.random() - 0.5) * k * 0.5; }
    renderer.render(world.scene, camera);
    if (p0) camera.position.copy(p0);
    if (oldWorld) { oldWorld.dispose(); oldWorld = null; }
    if (race && state === 'race') updateBoardTuck();
  }
  if (world && previewOn && preview && menuActive()) {
    const w = window.innerWidth, h = window.innerHeight; const size = Math.min(h * 0.6, w * 0.38);
    preview.root.rotation.y += dt * 0.7; preview.root.visible = true;
    renderer.setViewport(w - size - w * 0.04, (h - size) / 2, size, size); renderer.setScissor(w - size - w * 0.04, (h - size) / 2, size, size); renderer.setScissorTest(true);
    renderer.autoClear = false; renderer.clearDepth(); renderer.render(world.scene, previewCam); renderer.autoClear = true;
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); preview.root.visible = false;
  }
}

window.addEventListener('gamepadconnected', () => refreshMenu());
window.addEventListener('gamepaddisconnected', () => refreshMenu());
window.addEventListener('pointerdown', () => { if (state !== 'paused') sound.ensure(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) hidden(); else if (state !== 'paused' && sound.ctx) sound.ctx.resume(); });
initTouch(() => { if (state === 'race') pushUI('pause'); }); setTouchMode(save.settings.touch);

// arranque
loading(true, 'Cargando…');
Promise.all([loadDetail(), loadPaint()]).then(() => {
  if (params.has('track')) { save.numPlayers = 1; startRace(+params.get('track') % TRACKS.length, { mode: 'quick', ai: makeAI(aiCount()) }); }
  else { startDemo(); loading(false); mainMenu(); }
  requestAnimationFrame(frame);
});
window.__game = {
  sim(sec) { for (let i = 0; i < sec * 60; i++) { race.update(1 / 60, nP()); if (tut) tutorialTick(1 / 60); } },
  view(x, y, z, tx, ty, tz) { camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); },
  preview(model, color) { const pl = save.players[0]; pl.name = pl.name || 'TEST'; pl.model = model; pl.color = color; save.unlocked = Object.keys(SPECIAL); garage(0, mainMenu, {}); },
  get music() { return music; }, startTutorial, get ctx() { return ctx; }, get Q() { return Q(); }, ttMenu, optionsMenu, devicesMenu, startTT: (i) => startRace(i, { mode: 'quick', ai: [], tt: true, solo: true }), dbg: () => ({ musicKey, musicT, st: state }),  get race() { return race; }, get world() { return world; }, get state() { return state; }, get save() { return save; }, renderer, camera, TRACKS, startRace, PRIZES,
};
