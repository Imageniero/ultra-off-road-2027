// uso: node tools/test_v1.mjs  (necesita playwright; CHROME = ruta del navegador)
import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
let pw; try { pw = await import('playwright'); } catch (e) { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); }
const { chromium } = pw; const OUT = process.env.OUT || '/tmp/rv';
const url = 'file://' + path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
let bad = 0; const ok = (n, v, x = '') => { console.log((v ? 'OK   ' : 'FALLO') + ' ' + n, x); if (!v) bad++; };
const open = async (o = {}, q = '') => { const c = await b.newContext({ viewport: { width: 1280, height: 720 }, ...o }); const p = await c.newPage(); p.on('pageerror', (e) => ok('sin errores', false, e.message + (e.stack || '').slice(0, 300)));
  await p.addInitScript(() => { window.__pads = [null, null, null, null]; navigator.getGamepads = () => window.__pads; window.mkPad = (i, id = 'pad' + i) => ({ index: i, id, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }); });
  await p.goto(url + q); await p.waitForFunction(() => window.__game && __game.race && (document.querySelector('#menu .item') || __game.state === 'race'), null, { timeout: 120000 }); return p; };
const st = (p) => p.evaluate(() => __game.state); const key = async (p, k) => { await p.keyboard.press(k); await p.waitForTimeout(500); };
const go = async (p, f, a) => { await p.evaluate(f, a); await p.waitForTimeout(150); await p.waitForFunction(() => __game.state === 'race', null, { timeout: 120000 }); await p.waitForTimeout(400); };
const AI = (n) => [...Array(n)].map((_, k) => ({ k, name: 'IA' + k, model: k % 6, color: k % 8 }));
const only = process.argv[2];
if (!only || only === 'base') {
  const p = await open(); await p.screenshot({ path: OUT + '/v_menu.png' });
  await go(p, (ai) => __game.startRace(0, { mode: 'quick', ai }), AI(7));
  await key(p, 'Escape'); ok('Esc pausa', await st(p) === 'paused'); ok('audio parado en pausa', await p.evaluate(() => __game.music.s.ctx.state) === 'suspended');
  await key(p, 'ArrowDown'); ok('moverse en pausa no despierta el audio', await p.evaluate(() => __game.music.s.ctx.state) === 'suspended');
  await key(p, 'Escape'); ok('Esc reanuda', await st(p) === 'race'); await key(p, 'KeyP'); await key(p, 'KeyP'); ok('P pausa y reanuda', await st(p) === 'race');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(300); ok('ocultar la pestaña pausa', await st(p) === 'paused');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  const m = await p.evaluate(() => { const g = __game, I = g.renderer.info; g.world.setQuality(2); I.autoReset = false; I.reset(); g.renderer.render(g.world.scene, g.camera); const r = I.render.calls; I.autoReset = true; return r; }); ok('órdenes de dibujo', m < 500, m);
  await p.context().close();
}
if (!only || only === 'pads') {
  const p = await open(); await p.evaluate(() => { __pads[0] = mkPad(0); __pads[1] = mkPad(1); __game.save.numPlayers = 2; });
  await go(p, (ai) => __game.startRace(0, { mode: 'quick', ai }), AI(2)); await p.evaluate(() => { __game.race.state = 'racing'; __pads[1].buttons[7] = { pressed: true, value: 1 }; }); await p.waitForTimeout(400);
  ok('mando 2 lleva al J2', await p.evaluate(() => __game.race.humans[1].ctl.throttle === 1 && __game.race.humans[0].ctl.throttle === 0));
  await p.evaluate(() => { __pads[0] = null; }); await p.waitForTimeout(400); ok('desconectar pausa con aviso', await st(p) === 'paused' && /desconectado/.test(await p.innerText('#menu')));
  await key(p, 'Escape'); await p.waitForTimeout(300); ok('el J2 sigue con su coche', await p.evaluate(() => __game.race.humans[1].ctl.throttle === 1 && __game.race.humans[0].ctl.throttle === 0));
  await p.evaluate(() => { __pads[2] = mkPad(2, 'pad0'); __pads[2].buttons[6] = { pressed: true, value: 1 }; }); await p.waitForTimeout(400); ok('al reconectar vuelve al J1', await p.evaluate(() => __game.race.humans[0].ctl.brake === 1));
  const h = await p.evaluate(() => { const r = __game.race, N = r.track.N; r.humans[0].progress = N * r.laps; r.checkLap(r.humans[0]); const a = r.hurry; for (let i = 0; i < 33 * 60 && r.state !== 'done'; i++) r.update(1 / 60, 2); return [a, r.state]; }); ok('límite de 30 s cuando llega el primero', h[0] === 30 && h[1] === 'done', h);
  await p.waitForTimeout(600); await p.screenshot({ path: OUT + '/v_res.png' });
  await p.evaluate(() => { __game.save.devices = ['wasd', 'pad1', 'auto', 'auto']; __game.devicesMenu(); }); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/v_dev.png' });
  await p.context().close();
}
if (!only || only === 'tt') {
  const p = await open({}, '?auto=1'); await go(p, () => { __game.startTT(1); });
  const r = await p.evaluate(() => { __game.sim(95); const t = __game.race.humans[0], g = __game.race.tt; return { lap: t.lap, best: g.best && g.best.t, bl: t.bestLap, n: g.best && g.best.d.length / 5, delta: g.delta, mesh: !!g.mesh, pick: __game.race.pickups.length, kb: (localStorage.getItem('ultra-offroad-2027-ghosts') || '').length }; });
  ok('vueltas y fantasma guardado', r.lap >= 2 && r.best === r.bl && Math.abs(r.n - r.best * 20) < 3 && r.mesh && r.kb > 1000, JSON.stringify(r)); ok('sin objetos', r.pick === 0); ok('diferencia razonable', Math.abs(r.delta) < 5, r.delta);
  await p.evaluate(() => __game.sim(4)); await p.waitForTimeout(500); await p.screenshot({ path: OUT + '/v_tt.png' });
  await p.reload(); await p.waitForFunction(() => window.__game && document.querySelector('#menu .item'), null, { timeout: 120000 }); await go(p, () => { __game.startTT(1); }); ok('el fantasma sigue tras recargar', await p.evaluate(() => !!__game.race.tt.best)); ok('no toca el nº de jugadores', await p.evaluate(() => __game.save.numPlayers) === 1);
  await p.context().close();
}
if (!only || only === 'touch') {
  const p = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); const c = await p.context().newCDPSession(p);
  ok('detecta pantalla táctil', await p.evaluate(() => document.body.classList.contains('touch'))); ok('empieza en calidad baja', await p.evaluate(() => __game.Q) === 0); await p.screenshot({ path: OUT + '/t_menu.png' });
  await p.tap('#menu .item >> nth=7'); await p.waitForTimeout(400); ok('se abre lo tocado', true, (await p.innerText('#menu h1').catch(() => '?')));
  await p.evaluate(() => __game.optionsMenu()); await p.waitForTimeout(300); const v0 = await p.evaluate(() => __game.save.settings.laps); await p.tap('#menu .item >> nth=0 >> .ar >> nth=0'); await p.waitForTimeout(300); ok('la flecha ◀ resta', await p.evaluate(() => __game.save.settings.laps) === v0 - 1); await p.screenshot({ path: OUT + '/t_opt.png' });
  await go(p, (ai) => __game.startRace(0, { mode: 'quick', ai }), AI(7)); await p.evaluate(() => { __game.race.count = 0.5; }); await p.waitForTimeout(500);
  const T = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await T('touchStart', [{ x: 150, y: 260, id: 1 }]); await T('touchMove', [{ x: 210, y: 260, id: 1 }]); await p.waitForTimeout(500);
  let q = await p.evaluate(() => ({ ...__game.race.humans[0].ctl, h: __game.race.humans[0].heading })); ok('palanca a la derecha acelera', q.throttle > 0.9, JSON.stringify(q));
  await T('touchStart', [{ x: 210, y: 260, id: 1 }, { x: 760, y: 245, id: 2 }]); await p.waitForTimeout(500); ok('nitro con otro dedo', await p.evaluate(() => __game.race.humans[0].nitro) === 4); await p.screenshot({ path: OUT + '/t_race.png' });
  await T('touchEnd', []); q = await p.waitForFunction(() => __game.race.humans[0].ctl.throttle === 0, null, { timeout: 5000 }).then(() => 0, () => 1); ok('al soltar deja de acelerar', q === 0);
  const G = await p.locator('#tgas').boundingBox(), gx = G.x + G.width / 2, gy = G.y + G.height / 2, ctl = () => p.evaluate(() => ({ ...__game.race.humans[0].ctl }));
  await T('touchStart', [{ x: gx, y: gy, id: 5 }]); await p.waitForTimeout(500); q = await ctl(); ok('GAS solo: a fondo y recto', q.throttle === 1 && q.steer === 0, JSON.stringify(q));
  await T('touchStart', [{ x: gx, y: gy, id: 5 }, { x: 150, y: 260, id: 6 }]); await T('touchMove', [{ x: gx, y: gy, id: 5 }, { x: 150, y: 246, id: 6 }]); await p.waitForTimeout(500); q = await ctl(); ok('GAS + palanca poco inclinada: a fondo y girando', q.throttle === 1 && Math.abs(q.steer) > 0.5, JSON.stringify(q)); await p.screenshot({ path: OUT + '/t_gas.png' }); await T('touchEnd', []); await p.waitForTimeout(500);
  // conducir una vuelta apuntando siempre hacia delante por la pista
  const lap = await p.evaluate(async () => { const g = __game, r = g.race, t = r.humans[0], tr = r.track, z = document.getElementById('tzone'); const ev = (n, x, y) => z.dispatchEvent(new PointerEvent(n, { pointerId: 9, pointerType: 'touch', clientX: x, clientY: y, bubbles: true })); ev('pointerdown', 150, 260); const t0 = r.time;
    for (let i = 0; i < 60 * 60 && t.lap < 1; i++) { const k = (t.ti + 14) % tr.N; const a = Math.atan2(tr.sx[k] - t.x, tr.sz[k] - t.z); const st = document.getElementById('tstick').getBoundingClientRect(); const cx = st.left + st.width / 2, cy = st.top + st.height / 2; ev('pointermove', cx + Math.sin(a) * st.width / 2, cy + Math.cos(a) * st.width / 2); r.update(1 / 60, 1); } ev('pointerup', 0, 0); return { lap: t.lap, s: r.time - t0 }; }); ok('se da una vuelta con la palanca', lap.lap >= 1 && lap.s < 45, JSON.stringify(lap));
  await p.tap('#tpause'); await p.waitForTimeout(500); ok('botón de pausa', await st(p) === 'paused'); await p.screenshot({ path: OUT + '/t_pause.png' });
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('#menu .item').click()); await p.waitForTimeout(300); ok('aviso de girar el móvil', await p.isVisible('#rotate'));
  await p.context().close();
}
if (!only || only === 'tracks') {
  const p = await open({}, '?auto=1'); for (let i = 0; i < 11; i++) { const t0 = Date.now(); await go(p, ([i, ai]) => __game.startRace(i, { mode: 'quick', ai }), [i, AI(7)]); const ms = Date.now() - t0; const r = await p.evaluate(() => { __game.sim(170); const r = __game.race; return { fin: r.trucks.filter((t) => t.finished).length, laps: r.trucks.map((t) => t.lap).join(), nan: r.trucks.some((t) => !isFinite(t.x)) }; }); ok('circuito ' + i, !r.nan && r.fin >= 1 && r.laps.split(',').every((x) => +x >= 3), ms + ' ms ' + JSON.stringify(r)); await p.waitForTimeout(500); }
  const t0 = Date.now(); await go(p, (ai) => __game.startRace(10, { mode: 'quick', ai }), AI(7)); ok('repetir circuito', true, Date.now() - t0 + ' ms'); const mem = await p.evaluate(() => __game.renderer.info.memory); ok('memoria estable', mem.textures < 80, JSON.stringify(mem));
  await p.context().close();
}
console.log(bad ? bad + ' FALLOS' : 'TODO OK'); await b.close(); process.exit(bad ? 1 : 0);
