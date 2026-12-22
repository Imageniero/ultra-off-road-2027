// Entrada: teclado + mandos (Gamepad API) + pantalla táctil. Reparto de dispositivos por jugador y eventos de menú.
import { touchCtl, touchOn, touchHide } from './touch.js';

const keys = new Set();
const uiQueue = [];
const padPrev = {}, repeat = {};

// Escape se envía como 'esc': el bucle decide si es «atrás» (menú abierto) o «pausa» (en carrera), nunca las dos cosas
const UI_KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  Enter: 'accept', Space: 'accept', Escape: 'esc', Backspace: 'back', KeyP: 'pause',
};

let textCb = null;
export function setTextMode(cb) { textCb = cb; }
window.addEventListener('keydown', (e) => {
  if (textCb && (e.key.length === 1 || e.code === 'Backspace' || e.code === 'Enter' || e.code === 'NumpadEnter')) { e.preventDefault(); textCb(e.code === 'Backspace' ? '\b' : e.key.length === 1 ? e.key : '\n'); return; }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  if (!e.repeat || ['up', 'down', 'left', 'right'].includes(UI_KEYS[e.code])) { if (UI_KEYS[e.code]) uiQueue.push(UI_KEYS[e.code]); }
  keys.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
export function pushUI(a) { uiQueue.push(a); }

// ---------- mandos: cada uno conserva su plaza (Mando 1…4) aunque otro se desconecte ----------
const slots = [];              // { index, id, on }
const lost = [];               // plazas que acaban de perder su mando
let lastPad = 0;               // última plaza que ha pulsado algo (la usa el jugador único)
function scan() {
  const all = navigator.getGamepads ? navigator.getGamepads() : [];
  const live = []; for (const g of all) if (g && g.connected && g.buttons.length >= 4) live.push(g);
  slots.forEach((s, k) => { const ok = live.some((g) => g.index === s.index && g.id === s.id); if (s.on && !ok) lost.push(k); s.on = ok; });
  for (const g of live) {
    if (slots.some((s) => s.on && s.index === g.index)) continue;
    const free = slots.find((s) => !s.on && s.id === g.id) || slots.find((s) => !s.on);
    if (free) { free.index = g.index; free.id = g.id; free.on = true; } else if (slots.length < 4) slots.push({ index: g.index, id: g.id, on: true });
  }
  return all;
}
const padAt = (k) => { const s = slots[k]; if (!s || !s.on) return null; const g = navigator.getGamepads()[s.index]; return g && g.connected ? g : null; };
export function padCount() { scan(); return slots.filter((s) => s.on).length; }

const dz = (v, d = 0.18) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);
const btn = (g, i) => (g.buttons[i] ? g.buttons[i].value || (g.buttons[i].pressed ? 1 : 0) : 0);

// Sondea mandos para generar eventos de menú (con autorepetición en direcciones)
export function pollUI(now) {
  scan();
  slots.forEach((s, k) => {
    const g = padAt(k); if (!g) { padPrev[k] = {}; return; }
    const prev = padPrev[k] || {};
    const cur = {
      up: btn(g, 12) > 0.5 || g.axes[1] < -0.55, down: btn(g, 13) > 0.5 || g.axes[1] > 0.55,
      left: btn(g, 14) > 0.5 || g.axes[0] < -0.55, right: btn(g, 15) > 0.5 || g.axes[0] > 0.55,
      accept: btn(g, 0) > 0.5, back: btn(g, 1) > 0.5, pause: btn(g, 9) > 0.5,
    };
    if (g.buttons.some((b) => b.pressed)) { lastPad = k; touchHide(true); }
    for (const name in cur) {
      const id = k + name;
      if (cur[name] && !prev[name]) { uiQueue.push(name); repeat[id] = now + 0.4; }
      else if (cur[name] && ['up', 'down', 'left', 'right'].includes(name) && now > repeat[id]) { uiQueue.push(name); repeat[id] = now + 0.12; }
    }
    padPrev[k] = cur;
  });
  return uiQueue.splice(0);
}
export function clearUI() { uiQueue.length = 0; }

// ---------- lectura de cada dispositivo ----------
const NONE = { steer: 0, throttle: 0, brake: 0, nitro: false, reset: false };
function kbA() {
  return {
    steer: (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
    throttle: keys.has('KeyW') ? 1 : 0, brake: keys.has('KeyS') ? 1 : 0,
    nitro: keys.has('Space') || keys.has('ShiftLeft'), reset: keys.has('KeyR'),
  };
}
function kbB() {
  return {
    steer: (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0),
    throttle: keys.has('ArrowUp') ? 1 : 0, brake: keys.has('ArrowDown') ? 1 : 0,
    nitro: keys.has('ShiftRight') || keys.has('ControlRight') || keys.has('Numpad0'), reset: keys.has('Delete'),
  };
}
function padCtl(g) {
  if (!g) return { ...NONE };
  let steer = dz(g.axes[0] || 0);
  if (btn(g, 14) > 0.5) steer = -1; if (btn(g, 15) > 0.5) steer = 1;
  return {
    steer,
    throttle: Math.max(btn(g, 7), btn(g, 0)),      // RT o A
    brake: Math.max(btn(g, 6), btn(g, 1)),          // LT o B
    nitro: btn(g, 2) > 0.5 || btn(g, 5) > 0.5,      // X o RB
    reset: btn(g, 3) > 0.5,                         // Y
  };
}
function merge(a, b) {
  return {
    steer: Math.abs(a.steer) > Math.abs(b.steer) ? a.steer : b.steer,
    throttle: Math.max(a.throttle, b.throttle), brake: Math.max(a.brake, b.brake), nitro: a.nitro || b.nitro, reset: a.reset || b.reset,
  };
}

// ---------- reparto de dispositivos ----------
// preferencias por jugador: 'auto' o uno de estos. Con un solo jugador, 'auto' = todos a la vez.
export const DEVICES = ['auto', 'pad0', 'pad1', 'pad2', 'pad3', 'wasd', 'arrows', 'touch'];
const NAMES = { all: 'Mando, teclado o pantalla', wasd: 'Teclado WASD + Espacio', arrows: 'Teclado flechas + Mayús dcha.', touch: 'Pantalla táctil', none: 'Sin dispositivo' };
function resolve(total, prefs) {
  if (total <= 1 && (!prefs[0] || prefs[0] === 'auto')) return ['all'];
  scan(); const out = [], used = new Set();
  for (let i = 0; i < total; i++) { const d = prefs[i]; if (d && d !== 'auto' && !used.has(d)) { out[i] = d; used.add(d); } }
  const pool = []; slots.forEach((s, k) => { if (s.on) pool.push('pad' + k); }); if (touchOn()) pool.push('touch'); pool.push('wasd', 'arrows');
  for (let i = 0; i < total; i++) if (!out[i]) { const d = pool.find((x) => !used.has(x)); out[i] = d || 'none'; if (d) used.add(d); }
  return out;
}
let active = ['all'];
// fija el reparto al empezar una carrera: nadie cambia de coche si se desconecta un mando
export function assignDevices(total, prefs = []) { active = resolve(total, prefs); lost.length = 0; }
const label = (d) => d.startsWith('pad') ? 'Mando ' + (+d[3] + 1) + (padAt(+d[3]) ? '' : ' (sin conectar)') : NAMES[d];
export function deviceName(index, total, prefs = []) {
  const d = resolve(total, prefs)[index];
  if (d === 'all') return padCount() ? 'Mando o teclado' : touchOn() ? 'Pantalla táctil' : 'Teclado';
  return label(d);
}
export const optionName = (d) => (d === 'auto' ? 'Automático' : label(d));
// jugador cuyo mando se acaba de desconectar, o -1
export function lostPlayer() {
  while (lost.length) { const k = lost.shift(); if (active[0] === 'all') { if (k === lastPad) return 0; continue; } const i = active.indexOf('pad' + k); if (i >= 0) return i; }
  return -1;
}

export function playerControl(index, total, truck) {
  const d = active[index] || 'none';
  if (d === 'all') { let c = merge(kbA(), kbB()); c = merge(c, padCtl(padAt(lastPad) || slots.map((s, k) => padAt(k)).find(Boolean))); return merge(c, touchCtl(truck)); }
  if (d === 'wasd') return kbA(); if (d === 'arrows') return kbB(); if (d === 'touch') return touchCtl(truck);
  if (d.startsWith('pad')) return padCtl(padAt(+d[3]));
  return { ...NONE };
}
export function rumble(index, total, strong, ms) {
  const d = active[index] || 'none'; const g = d === 'all' ? padAt(lastPad) : d.startsWith('pad') ? padAt(+d[3]) : null;
  try {
    if (g) g.vibrationActuator && g.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 });
    else if ((d === 'all' || d === 'touch') && touchOn() && strong > 0.45 && navigator.vibrate) navigator.vibrate(Math.min(60, ms / 4));
  } catch (e) { /* sin vibración */ }
}
