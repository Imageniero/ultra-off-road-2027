// Entrada: teclado + mandos (Gamepad API). Control de carrera por jugador y eventos de menú.

const keys = new Set();
const uiQueue = [];
let padPrev = [];
let repeat = {};

const UI_KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  Enter: 'accept', Space: 'accept', Escape: 'back', Backspace: 'back', KeyP: 'pause',
};

let textCb = null;
export function setTextMode(cb) { textCb = cb; }
window.addEventListener('keydown', (e) => {
  if (textCb && (e.key.length === 1 || e.code === 'Backspace' || e.code === 'Enter' || e.code === 'NumpadEnter')) { e.preventDefault(); textCb(e.code === 'Backspace' ? '\b' : e.key.length === 1 ? e.key : '\n'); return; }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  if (!e.repeat || ['up', 'down', 'left', 'right'].includes(UI_KEYS[e.code])) {
    if (UI_KEYS[e.code]) uiQueue.push(UI_KEYS[e.code]);
    if (e.code === 'Escape') uiQueue.push('pause');
  }
  keys.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

function pads() {
  const out = [];
  const gp = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const g of gp) if (g && g.connected && g.buttons.length >= 4) out.push(g);
  return out;
}
export function padCount() { return pads().length; }

const dz = (v, d = 0.18) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);
const btn = (g, i) => (g.buttons[i] ? g.buttons[i].value || (g.buttons[i].pressed ? 1 : 0) : 0);

// Sondea mandos para generar eventos de menú (con autorepetición en direcciones)
export function pollUI(now) {
  const ps = pads();
  ps.forEach((g, k) => {
    const prev = padPrev[k] || {};
    const cur = {
      up: btn(g, 12) > 0.5 || g.axes[1] < -0.55, down: btn(g, 13) > 0.5 || g.axes[1] > 0.55,
      left: btn(g, 14) > 0.5 || g.axes[0] < -0.55, right: btn(g, 15) > 0.5 || g.axes[0] > 0.55,
      accept: btn(g, 0) > 0.5, back: btn(g, 1) > 0.5, pause: btn(g, 9) > 0.5,
    };
    for (const name in cur) {
      const id = k + name;
      if (cur[name] && !prev[name]) { uiQueue.push(name); repeat[id] = now + 0.4; }
      else if (cur[name] && ['up', 'down', 'left', 'right'].includes(name) && now > repeat[id]) { uiQueue.push(name); repeat[id] = now + 0.12; }
    }
    padPrev[k] = cur;
  });
  const q = uiQueue.splice(0);
  return q;
}
export function clearUI() { uiQueue.length = 0; }

// Dispositivos disponibles para asignar a jugadores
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

// Controles del jugador `index` de `total` humanos.
// 1 jugador: usa todo (mando 0 + ambos teclados). Varios: mandos primero, luego teclado WASD, luego flechas.
export function playerControl(index, total) {
  const ps = pads();
  if (total <= 1) {
    let c = merge(kbA(), kbB());
    if (ps[0]) c = merge(c, padCtl(ps[0]));
    return c;
  }
  if (index < ps.length) return padCtl(ps[index]);
  const k = index - ps.length;
  if (k === 0) return kbA();
  if (k === 1) return kbB();
  return { steer: 0, throttle: 0, brake: 0, nitro: false, reset: false };
}
export function deviceName(index, total) {
  const n = padCount();
  if (total <= 1) return n ? 'Mando o teclado' : 'Teclado';
  if (index < n) return 'Mando ' + (index + 1);
  const k = index - n;
  return k === 0 ? 'Teclado WASD + Espacio' : k === 1 ? 'Teclado flechas + Mayús dcha.' : 'Sin dispositivo';
}
export function rumble(index, total, strong, ms) {
  const ps = pads();
  const g = total <= 1 ? ps[0] : ps[index];
  try { g && g.vibrationActuator && g.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }); } catch (e) { /* sin vibración */ }
}
