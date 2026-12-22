// Controles táctiles: palanca flotante a la izquierda y botones a la derecha.
// Modo «apuntar»: el coche va hacia donde señala la palanca (y acelera solo). Modo «volante»: izquierda/derecha + botón de gas.
const css = document.createElement('style');
css.textContent = `
  html, body { touch-action: none; overscroll-behavior: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
  #touch { position: fixed; inset: 0; z-index: 20; pointer-events: none; display: none; }
  body.touch.racing #touch { display: block; } body.touch.padmode #touch, body.menuon #touch { display: none !important; }
  #touch > * { position: absolute; pointer-events: auto; touch-action: none; }
  #tzone { left: 0; bottom: 0; width: 46%; height: 78%; }
  #tstick { left: calc(env(safe-area-inset-left) + 5vw); bottom: 9vh; width: 34vh; height: 34vh; border-radius: 50%; border: .5vh solid rgba(255,255,255,.55); background: rgba(10,12,22,.28); pointer-events: none !important; box-sizing: border-box; }
  #tstick i { position: absolute; left: 50%; top: 50%; width: 15vh; height: 15vh; margin: -7.5vh; border-radius: 50%; background: rgba(208,24,28,.85); border: .4vh solid #fff; box-sizing: border-box; }
  .tb-btn { display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 50%; border: .5vh solid rgba(255,255,255,.8); color: #fff; font: 900 2.9vh Arial Black, Arial, sans-serif; text-shadow: 0 2px 0 #000; box-sizing: border-box; opacity: .82; }
  .tb-btn.on { opacity: 1; filter: brightness(1.35); transform: scale(.95); }
  #tnitro { right: calc(env(safe-area-inset-right) + 3vw); bottom: 34vh; width: 23vh; height: 23vh; background: rgba(30,120,240,.75); }
  #tnitro b { font-size: 4.6vh; color: #ffe680; }
  #tbrake { right: calc(env(safe-area-inset-right) + 3vw + 21vh); bottom: 12vh; width: 21vh; height: 21vh; background: rgba(208,24,28,.72); }
  #tgas { right: calc(env(safe-area-inset-right) + 3vw); bottom: 7vh; width: 25vh; height: 25vh; background: rgba(24,160,64,.78); }
  #touch:not(.wheel) #tgas { display: none; } #touch:not(.wheel) #tnitro { bottom: 30vh; } #touch:not(.wheel) #tbrake { bottom: 7vh; right: calc(env(safe-area-inset-right) + 3vw + 14vh); }
  #tpause, #treset { width: 12vh; height: 12vh; top: 13vh; background: rgba(10,12,22,.7); font-size: 4.4vh; }
  #tpause { right: calc(env(safe-area-inset-right) + 2vw); } #treset { right: calc(env(safe-area-inset-right) + 2vw + 15vh); }
  #rotate { display: none; position: fixed; inset: 0; z-index: 60; background: rgba(8,10,20,.94); color: #f4cc20; align-items: center; justify-content: center; flex-direction: column; text-align: center; font-size: 6vw; gap: 3vh; }
  #rotate span { font-size: 18vw; animation: rot 2s ease-in-out infinite; } @keyframes rot { 0%, 30% { transform: rotate(0); } 70%, 100% { transform: rotate(90deg); } }
  @media (orientation: portrait) { body.touch.racing #rotate { display: flex; } }
`;
document.head.appendChild(css);

const st = { x: 0, y: 0, stick: false, nitro: false, brake: false, gas: false, reset: false };
let on = false, mode = 'aim', el = null, nitroEl = null, knob = null, stick = null, onPause = () => {}, freeStick = () => {}, ox = 0, oy = 0;

function build() {
  el = document.createElement('div'); el.id = 'touch';
  el.innerHTML = '<div id="tzone"></div><div id="tstick"><i></i></div><div id="tnitro" class="tb-btn">NITRO<b>0</b></div><div id="tbrake" class="tb-btn">FRENO</div><div id="tgas" class="tb-btn">GAS</div><div id="treset" class="tb-btn">↺</div><div id="tpause" class="tb-btn">❚❚</div>';
  document.body.appendChild(el);
  const r = document.createElement('div'); r.id = 'rotate'; r.innerHTML = '<span>📱</span>Gira el móvil para jugar'; document.body.appendChild(r);
  const q = (s) => el.querySelector(s); nitroEl = q('#tnitro b'); knob = q('#tstick i'); stick = q('#tstick');
  const zone = q('#tzone'); let pid = null;
  const move = (e) => {
    const R = stick.offsetWidth / 2 || 60; let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy);
    if (d > R) { ox += dx * (1 - R / d); oy += dy * (1 - R / d); dx *= R / d; dy *= R / d; place(R); }   // la palanca sigue al dedo
    st.x = dx / R; st.y = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
  };
  const place = (R) => { stick.style.left = ox - R + 'px'; stick.style.top = oy - R + 'px'; stick.style.bottom = 'auto'; };
  zone.addEventListener('pointerdown', (e) => { if (pid !== null) return; pid = e.pointerId; try { zone.setPointerCapture(pid); } catch (x) { /* sin captura */ } ox = e.clientX; oy = e.clientY; st.stick = true; st.x = st.y = 0; place(stick.offsetWidth / 2); });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === pid) move(e); });
  freeStick = () => { pid = null; st.stick = false; st.x = st.y = 0; knob.style.transform = ''; stick.style.left = stick.style.top = stick.style.bottom = ''; };
  const up = (e) => { if (e.pointerId === pid) freeStick(); };
  zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up); zone.addEventListener('lostpointercapture', up);
  const hold = (id, key) => { const b = q(id); const set = (v) => (e) => { st[key] = v; b.classList.toggle('on', v); if (v) { try { b.setPointerCapture(e.pointerId); } catch (x) { /* sin captura */ } } }; b.addEventListener('pointerdown', set(true)); b.addEventListener('pointerup', set(false)); b.addEventListener('pointercancel', set(false)); b.addEventListener('lostpointercapture', set(false)); };
  hold('#tnitro', 'nitro'); hold('#tbrake', 'brake'); hold('#tgas', 'gas'); hold('#treset', 'reset');
  q('#tpause').addEventListener('pointerdown', () => onPause());
  el.classList.toggle('wheel', mode === 'wheel');
}
function enable() { if (on) return; on = true; document.body.classList.add('touch'); if (!el) build(); }
export function initTouch(pauseCb) {
  onPause = pauseCb;
  if (window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches) enable();
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { enable(); touchHide(false); } }, true);
  window.addEventListener('contextmenu', (e) => { if (on) e.preventDefault(); });
}
export const touchOn = () => on;
export function touchHide(v) { if (on) document.body.classList.toggle('padmode', v); }
export function setTouchMode(m) { mode = m === 'wheel' ? 'wheel' : 'aim'; if (el) el.classList.toggle('wheel', mode === 'wheel'); }
export function touchRelease() { freeStick(); st.nitro = st.brake = st.gas = st.reset = false; if (el) el.querySelectorAll('.on').forEach((b) => b.classList.remove('on')); }
export function touchHud(truck) { if (on && nitroEl && truck && nitroEl.textContent !== String(truck.nitro)) nitroEl.textContent = truck.nitro; }

// steer: + = derecha (igual que teclado y mando)
export function touchCtl(truck) {
  const c = { steer: 0, throttle: 0, brake: st.brake ? 1 : 0, nitro: st.nitro, reset: st.reset };
  if (!on) return { steer: 0, throttle: 0, brake: 0, nitro: false, reset: false };
  const mag = Math.hypot(st.x, st.y);
  if (mode === 'wheel') { c.steer = Math.abs(st.x) < 0.12 ? 0 : Math.max(-1, Math.min(1, st.x * 1.25)); c.throttle = st.gas ? 1 : 0; }
  else if (st.stick && mag > 0.25 && truck) {
    // la cámara es fija: derecha de la pantalla = +x, abajo = +z
    let want = Math.atan2(st.x, st.y) - truck.heading; while (want > Math.PI) want -= 2 * Math.PI; while (want < -Math.PI) want += 2 * Math.PI;
    c.steer = -Math.max(-1, Math.min(1, want * 2.6)); c.throttle = st.brake ? 0 : Math.min(1, mag * 1.3);
  }
  return c;
}
