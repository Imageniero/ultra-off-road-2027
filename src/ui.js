import imageniero from './assets/imageniero.jpg';
import imagenieroDj from './assets/imageniero_dj.jpg';
import imagenieroCar from './assets/imageniero_car.jpg';
// Interfaz DOM: menús navegables con mando/teclado y HUD de carrera.
const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export const money = (n) => '$' + Math.round(n).toLocaleString('es-ES');
export const fmtTime = (t) => { if (!t) return '--:--.--'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(2).padStart(5, '0'); };

// estilos que viajan con el juego (así no dependen de que index.html esté actualizado)
const css = document.createElement('style');
css.textContent = `
  .panel { width: min(620px, 92vw); box-sizing: border-box; }
  .main .panel { width: min(46vw, 760px); }
  #fs { position: fixed; right: 1.2vw; bottom: 1.6vh; z-index: 50; width: 4.4vh; height: 4.4vh; min-width: 26px; min-height: 26px; padding: .7vh; border: 2px solid rgba(255,255,255,.7); border-radius: 8px; background: rgba(0,0,0,.45); color: #fff; opacity: .55; cursor: pointer; }
  #fs:hover { opacity: 1; background: #d0181c; } #fs svg { display: block; width: 100%; height: 100%; }
  .main .panel { width: min(41vw, 760px); }
  #menu.main { align-items: flex-start; padding-top: 3vh; } #menu.main .panel { overflow: visible; max-height: none; }
  .logo { width: max-content; }
  #menu.main .logo { margin-bottom: 2.6vh; } #menu.main .item { padding: .8vh 1.4vw; } #menu.main .items { gap: .4vh; }
  #dj { position: fixed; right: 2.4vw; bottom: 7vh; width: 20vw; border: 3px solid #fff; border-radius: 8px; box-shadow: 0 0 0 5px #d0181c, 0 0 40px rgba(64,255,224,.6); overflow: hidden; animation: djbeat .4403s ease-out infinite; pointer-events: none; }
  #dj .film { position: relative; width: 100%; aspect-ratio: 7 / 6; overflow: hidden; background: #000; }
  #dj .film > * { position: absolute; inset: 0; background-size: 100% 100%; }
  #dj .film .head { clip-path: ellipse(23% 29% at 49% 29%); animation: djhead .4403s ease-out infinite; }
  #dj .film .hand { clip-path: ellipse(13% 10% at 39% 85%); transform-origin: 46% 78%; animation: djhand .8806s ease-in-out infinite; }
  #dj .film .arm { clip-path: ellipse(17% 9% at 26% 60%); animation: djarm 1.7612s ease-in-out infinite; }
  #dj .film .lite { background: radial-gradient(ellipse 16% 5% at 20% 91%, rgba(80,240,255,.9), transparent 70%), radial-gradient(ellipse 15% 5% at 82% 89%, rgba(80,240,255,.9), transparent 70%), linear-gradient(90deg, transparent 84%, rgba(255,60,255,.75) 86%); mix-blend-mode: screen; animation: djlite .4403s steps(2, jump-none) infinite alternate; }
  #dj .film .disc { inset: auto; left: 4%; top: 84.5%; width: 32%; height: 14%; border-radius: 50%; background: conic-gradient(rgba(255,255,255,.55), transparent 12%, transparent 50%, rgba(255,255,255,.4) 56%, transparent 68%); mix-blend-mode: screen; animation: djspin 1.3s linear infinite; }
  #dj .film .disc.b { left: 66%; top: 82.5%; animation-duration: 1.1s; }
  #dj .film .eq { inset: auto; left: 3%; top: 4%; width: 26%; height: 16%; display: flex; gap: 6%; align-items: flex-end; }
  #dj .film .eq i { flex: 1; background: linear-gradient(#ff3ad0, #40ffe0); transform-origin: bottom; animation: djeq .4403s ease-in-out infinite alternate; }
  #dj .film .eq i:nth-child(2) { animation-delay: -.15s; } #dj .film .eq i:nth-child(3) { animation-delay: -.3s; } #dj .film .eq i:nth-child(4) { animation-delay: -.07s; } #dj .film .eq i:nth-child(5) { animation-delay: -.22s; }
  @keyframes djhead { 0% { transform: translateY(1.6%); } 100% { transform: translateY(0); } }
  @keyframes djhand { 0%, 100% { transform: translateX(-1.6%) rotate(-5deg); } 50% { transform: translateX(1.8%) rotate(5deg); } }
  @keyframes djarm { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(1.2%, 1%); } }
  @keyframes djlite { from { opacity: .25; filter: hue-rotate(0deg); } to { opacity: 1; filter: hue-rotate(60deg); } }
  @keyframes djspin { to { rotate: 360deg; } }
  @keyframes djeq { from { transform: scaleY(.2); } to { transform: scaleY(1); } }
  @keyframes djbeat { 0% { transform: scale(1.05) rotate(-1deg); } 100% { transform: scale(1) rotate(0); } }
  #tut { position: fixed; left: 50%; bottom: 8vh; transform: translateX(-50%); min-width: 34vw; max-width: 70vw; text-align: center; padding: 1.2vh 2vw; background: rgba(10,12,22,.88); border: 3px solid #fff; border-radius: 12px; box-shadow: 0 0 0 5px #1f8bff, 0 10px 40px rgba(0,0,0,.6); animation: tutin .35s ease-out; pointer-events: none; }
  #tut .tk { font: 1.5vh Arial, sans-serif; letter-spacing: .3vw; color: #7fc4ff; } #tut .tt2 { font-size: 3.4vh; color: #f4cc20; font-style: italic; text-shadow: 0 2px 0 #000; margin: .2vh 0; } #tut .ts { font: 600 2.1vh Arial, sans-serif; color: #fff; }
  #tut .tb { height: .8vh; background: #333; border-radius: 4px; margin-top: 1vh; overflow: hidden; } #tut .tb i { display: block; height: 100%; background: linear-gradient(90deg, #1f8bff, #40ffe0); transition: width .2s; }
  @keyframes tutin { from { transform: translateX(-50%) translateY(20px); opacity: 0; } to { transform: translateX(-50%); opacity: 1; } }
  .logo .l0 { font-size: 3.6vh; color: #fff; letter-spacing: .3vw; text-shadow: 0 3px 0 #000; }
  #menu .mascot { position: fixed; right: 0; bottom: 0; height: 82vh; aspect-ratio: 934 / 800; pointer-events: none; z-index: -1;
    -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 9%), linear-gradient(0deg, transparent 0, #000 14%), linear-gradient(180deg, transparent 0, #000 18%); -webkit-mask-composite: source-in; mask-image: linear-gradient(90deg, transparent 0, #000 9%), linear-gradient(0deg, transparent 0, #000 14%), linear-gradient(180deg, transparent 0, #000 18%); mask-composite: intersect; filter: drop-shadow(0 0 30px rgba(0,0,0,.55)); }
  #menu .mascot img { display: block; width: 100%; height: 100%; object-fit: cover; }
  #menu .mascot.small { height: 62vh; right: 1vw; }
  #menu .chk { position: fixed; left: 0; right: 0; bottom: 7vh; height: 9vh; z-index: -2; background: conic-gradient(#0c5a2a 25%, #05070c 0 50%, #0c5a2a 0 75%, #05070c 0) 0 0 / 9vh 9vh; opacity: .8; transform: skewY(-3deg); }
  .logo .l0 { display: inline-block; align-self: flex-start; padding: .5vh 1.2vw; margin-bottom: 1.2vh; background: #0c3a78; border: .5vh solid #fff; box-shadow: 0 0 0 .4vh #000, 0 .8vh 0 .4vh #000; color: #f4cc20; -webkit-text-stroke: 1px #000; font-size: 3.4vh; letter-spacing: .25vw; transform: skewY(4deg); }
  #menu .item { gap: 1.4vw; min-width: 0; }
  #menu .item .lab { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  #menu .item .val { flex: 0 0 auto; text-align: right; white-space: nowrap; }
  #menu .item { font-size: min(2.6vh, 4.6vw); } #menu .item .val { font-size: min(2.3vh, 4.1vw); } #menu .item { padding-left: min(1.4vw, 3vw); padding-right: min(1.4vw, 3vw); }
  @media (max-aspect-ratio: 4/5) { .panel { width: 94vw; padding: 2vh 3vw; } #menu .item { font-size: 4vw; padding: 1.2vh 2.4vw; } #menu .item .val { font-size: 3.6vw; } }
  #menu .item.sel { transform: none; }
  #board { transition: transform .28s ease, opacity .28s ease; }
  #board.tuck { transform: translateX(calc(-100% + 1.6vw)); opacity: .4; }
  .main .item.sel { transform: none; }
  .results .panel, .wide .panel { width: auto; min-width: min(620px, 92vw); }
  .shop .panel { width: min(600px, 54vw); }
  .hint { white-space: normal; min-height: 5.2vh; }
  .main .hint { height: 5.4vh; overflow: hidden; }
  .namebox { font-size: 5vh; letter-spacing: .3vw; background: rgba(0,0,0,.45); border: 2px solid #fff; border-radius: 8px; padding: 1vh 1.4vw; margin-bottom: .8vh; min-height: 6vh; color: #ffe680; }
  .nametip { font: 600 1.8vh Arial, sans-serif; color: #cfd6e6; margin-bottom: 1.4vh; }
  .caret { animation: blink .8s steps(2) infinite; }
  .letter { font-size: 3.4vh; color: #fff; }
  svg.thumb { display: block; width: min(46vh, 80vw); margin: .4vh 0 .8vh; filter: drop-shadow(0 4px 10px rgba(0,0,0,.6)); }
  .legend { font: 600 1.5vh Arial, sans-serif; color: #cfd6e6; margin-bottom: 1.2vh; }
  .legend i { display: inline-block; width: 1.2vh; height: 1.2vh; border-radius: 50%; border: 1px solid #000; margin: 0 .3vw 0 .8vw; vertical-align: middle; }
  .cuprow { display: flex; gap: 1.2vw; margin-bottom: 1.4vh; }
  .cuprow div { text-align: center; font: 700 1.6vh Arial, sans-serif; color: #cfd6e6; }
  .cuprow svg.thumb { width: 26vh; margin: 0 0 .4vh; }
  .jtag { display: inline-block; color: #000; border: 2px solid #000; border-radius: 5px; padding: 0 .35vw; margin-right: .45vw; font: 900 1.5vh Arial, sans-serif; vertical-align: middle; }
  #evt { position: absolute; left: 50%; top: 1.6vh; transform: translateX(-50%); min-width: 22vw; text-align: center; padding: .7vh 1.6vw .9vh; border-radius: 10px; color: #fff; text-shadow: 0 2px 0 #000;
    background: repeating-linear-gradient(-45deg, rgba(20,20,20,.88) 0 14px, rgba(60,50,0,.88) 14px 28px); border: 3px solid #ffd000; box-shadow: 0 6px 18px rgba(0,0,0,.55); animation: evtin .35s ease-out; }
  #evt .et { font: 900 3.4vh Arial Black, Arial, sans-serif; letter-spacing: .1vw; color: #ffd000; font-style: italic; }
  #evt .es { font: 700 1.8vh Arial, sans-serif; color: #fff; }
  #evt .eb { height: .6vh; margin-top: .6vh; background: rgba(255,255,255,.25); border-radius: 3px; overflow: hidden; } #evt .eb i { display: block; height: 100%; background: #ffd000; }
  @keyframes evtin { from { transform: translateX(-50%) scale(1.5); opacity: 0; } to { transform: translateX(-50%) scale(1); opacity: 1; } }
  .stats { margin-top: .8vh; font-size: 1.6vh; line-height: 2.6vh; }
  .stats .pips { margin: 0 1vw 0 .3vw; }
  .ar { font-style: normal; padding: .4vh .5vw; margin: -.4vh -.2vw; }
  .dense .item { padding-top: .75vh; padding-bottom: .75vh; } .dense .items { gap: .35vh; }
  .panel { max-height: 94vh; overflow-y: auto; scrollbar-width: thin; box-sizing: border-box; }
  #board.tt { padding: 1.2vh 1.4vw; min-width: 13vw; } #board.tt .ttl { font-size: 1.7vh; color: #8d96aa; } #board.tt .ttc { font-size: 4.4vh; line-height: 1.15; } #board.tt .ttd { font-size: 3vh; } #board .good { color: #60f080; } #board .bad { color: #ff7060; } #board.tt .tts { font: 700 1.9vh/1.45 Arial, sans-serif; color: #cfd6e6; margin-top: .4vh; } #board.tt b { color: #60c0ff; }
  #hud:not(.hidden) ~ #fs { bottom: 1.6vh; }
  /* móvil y tableta: letra más grande, menú a dos columnas y HUD compacto */
  body.touch #help { display: none; } body.touch.racing #fs { display: none; }
  body.touch .panel { touch-action: pan-y; }
  @media (orientation: landscape) {
    body.touch #menu .item { font-size: 4.6vh; padding: 1.7vh 1.4vw; } body.touch #menu .item .val { font-size: 4.1vh; } body.touch .ar { padding: 1.7vh 1.6vw; margin: -1.7vh -.6vw; font-size: 5vh; }
    body.touch h1 { font-size: 5vh; } body.touch .hint { font-size: 3.4vh; } body.touch .sub { font-size: 3.4vh; } body.touch .foot { display: none; }
    body.touch #menu.menu { padding-left: env(safe-area-inset-left); } body.touch #menu.main { padding: 3vh 0 0 calc(env(safe-area-inset-left) + 3vw); } body.touch .main .panel { width: 60vw; padding: 1vh 0; }
    body.touch #menu.main .items { display: grid; grid-template-columns: 1fr 1fr; gap: .6vh 1vw; } body.touch #menu.main .item { background: rgba(10,12,22,.66); padding: 2vh 1.1vw; font-size: 3.9vh; } body.touch #menu.main .item.sel { background: linear-gradient(90deg, #d0181c, #f07010); }
    body.touch #menu.main .logo { margin-bottom: 1.6vh; } body.touch .logo .l0 { font-size: 3vh; margin-bottom: .6vh; padding: .2vh 1vw; } body.touch .logo .l1 { font-size: 4.6vh; } body.touch .logo .l2 { font-size: 9vh; -webkit-text-stroke-width: 2px; } body.touch .logo .l3 { font-size: 4.6vh; }
    body.touch #menu .mascot { z-index: -1; height: 72vh; } body.touch .main .hint { font-size: 2.9vh; height: 8vh; margin-top: 1.8vh; }
    body.touch svg.thumb { width: 34vh; } body.touch .legend { font-size: 2.6vh; } body.touch table.res { font-size: 3.4vh; } body.touch table.res th { font-size: 2.6vh; } body.touch .record, body.touch .wallet { font-size: 3.6vh; } body.touch .stats { font-size: 2.8vh; line-height: 4.4vh; } body.touch .shop .panel { width: 58vw; }
    body.touch .cuprow svg.thumb { width: 24vh; } body.touch .cuprow div { font-size: 2.6vh; }
    body.touch table.board { font-size: 2.9vh; } body.touch table.board td { padding: .1vh .5vw; } body.touch table.board th { display: none; } body.touch table.board .nit, body.touch table.board .cash { display: none; } body.touch .jtag { font-size: 2.3vh; }
    body.touch #board { left: calc(env(safe-area-inset-left) + 1vw); } body.touch #board.tt .ttl, body.touch #board.tt .tts { font-size: 2.9vh; } body.touch #board.tt .ttc { font-size: 6vh; } body.touch #board.tt .ttd { font-size: 4.4vh; }
    body.touch #tut { bottom: auto; top: 3vh; } body.touch #tut .ts { font-size: 3.2vh; } body.touch #tut .tt2 { font-size: 4vh; } body.touch #tut .tk { display: none; } body.touch #evt .es { font-size: 2.8vh; } body.touch #dj { right: auto; left: 40vw; bottom: 3vh; width: 18vw; }
  }
`;
document.head.appendChild(css);
// botón de pantalla completa (esquina inferior derecha; también F11)
{
  const fs = document.createElement('button'); fs.id = 'fs'; fs.title = 'Pantalla completa (F11)'; fs.tabIndex = -1;
  fs.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6"/></svg>';
  fs.addEventListener('click', () => { fs.blur(); if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); });
  if (!document.documentElement.requestFullscreen) fs.style.display = 'none';
  const add = () => document.body.appendChild(fs); if (document.body) add(); else window.addEventListener('DOMContentLoaded', add);
}

let current = null;

// items: {label, value, hint, disabled, onAccept, onLeft, onRight, html}
export function showMenu(spec) {
  document.body.classList.add('menuon'); current = spec; spec.index = spec.index ?? Math.max(0, spec.items.findIndex((i) => !i.disabled));
  render();
}
export function hideMenu() { document.body.classList.remove('menuon'); current = null; $('menu').className = 'hidden'; $('menu').innerHTML = ''; }
export function menuActive() { return !!current; }
export function refreshMenu() { if (current) render(); }

function render() {
  const s = current; const el = $('menu');
  el.className = 'menu ' + (s.className || '');
  let h = '<div class="panel">';
  if (s.logo) h += '<div class="logo"><span class="l0">IMAGENIERO\'S</span><span class="l1">ULTRA</span><span class="l2">OFF ROAD</span><span class="l3">2027</span></div>';
  if (s.title) h += `<h1>${esc(s.title)}</h1>`;
  if (s.subtitle) h += `<div class="sub">${s.subtitle}</div>`;
  if (s.header) h += `<div class="header">${typeof s.header === 'function' ? s.header() : s.header}</div>`;
  h += '<div class="items">';
  s.items.forEach((it, i) => {
    const val = typeof it.value === 'function' ? it.value() : it.value;
    const label = typeof it.label === 'function' ? it.label() : it.label;
    const dis = typeof it.disabled === 'function' ? it.disabled() : it.disabled;
    h += `<div class="item${i === s.index ? ' sel' : ''}${dis ? ' dis' : ''}" data-i="${i}"><span class="lab">${label}</span>` +
      (val !== undefined ? `<span class="val">${(it.onLeft ? '<i class="ar" data-d="left">◀</i> ' : '')}${val}${(it.onRight ? ' <i class="ar" data-d="right">▶</i>' : '')}</span>` : '') + '</div>';
  });
  h += '</div>';
  const it = s.items[s.index]; const hint = it && (typeof it.hint === 'function' ? it.hint() : it.hint);
  h += `<div class="hint">${hint || '&nbsp;'}</div>`;
  h += `<div class="foot">${s.footer || 'Ⓐ / Intro: aceptar &nbsp;·&nbsp; Ⓑ / Esc: atrás &nbsp;·&nbsp; ✚ / flechas: mover'}</div></div>`;
  if (s.logo) h += `<div class="chk"></div><div class="mascot"><img src="${imagenieroCar}" alt="Imageniero"></div>`;
  else if (s.mascot) h += `<div class="mascot small"><img src="${imagenieroCar}" alt="Imageniero"></div>`;
  const old = el.querySelector('.panel'), top = old && el.dataset.t === (s.title || '') ? old.scrollTop : 0;
  el.innerHTML = h; el.dataset.t = s.title || ''; el.querySelector('.panel').scrollTop = top;
  el.querySelectorAll('.item').forEach((n) => {
    n.onpointerenter = (e) => { if (e.pointerType !== 'mouse') return; const i = +n.dataset.i; if (current && current.index !== i) { current.index = i; render(); } };
    n.onclick = (e) => { if (!current) return; current.index = +n.dataset.i; const a = e.target.closest && e.target.closest('.ar'); menuInput(a ? a.dataset.d : 'accept'); };
  });
}

export function menuInput(action, sound) {
  const s = current; if (!s) return;
  const n = s.items.length; const it = s.items[s.index];
  const isDis = (x) => (typeof x.disabled === 'function' ? x.disabled() : x.disabled);
  if (action === 'up' || action === 'down') {
    let i = s.index; for (let k = 0; k < n; k++) { i = (i + (action === 'up' ? n - 1 : 1)) % n; if (!isDis(s.items[i])) break; }
    s.index = i; sound && sound.ui(); render();
  } else if (action === 'left' && it.onLeft) { it.onLeft(); sound && sound.ui(); if (current === s) render(); }
  else if (action === 'right' && it.onRight) { it.onRight(); sound && sound.ui(); if (current === s) render(); }
  else if (action === 'accept') {
    if (isDis(it)) { sound && sound.deny(); return; }
    if (it.onAccept) { const r = it.onAccept(); if (r === false) sound && sound.deny(); else sound && sound.ok(); if (current === s) render(); }
    else if (it.onRight) { it.onRight(); sound && sound.ui(); if (current === s) render(); }
  } else if (action === 'back' && s.onBack) { sound && sound.ui(); s.onBack(); }
}

// ---------- HUD ----------
export function tutShow(title, sub, prog) {
  let el = $('tut'); if (!el) { el = document.createElement('div'); el.id = 'tut'; el.style.display = 'none'; $('hud').appendChild(el); }
  if (!title) { el.style.display = 'none'; el.dataset.k = ''; return; }
  const k = title + '|' + sub; if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = `<div class="tk">TUTORIAL</div><div class="tt2">${title}</div><div class="ts">${sub}</div><div class="tb"><i></i></div>`; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  el.style.display = 'block'; el.querySelector('i').style.width = Math.round((prog || 0) * 100) + '%';
}
export function hudShow(v) { $('hud').className = v ? '' : 'hidden'; document.body.classList.toggle('racing', !!v); }
function hudBoard(race, COLORS) {
  let h = '<table class="board"><tr><th></th><th>POS</th><th>VUELTA</th><th>NITRO</th><th></th></tr>';
  for (const t of race.trucks) {
    const c = COLORS[t.colorIdx].css;
    h += `<tr class="${t.human ? 'hum' : ''}"><td><span class="chip" style="background:${c}"></span>${t.human ? `<b class="jtag" style="background:${c}">J${t.playerIndex + 1}</b>` : ''}${esc(t.name)}</td><td class="pos">${t.place}º</td><td>${t.finished ? 'META' : Math.min(race.laps, t.lap + 1) + '/' + race.laps}</td><td class="nit">${t.nitro}</td><td class="cash">${t.human && race.cfg.cash ? '+' + money(t.earned) : ''}</td></tr>`;
  }
  h += '</table>';
  $('board').innerHTML = h;
}
function hudTT(race) {
  const t = race.humans[0], g = race.tt, d = g.delta; const cur = race.time - t.lapStart;
  $('board').innerHTML = `<div class="ttl">VUELTA ${t.lap + 1}</div><div class="ttc">${fmtTime(cur)}</div><div class="ttd ${d === null ? '' : d <= 0 ? 'good' : 'bad'}">${d === null ? '&nbsp;' : (d <= 0 ? '−' : '+') + Math.abs(d).toFixed(2)}</div><div class="tts">Última ${fmtTime(g.last)}<br>Fantasma ${g.best ? fmtTime(g.best.t) : '--:--.--'}<br>Nitros <b>${t.nitro}</b></div>`;
}
export function hudUpdate(race, COLORS, trackName) {
  $('board').classList.toggle('tt', !!race.tt);
  if (race.tt) { hudTT(race); } else hudBoard(race, COLORS);
  $('timer').innerHTML = `<div class="tn">${esc(trackName)}</div><div class="tt">${fmtTime(race.time)}</div>`;
  const big = $('big');
  if (race.messageT > 0) { if (big.textContent !== race.message) { big.textContent = race.message; big.className = 'pop'; void big.offsetWidth; big.className = 'pop go'; } }
  else if (big.textContent) { big.textContent = ''; big.className = ''; }
  let evt = $('evt'); if (!evt) { evt = document.createElement('div'); evt.id = 'evt'; evt.style.display = 'none'; $('hud').appendChild(evt); }
  const eb = race.eventBanner;
  if (eb && eb.t > 0) {
    if (evt.dataset.k !== eb.text) { evt.dataset.k = eb.text; evt.style.animation = 'none'; void evt.offsetWidth; evt.style.animation = ''; evt.innerHTML = `<div class="et">${esc(eb.text)}</div><div class="es">${esc(eb.sub)}</div><div class="eb"><i></i></div>`; }
    evt.style.display = 'block'; evt.querySelector('i').style.width = Math.min(100, eb.t / (eb.dur || 20) * 100) + '%';
  } else if (evt.style.display !== 'none') { evt.style.display = 'none'; evt.dataset.k = ''; }
  let dj = $('dj'); if (!dj) { dj = document.createElement('div'); dj.id = 'dj'; dj.style.display = 'none'; dj.innerHTML = `<div class="film">${["base", "arm", "hand", "head"].map((c) => `<div class="${c}" style="background-image:url(${imagenieroDj})"></div>`).join("")}<div class="lite"></div><div class="disc"></div><div class="disc b"></div><div class="eq"><i></i><i></i><i></i><i></i><i></i></div></div><div class="cap">🎧 IMAGENIERO DJ</div>`; $('hud').appendChild(dj); }
  const dv = race.djShow > 0.05; if (dv && dj.style.display === 'none') dj.style.display = 'block'; else if (!dv && dj.style.display !== 'none') dj.style.display = 'none';
  if (dv) dj.style.opacity = Math.min(1, race.djShow);
  const wrong = race.humans.some((t) => t.wrong > 0.8 && !t.finished);
  $('warn').textContent = wrong ? '¡SENTIDO CONTRARIO!' : race.hurry > 0 && race.state === 'racing' ? `La carrera termina en ${Math.ceil(race.hurry)} s` : '';
}
export function loading(v, text) { $('loading').className = v ? '' : 'hidden'; if (text) $('loadtext').textContent = text; }
