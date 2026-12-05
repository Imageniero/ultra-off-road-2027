// Eventos especiales: imprevistos que aparecen en mitad de la carrera (lluvia, tornado, kaiju, espontáneo, ovni).
// Afectan igual a todos los coches. Cada evento crea sus mallas, actúa sobre los coches y se limpia al terminar.
import * as THREE from 'three';
import { pointAt, smoothstep, HALF_W } from './track.js';
import { rumble } from './input.js';
import kaijuUrl from './assets/kaiju.jpg';
import pielUrl from './assets/piel.jpg';
import ovniUrl from './assets/ovni.jpg';
import ovniGlowUrl from './assets/ovni_glow.jpg';
import tornadoUrl from './assets/tornado.jpg';

// texturas de ComfyUI, compartidas entre eventos (se cargan una vez)
const texCache = {};
function tex(url, rx = 1, ry = 1, srgb = true) {
  const k = url.slice(-40) + rx + ry;
  if (!texCache[k]) { const t = new THREE.TextureLoader().load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; texCache[k] = t; }
  return texCache[k];
}

const rnd = (a, b) => a + Math.random() * (b - a);
const LEVELS = [null, { first: [28, 42], gap: [45, 70] }, { first: [14, 24], gap: [24, 42] }, { first: [7, 12], gap: [11, 20] }];
export const EVENT_LEVELS = ['Desactivados', 'Pocos', 'Normales', 'Locura'];
export const EVENT_LIST = [
  { id: 'rain', name: 'Lluvia', w: 1.2 }, { id: 'tornado', name: 'Tornado', w: 1 }, { id: 'kaiju', name: 'Kaiju', w: 0.9 },
  { id: 'streaker', name: 'Espontáneo', w: 1.3 }, { id: 'ufo', name: 'Ovni', w: 0.9 },
  { id: 'meteors', name: 'Meteoritos', w: 1 }, { id: 'cows', name: 'Vacas', w: 1 }, { id: 'heli', name: 'Helicóptero', w: 0.8 },
  { id: 'sand', name: 'Tormenta de arena', w: 0.8 }, { id: 'dj', name: 'Imageniero DJ', w: 0.9 },
];

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });

export class Events {
  constructor(race) {
    this.race = race; this.world = race.world; this.scene = race.world.scene; this.level = race.cfg.events || 0;
    this.active = null; this.last = ''; this.force = race.cfg.forceEvent || null; this.history = [];
    const L = LEVELS[this.level];
    this.timer = this.force ? 4 : L ? rnd(...L.first) : 1e9;
    this.nextId = 1;
  }
  get obstacles() { return this.active && this.active.obstacles ? this.active.obstacles() : []; }
  pick() {
    let list = EVENT_LIST.filter((e) => e.id !== this.last);
    let r = Math.random() * list.reduce((s, e) => s + e.w, 0);
    for (const e of list) { r -= e.w; if (r <= 0) return e.id; }
    return list[0].id;
  }
  start(id) {
    const C = { rain: Rain, tornado: Tornado, kaiju: Kaiju, streaker: Streaker, ufo: Ufo, meteors: Meteors, cows: Cows, heli: Heli, sand: Sand, dj: Dj }[id];
    this.active = new C(this); this.active.id = id; this.last = id; this.history.push(id);
    const r = this.race; r.eventBanner = { text: this.active.title, sub: this.active.sub, t: this.active.dur, dur: this.active.dur };
    if (this.active.alert) r.sound && !r.demo && r.sound.alert();
  }
  stop() { if (this.active) { this.active.end(); this.active = null; this.race.eventBanner = null; this.race.obstacles = []; } }
  update(dt, racing) {
    if (this.level === 0 && !this.force) return;
    if (!racing) { return; }
    if (this.active) {
      const a = this.active; a.age += dt;
      a.update(dt);
      if (this.race.eventBanner) this.race.eventBanner.t = Math.max(0, a.dur - a.age);
      if (a.done || a.age > a.dur + 6) {
        this.stop();
        const L = LEVELS[this.level] || LEVELS[2]; this.timer = this.force ? 9 : rnd(...L.gap);
      }
    } else {
      this.timer -= dt;
      if (this.timer <= 0) this.start(this.force || this.pick());
    }
    this.race.obstacles = this.obstacles;
  }
  dispose() { this.stop(); }
}

// ---------------------------------------------------------------- base
class Base {
  constructor(ev) { this.ev = ev; this.race = ev.race; this.world = ev.world; this.scene = ev.scene; this.age = 0; this.done = false; this.toDispose = []; this.group = new THREE.Group(); this.scene.add(this.group); }
  D(o) { this.toDispose.push(o); return o; }
  end() { this.scene.remove(this.group); for (const o of this.toDispose) o.dispose && o.dispose(); this.toDispose = []; }
  say(msg, t = 1.6) { if (this.race.humans.length === 1 || msg) this.race.setMessage(msg, t); }
  hurt(t, slow, extra = 0) { t.slowT = Math.max(t.slowT, slow); if (t.human) rumble(t.playerIndex, this.race.lastPlayers, 0.8, 200 + extra); }
}

// ---------------------------------------------------------------- lluvia
class Rain extends Base {
  constructor(ev) {
    super(ev); this.title = '🌧 LLUVIA'; this.sub = 'Menos agarre en toda la pista'; this.dur = 24; this.alert = false;
    const N = 3600; this.N = N; this.pos = new Float32Array(N * 6); this.seed = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.seed[i * 3] = rnd(-74, 74); this.seed[i * 3 + 1] = rnd(0, 36); this.seed[i * 3 + 2] = rnd(-46, 46); }
    const g = this.D(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = this.D(new THREE.LineBasicMaterial({ color: 0xdbe8fa, transparent: true, opacity: 0, depthWrite: false }));
    this.lines = new THREE.LineSegments(g, this.mat); this.lines.frustumCulled = false; this.group.add(this.lines);
    this.g = g; this.flashT = 0; this.nextFlash = rnd(3, 7);
    if (this.race.sound) this.race.sound.rain(true);
    this.say('¡LLUVIA!', 1.6);
  }
  env() { return Math.min(smoothstep(0, 2.5, this.age), 1 - smoothstep(this.dur - 3, this.dur, this.age)); }
  update(dt) {
    const e = this.env(); this.mat.opacity = 0.8 * e;
    const p = this.pos, s = this.seed;
    for (let i = 0; i < this.N; i++) {
      let y = s[i * 3 + 1] - 62 * dt; let x = s[i * 3] - 6 * dt;
      if (y < 0) { y += 36; x = rnd(-74, 74); s[i * 3 + 2] = rnd(-46, 46); }
      s[i * 3] = x; s[i * 3 + 1] = y;
      const z = s[i * 3 + 2];
      p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z; p[i * 6 + 3] = x + 0.35; p[i * 6 + 4] = y + 2.6; p[i * 6 + 5] = z;
    }
    this.g.attributes.position.needsUpdate = true;
    // rayos
    this.nextFlash -= dt; if (this.nextFlash <= 0 && e > 0.8 && this.age < this.dur - 5) { this.flashT = 0.35; this.nextFlash = rnd(4, 9); if (this.race.sound) setTimeout(() => this.race.sound && this.race.sound.thunder(), 350); }
    let f = 0; if (this.flashT > 0) { this.flashT -= dt; f = (Math.sin(this.flashT * 60) > -0.2 ? 1 : 0.2) * Math.min(1, this.flashT * 4); }
    this.world.setWeather(e, f);
    if (this.race.sound) this.race.sound.rainLevel(e);
    if (this.age >= this.dur) this.done = true;
  }
  end() { this.world.setWeather(0, 0); if (this.race.sound) this.race.sound.rain(false); super.end(); }
}

// ---------------------------------------------------------------- tornado
class Tornado extends Base {
  constructor(ev) {
    super(ev); this.title = '🌪 TORNADO'; this.sub = '¡Huye de la nube!'; this.dur = 20; this.alert = true;
    const tex_ = tex(tornadoUrl, 3, 1);
    this.layers = [];
    const dust = new THREE.Color(this.world.def.theme.dust).lerp(new THREE.Color(0x6a6258), 0.5);
    for (let i = 0; i < 12; i++) {
      const r0 = 0.8 + i * i * 0.045 + i * 0.32, r1 = 0.8 + (i + 1) * (i + 1) * 0.045 + (i + 1) * 0.32;
      const g = this.D(new THREE.CylinderGeometry(r1, r0, 1.5, 22, 1, true)); const m = this.D(new THREE.MeshBasicMaterial({ map: tex_, color: 0xf0e4d2, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }));
      const l = new THREE.Mesh(g, m); l.position.y = 0.75 + i * 1.45; l.renderOrder = 4; this.group.add(l); this.layers.push(l);
    }
    // escombros orbitando
    this.debris = []; const dg = this.D(new THREE.BoxGeometry(0.7, 0.4, 0.5)); const dm = this.D(mat(0x8a6a3a));
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(dg, dm); this.group.add(m); this.debris.push({ m, a: rnd(0, 6.28), h: rnd(2, 13), s: rnd(1.5, 3.2) }); }
    const ang = rnd(0, 6.28); this.p = { a1: rnd(0, 6.28), a2: rnd(0, 6.28), w1: rnd(0.17, 0.21), w2: rnd(0.23, 0.29) };
    this.x = 0; this.z = 0; this.grow = 0; this.caught = new Map(); this.windT = 0;
    this.place(0); this.say('¡TORNADO!', 1.8);
  }
  place(t) { this.x = 46 * Math.sin(this.p.w1 * t + this.p.a1); this.z = 19 * Math.sin(this.p.w2 * t + this.p.a2); }
  obstacles() { return this.grow > 0.5 ? [{ id: 1, x: this.x, z: this.z, r: 6 }] : []; }
  update(dt) {
    const prevX = this.x, prevZ = this.z; this.place(this.age); this.grow = Math.min(smoothstep(0, 3, this.age), 1 - smoothstep(this.dur - 3, this.dur, this.age));
    const g = this.grow; this.group.position.set(this.x, this.world.heightAt(this.x, this.z), this.z); this.group.scale.set(0.2 + 0.8 * g, 0.4 + 0.6 * g, 0.2 + 0.8 * g);
    this.layers.forEach((l, i) => { l.rotation.y += dt * (5.5 - i * 0.22); l.position.x = Math.sin(this.age * 2.1 + i * 0.5) * i * 0.11; l.position.z = Math.cos(this.age * 1.7 + i * 0.5) * i * 0.11; });
    for (const d of this.debris) { d.a += dt * d.s; const r = (1 + d.h * 0.42) * 1.15; d.m.position.set(Math.cos(d.a) * r, d.h, Math.sin(d.a) * r); d.m.rotation.set(d.a * 2, d.a * 3, 0); }
    const R = 11 * g, ps = this.race.particles;
    if (Math.random() < 0.9) { const a = rnd(0, 6.28), r = rnd(1, 5) * g; ps.emit(this.x + Math.cos(a) * r, 0.4, this.z + Math.sin(a) * r, -Math.sin(a) * 8, rnd(3, 8), Math.cos(a) * 8, this.race.dustColor, rnd(1.2, 2.2), rnd(0.8, 1.4), 0.45, 1.5); }
    this.windT -= dt; if (this.windT <= 0 && this.race.sound) { this.windT = 0.5; this.race.sound.wind(g); }
    for (const t of this.race.trucks) {
      const dx = this.x - t.x, dz = this.z - t.z, d = Math.hypot(dx, dz) || 0.01;
      const imm = this.caught.get(t);
      if (imm && imm.free > 0) { imm.free -= dt; continue; }
      if (d < R && g > 0.15) {
        const k = 1 - d / R, nx = dx / d, nz = dz / d, tx = -nz, tz = nx;
        t.vx += (nx * 34 * k + tx * 20 * k) * dt * g; t.vz += (nz * 34 * k + tz * 20 * k) * dt * g;
        if (d < 3.4 * g) {
          let c = imm; if (!c) { c = { t: 0, free: 0 }; this.caught.set(t, c); if (t.human) { rumble(t.playerIndex, this.race.lastPlayers, 1, 500); } }
          c.t += dt; t.vy = Math.max(t.vy, 7 + c.t * 3); t.onGround = false; t.heading += (5 + c.t * 3) * dt; t.slowT = Math.max(t.slowT, 0.6);
          t.vx += tx * 40 * dt; t.vz += tz * 40 * dt;
          if (c.t > 1.4) { t.vx -= nx * 22; t.vz -= nz * 22; c.free = 3.5; c.t = 0; }
        }
      }
    }
    if (this.age >= this.dur) this.done = true;
  }
}

// ---------------------------------------------------------------- kaiju (cíclope dentudo, diseño propio)
class Kaiju extends Base {
  constructor(ev) {
    super(ev); this.title = '🦖 ¡KAIJU!'; this.sub = 'Cuidado con las pisadas'; this.dur = 22; this.alert = true;
    const skin = this.D(mat(0xffffff, { map: tex(kaijuUrl, 1.4, 1.4), roughness: 0.55 })), belly = this.D(mat(0xe8dcae, { map: tex(kaijuUrl, 0.8, 0.8) })), spike = this.D(mat(0xff4f9e)), dark = this.D(mat(0xb8c8c4, { map: tex(pielUrl, 1.2, 1.2) })), white = this.D(mat(0xffffff));
    const eyeM = this.D(new THREE.MeshStandardMaterial({ color: 0xfff6a0, emissive: 0xffd040, emissiveIntensity: 1.6 })), pupil = this.D(mat(0x101010));
    const box = (w, h, d, m, x, y, z, parent) => { const o = new THREE.Mesh(this.D(new THREE.BoxGeometry(w, h, d)), m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
    const cone = (r, h, m, x, y, z, rx, parent, seg = 6) => { const o = new THREE.Mesh(this.D(new THREE.ConeGeometry(r, h, seg)), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; parent.add(o); return o; };
    const body = new THREE.Group(); this.body = body; this.group.add(body);
    box(7.2, 8.4, 5.2, skin, 0, 14, 0, body); box(5.4, 6.8, 0.5, belly, 0, 13.6, 2.7, body); box(6.2, 3.2, 4.8, dark, 0, 9.6, 0, body);
    for (let i = 0; i < 7; i++) { const s = 2.1 - i * 0.2; cone(s * 0.55, s * 1.7, spike, 0, 18 - i * 1.5, -2.9 - i * 0.55, -2.0, body); }
    // piernas
    this.legs = [-1, 1].map((sd) => { const l = new THREE.Group(); l.position.set(sd * 2.3, 9, 0); body.add(l); box(2.9, 5.2, 3.1, skin, 0, -2.6, 0, l); box(2.5, 4.4, 2.7, dark, 0, -6.6, 0.2, l); box(3.3, 1.5, 5.4, skin, 0, -8.5, 1.1, l); for (let k = -1; k <= 1; k++) cone(0.42, 1.1, white, k * 1.0, -8.5, 3.9, Math.PI / 2, l, 5); return l; });
    this.arms = [-1, 1].map((sd) => { const a = new THREE.Group(); a.position.set(sd * 4.5, 17, 0.4); body.add(a); box(1.8, 5.6, 1.9, skin, 0, -2.8, 0.3, a); box(2.2, 1.6, 2.2, dark, 0, -6, 0.4, a); for (let k = -1; k <= 1; k++) cone(0.3, 1.4, white, k * 0.6, -7.2, 0.5, Math.PI, a, 5); return a; });
    // cabeza con un único ojo
    const head = new THREE.Group(); head.position.set(0, 20.2, 1.6); body.add(head); this.head = head;
    box(5.8, 4.4, 5.6, skin, 0, 1.1, 0, head);
    const eye = new THREE.Mesh(this.D(new THREE.SphereGeometry(1.5, 14, 10)), eyeM); eye.position.set(0, 1.7, 2.7); head.add(eye);
    const pu = new THREE.Mesh(this.D(new THREE.SphereGeometry(0.62, 10, 8)), pupil); pu.position.set(0, 1.7, 4.05); head.add(pu); this.eye = eye;
    this.jaw = new THREE.Group(); this.jaw.position.set(0, -0.9, 0.2); head.add(this.jaw); box(5.4, 1.4, 5.2, dark, 0, -0.5, 0.2, this.jaw);
    for (let k = -2; k <= 2; k++) cone(0.33, 1.0, white, k * 1.05, 0.5, 2.6, 0, this.jaw, 4);
    for (const sd of [-1, 1]) cone(0.6, 2.6, spike, sd * 2.1, 4.4, 0, 0.0, head);
    // cola articulada
    this.tail = []; let parent = body, py = 9.8, pz = -2.4;
    for (let i = 0; i < 5; i++) { const t = new THREE.Group(); t.position.set(0, i ? 0 : py, i ? -2.8 : pz); parent.add(t); const s = 1 - i * 0.16; box(3 * s, 2.8 * s, 3.2, i % 2 ? dark : skin, 0, 0, -1.4, t); if (i < 4) cone(0.6 * s, 1.5, spike, 0, 1.9 * s, -1.4, 0, t, 5); this.tail.push(t); parent = t; }
    // trayecto: de lado a lado del estadio a una z aleatoria, con una parada a rugir
    const dir = Math.random() < 0.5 ? 1 : -1; this.dirX = dir; this.zOff = rnd(-16, 16);
    this.sx = -dir * 96; this.ex = dir * 96; this.px = this.sx; this.speed = 10.5; this.pause = 0; this.paused = false; this.phase = 0; this.stompSide = 0;
    this.group.position.set(this.px, 0, this.zOff); this.group.rotation.y = Math.atan2(dir, 0);
    this.group.scale.setScalar(1);
    if (this.race.sound) this.race.sound.roar(); this.say('¡KAIJU!', 1.8);
  }
  update(dt) {
    const mid = Math.abs(this.px) < 3 && !this.pausedDone;
    if (mid && !this.paused) { this.paused = true; this.pause = 1.9; this.pausedDone = true; if (this.race.sound) this.race.sound.roar(); this.race.shake = Math.max(this.race.shake || 0, 0.7); }
    if (this.paused) { this.pause -= dt; if (this.pause <= 0) this.paused = false; }
    const walking = !this.paused;
    if (walking) { this.px += this.dirX * this.speed * dt; this.phase += dt * 5.6; }
    this.group.position.set(this.px, 0, this.zOff + Math.sin(this.age * 0.5) * 2);
    const sw = walking ? Math.sin(this.phase) : 0;
    this.legs[0].rotation.x = -sw * 0.62; this.legs[1].rotation.x = sw * 0.62;
    this.arms[0].rotation.x = sw * 0.5; this.arms[1].rotation.x = -sw * 0.5;
    this.body.position.y = walking ? Math.abs(Math.cos(this.phase)) * 0.55 : 0; this.body.rotation.z = walking ? Math.cos(this.phase) * 0.04 : 0;
    this.tail.forEach((t, i) => { t.rotation.y = Math.sin(this.age * 3 - i * 0.7) * 0.22; });
    if (this.paused) { this.head.rotation.x = -0.45; this.jaw.rotation.x = 0.7 + Math.sin(this.age * 22) * 0.08; this.race.shake = Math.max(this.race.shake || 0, 0.35); this.arms[0].rotation.x = this.arms[1].rotation.x = -1.2 + Math.sin(this.age * 9) * 0.1; }
    else { this.head.rotation.x = Math.sin(this.phase * 2) * 0.05; this.jaw.rotation.x = 0.12; }
    this.eye.material.emissiveIntensity = 1.4 + Math.sin(this.age * 6) * 0.5;
    // pisadas: cada pierna pisa al llegar a su máximo adelantado
    if (walking) {
      const k = Math.floor((this.phase + Math.PI / 2) / Math.PI);
      if (k !== this.lastK) { this.lastK = k; this.stomp((k & 1) ? -1 : 1); }
    }
    if (this.dirX * (this.px - this.ex) > 0) this.done = true;
  }
  stomp(side) {
    const dx = Math.sin(this.group.rotation.y), dz = Math.cos(this.group.rotation.y);
    const fx = this.px + dx * 5.2 + dz * side * 2.3, fz = this.group.position.z + dz * 5.2 - dx * side * 2.3;
    if (Math.abs(fx) > 80 || Math.abs(fz) > 50) return;
    const r = this.race, ps = r.particles;
    if (Math.abs(fx) < 72) {
      for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28; ps.emit(fx + Math.cos(a) * 1.5, 0.3, fz + Math.sin(a) * 1.5, Math.cos(a) * 7, 1.5 + Math.random() * 2, Math.sin(a) * 7, r.dustColor, 1.8, 1.1, 0.5, 2.8); }
      r.shake = Math.max(r.shake || 0, 0.55); if (r.sound) r.sound.stomp();
    }
    for (const t of r.trucks) {
      const ex = t.x - fx, ez = t.z - fz, d = Math.hypot(ex, ez) || 0.01;
      if (d < 6.5 && t.y < 2.5 && (!t.stompCool || t.stompCool < r.clock)) {
        const squash = d < 2.8; t.stompCool = r.clock + 0.9;
        t.vx += ex / d * (squash ? 13 : 9); t.vz += ez / d * (squash ? 13 : 9); t.vy = squash ? 11 : 7; t.onGround = false; t.slowT = Math.max(t.slowT, squash ? 2.2 : 1.1); t.events.push('bump');
        if (t.human) { rumble(t.playerIndex, r.lastPlayers, 1, 260); if (r.humans.length === 1) r.setMessage(squash ? '¡PISOTÓN!' : '¡TEMBLOR!', 1.2); }
      }
    }
  }
}

// ---------------------------------------------------------------- espontáneo cruzando la pista
class Streaker extends Base {
  constructor(ev) {
    super(ev); this.title = '🏃 ¡ESPONTÁNEO!'; this.sub = 'Alguien cruza la pista'; this.dur = 11; this.alert = false;
    const tr = this.race.track; let i = 0;
    const lead = this.race.humans.length ? this.race.humans.reduce((a, b) => (a.progress > b.progress ? a : b)) : this.race.trucks[0];
    for (let tries = 0; tries < 60; tries++) { i = Math.floor((lead.ti + tr.N * rnd(0.07, 0.17)) % tr.N); if (tries > 40) i = Math.floor(rnd(0.06, 0.92) * tr.N); if (tr.isDeck && tr.isDeck[i]) continue; if (this.race.world.puddles.every((w) => Math.hypot(tr.sx[i] - w.x, tr.sz[i] - w.z) > w.r + 3)) break; }
    const side = Math.random() < 0.5 ? 1 : -1; this.i = i; this.side = side;
    this.nx = -tr.tz[i]; this.nz = tr.tx[i];
    this.l = -side * 15; this.speed = 6.0; this.pose = Math.random() < 0.5 ? 1.7 : 0; this.posed = false; this.state = 'run'; this.t = 0; this.fly = null;
    const sk = this.D(mat(0xf2b88e)), hair = this.D(mat(0x3a2412)), shoe = this.D(mat(0xe8e8e8));
    const g = new THREE.Group(); this.man = g; this.group.add(g); g.scale.setScalar(2.2);
    const bx = (w, h, d, m, x, y, z, p) => { const o = new THREE.Mesh(this.D(new THREE.BoxGeometry(w, h, d)), m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
    bx(0.55, 0.8, 0.32, sk, 0, 1.25, 0, g); const head = new THREE.Mesh(this.D(new THREE.SphereGeometry(0.28, 10, 8)), sk); head.position.set(0, 1.9, 0); head.castShadow = true; g.add(head);
    bx(0.5, 0.2, 0.46, hair, 0, 2.12, -0.02, g); bx(0.1, 0.1, 0.1, hair, 0.17, 1.95, 0.26, g);
    this.arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * 0.38, 1.6, 0); g.add(a); bx(0.17, 0.7, 0.17, sk, 0, -0.32, 0, a); return a; });
    this.legs = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * 0.14, 0.85, 0); g.add(a); bx(0.22, 0.8, 0.22, sk, 0, -0.4, 0, a); bx(0.26, 0.12, 0.4, shoe, 0, -0.86, 0.06, a); return a; });
    // la barra de censura (siempre de cara a la cámara)
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 32; const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 64, 32);
    c.fillStyle = '#444'; for (let y = 0; y < 32; y += 8) for (let x = (y / 8 % 2) * 8; x < 64; x += 16) c.fillRect(x, y, 8, 8);
    const ct = this.D(new THREE.CanvasTexture(cv)); ct.magFilter = THREE.NearestFilter;
    this.bar = new THREE.Sprite(this.D(new THREE.SpriteMaterial({ map: ct, depthTest: false }))); this.bar.scale.set(0.95, 0.5, 1); this.bar.position.set(0, 0.95, 0.25); this.bar.renderOrder = 8; g.add(this.bar);
    // marca de aviso
    const wc = document.createElement('canvas'); wc.width = wc.height = 64; const w = wc.getContext('2d'); w.fillStyle = '#ffd000'; w.strokeStyle = '#000'; w.lineWidth = 5; w.beginPath(); w.moveTo(32, 5); w.lineTo(60, 56); w.lineTo(4, 56); w.closePath(); w.fill(); w.stroke(); w.fillStyle = '#000'; w.font = '900 36px Arial'; w.textAlign = 'center'; w.fillText('!', 32, 52);
    const wt = this.D(new THREE.CanvasTexture(wc)); this.warn = new THREE.Sprite(this.D(new THREE.SpriteMaterial({ map: wt, depthTest: false, transparent: true }))); this.warn.scale.set(4.4, 4.4, 1); this.warn.renderOrder = 9; this.group.add(this.warn);
    this.id = this.ev.nextId++; this.updatePos(); this.say('¡ESPONTÁNEO!', 1.4);
  }
  base() { const tr = this.race.track; return { x: tr.sx[this.i] + this.nx * this.l, z: tr.sz[this.i] + this.nz * this.l }; }
  updatePos() { const p = this.base(); this.x = p.x; this.z = p.z; this.y = this.world.heightAt(p.x, p.z); this.group.position.set(this.x, this.y, this.z); }
  obstacles() { return this.state === 'run' ? [{ id: this.id, x: this.x, z: this.z, r: 1.2 }] : []; }
  update(dt) {
    this.t += dt;
    if (this.state === 'run') {
      const posing = this.pose > 0 && !this.posed && Math.abs(this.l) < 0.8;
      if (posing) { this.pose -= dt; if (this.pose <= 0) this.posed = true; }
      else this.l += this.side * this.speed * dt;
      // orientación hacia donde corre
      const mv = posing ? 0 : 1; const dirx = this.nx * this.side, dirz = this.nz * this.side; this.man.rotation.y = Math.atan2(dirx, dirz);
      const sw = Math.sin(this.t * 14) * 0.8 * mv;
      this.legs[0].rotation.x = sw; this.legs[1].rotation.x = -sw;
      if (posing) { this.arms[0].rotation.z = this.arms[1].rotation.z = Math.PI * 0.85; this.arms[0].rotation.x = this.arms[1].rotation.x = 0; this.man.position.y = Math.abs(Math.sin(this.t * 9)) * 0.25; this.man.rotation.y = Math.sin(this.t * 4) * 0.4; }
      else { this.arms[0].rotation.z = this.arms[1].rotation.z = 0; this.arms[0].rotation.x = -sw; this.arms[1].rotation.x = sw; this.man.position.y = Math.abs(sw) * 0.1; }
      this.updatePos(); this.warn.position.set(0, 5.6 + Math.sin(this.t * 10) * 0.35, 0); this.warn.visible = Math.sin(this.t * 12) > -0.4;
      // atropello
      for (const tk of this.race.trucks) {
        if (Math.abs(tk.y - this.y) > 1.8) continue; const d = Math.hypot(tk.x - this.x, tk.z - this.z);
        if (d < 1.9 && tk.speed > 2) {
          this.state = 'fly'; this.warn.visible = false; this.fly = { vx: tk.vx * 1.15 + (Math.random() - 0.5) * 4, vy: 10 + Math.random() * 4, vz: tk.vz * 1.15 + (Math.random() - 0.5) * 4, t: 0, sx: rnd(-9, 9), sz: rnd(-9, 9) };
          tk.vx *= 0.52; tk.vz *= 0.52; tk.slowT = Math.max(tk.slowT, 1.1); tk.events.push('bump');
          if (tk.human) { rumble(tk.playerIndex, this.race.lastPlayers, 0.9, 220); if (this.race.humans.length === 1) this.race.setMessage('¡ATROPELLADO!', 1.3); }
          if (this.race.sound) this.race.sound.ouch();
          for (let k = 0; k < 12; k++) this.race.particles.emit(this.x, this.y + 1.2, this.z, rnd(-5, 5), rnd(2, 7), rnd(-5, 5), this.race.sparkColor, 0.5, 0.5, 0.9, -1);
          break;
        }
      }
      if (Math.abs(this.l) > 16.5) this.done = true;
    } else {
      const f = this.fly; f.t += dt; f.vy -= 24 * dt; this.group.position.x += f.vx * dt; this.group.position.z += f.vz * dt; this.group.position.y += f.vy * dt;
      this.man.rotation.x += f.sx * dt; this.man.rotation.z += f.sz * dt;
      const gy = this.world.heightAt(this.group.position.x, this.group.position.z);
      if (this.group.position.y < gy && f.vy < 0) { for (let k = 0; k < 10; k++) this.race.particles.emit(this.group.position.x, gy + 0.3, this.group.position.z, rnd(-3, 3), rnd(1, 3), rnd(-3, 3), this.race.dustColor, 1, 0.8, 0.5, 2); this.done = true; }
    }
  }
}

// ---------------------------------------------------------------- ovni que abduce al líder
class Ufo extends Base {
  constructor(ev) {
    super(ev); this.title = '🛸 ¡OVNI!'; this.sub = 'Se lleva al primero'; this.dur = 9; this.alert = true;
    const hull = this.D(new THREE.MeshStandardMaterial({ map: tex(ovniUrl, 3, 1), metalness: 0.75, roughness: 0.4, emissive: 0xffffff, emissiveMap: tex(ovniGlowUrl, 3, 1), emissiveIntensity: 1.3 })), glass = this.D(new THREE.MeshStandardMaterial({ color: 0x66ffee, emissive: 0x22ddcc, emissiveIntensity: 0.9, transparent: true, opacity: 0.8 }));
    const lamp = this.D(new THREE.MeshBasicMaterial({ color: 0xffee66 }));
    const body = new THREE.Mesh(this.D(new THREE.SphereGeometry(1, 20, 12)), hull); body.scale.set(5.2, 1.1, 5.2); body.castShadow = true; this.group.add(body);
    const dome = new THREE.Mesh(this.D(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), glass); dome.scale.set(2.4, 1.9, 2.4); dome.position.y = 0.55; this.group.add(dome);
    this.lamps = []; for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(this.D(new THREE.SphereGeometry(0.3, 6, 6)), lamp); const a = i / 10 * 6.28; m.position.set(Math.cos(a) * 4.7, -0.1, Math.sin(a) * 4.7); this.group.add(m); this.lamps.push(m); }
    this.beam = new THREE.Mesh(this.D(new THREE.CylinderGeometry(1.4, 3.2, 1, 24, 1, true)), this.D(new THREE.MeshBasicMaterial({ color: 0xb8ff80, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))); this.beam.renderOrder = 5; this.group.add(this.beam);
    this.group.scale.setScalar(1.8); this.target = null; this.phase = 'in'; this.pt = 0; this.pos = new THREE.Vector3(); this.say('¡OVNI!', 1.6);
    this.pickTarget(); const t = this.target;
    this.pos.set(t.x + (Math.random() < 0.5 ? -1 : 1) * 70, 30, t.z - 10); this.group.position.copy(this.pos);
  }
  pickTarget() { const alive = this.race.rank ? this.race.rank.filter((t) => !t.finished) : this.race.trucks; this.target = alive[0] || this.race.trucks[0]; }
  update(dt) {
    const t = this.target; this.pt += dt; this.lamps.forEach((l, i) => { l.visible = Math.sin(this.age * 12 + i) > -0.2; }); this.group.rotation.y += dt * 1.4;
    const hover = new THREE.Vector3(t.x + t.vx * 0.5, 9, t.z + t.vz * 0.5);
    if (this.phase === 'in') {
      this.pos.lerp(hover, Math.min(1, dt * 2.2)); this.beam.material.opacity = 0;
      if (this.pt > 2.6) { this.phase = 'beam'; this.pt = 0; if (this.race.sound) this.race.sound.beam(); if (this.race.humans.includes(t) && this.race.humans.length === 1) this.race.setMessage('¡ABDUCIDO!', 1.8); else this.race.setMessage('¡' + t.name.toUpperCase() + ' ABDUCIDO!', 1.8); }
    } else if (this.phase === 'beam') {
      this.pos.x += (t.x - this.pos.x) * Math.min(1, dt * 3); this.pos.z += (t.z - this.pos.z) * Math.min(1, dt * 3);
      this.beam.material.opacity = 0.55 + Math.sin(this.age * 18) * 0.1; if (Math.random() < 0.8) { const a = rnd(0, 6.28), r = rnd(0.5, 4); this.race.particles.emit(t.x + Math.cos(a) * r, t.y + 0.3, t.z + Math.sin(a) * r, 0, rnd(4, 9), 0, this.beamCol || (this.beamCol = new THREE.Color(0xb8ff80)), 0.7, 0.9, 0.9, -0.5); }
      const lift = Math.min(1, this.pt / 1.1);
      if (!t.finished && this.pt < 1.9) { t.vy = Math.max(t.vy, 5.5 * lift); t.onGround = false; t.vx *= 1 - 1.4 * dt; t.vz *= 1 - 1.4 * dt; t.heading += 3.2 * dt; t.slowT = Math.max(t.slowT, 1.0); if (t.human) rumble(t.playerIndex, this.race.lastPlayers, 0.3, 120); }
      if (this.pt > 2.1) { this.phase = 'out'; this.pt = 0; }
    } else {
      this.beam.material.opacity *= 0.9; this.pos.x += 40 * dt; this.pos.y += 14 * dt; if (this.pt > 2) this.done = true;
    }
    this.group.position.copy(this.pos);
    const h = Math.max(1, this.pos.y - this.world.heightAt(this.pos.x, this.pos.z)); this.beam.scale.set(1, h / 1.8, 1); this.beam.position.y = -h / 3.6;
  }
}


// ---------------------------------------------------------------- utilidades de los eventos nuevos
function glowTex(inner, outer) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, inner); g.addColorStop(0.35, outer); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); }
function randomTrackPoint(race, ahead = 0.1) {
  const tr = race.track; const lead = race.humans.length ? race.humans.reduce((a, b) => (a.progress > b.progress ? a : b)) : race.trucks[0];
  for (let k = 0; k < 40; k++) {
    const u = ((lead.ti / tr.N + ahead * (0.4 + Math.random() * 1.2)) % 1 + 1) % 1; const p = pointAt(tr, u, rnd(-3, 3));
    if (tr.isDeck && tr.isDeck[p.i]) continue; if (tr.gap && tr.gap[p.i]) continue; return p;
  }
  return pointAt(tr, Math.random(), 0);
}

// ---------------------------------------------------------------- lluvia de meteoritos
class Meteors extends Base {
  constructor(ev) {
    super(ev); this.title = '☄ ¡METEORITOS!'; this.sub = 'Huye de los círculos rojos'; this.dur = 16; this.alert = true; this.list = []; this.next = 1.2; this.nid = 0;
    this.ringGeo = this.D(new THREE.RingGeometry(2.4, 3.4, 28)); this.fireMat = this.D(new THREE.MeshBasicMaterial({ color: 0xff7a18 }));
    this.fireGeo = this.D(new THREE.SphereGeometry(1.1, 10, 8)); this.glow = this.D(glowTex('rgba(255,220,120,1)', 'rgba(255,90,10,.55)')); this.craterGeo = this.D(new THREE.CircleGeometry(2.6, 18)); this.craterMat = this.D(new THREE.MeshBasicMaterial({ color: 0x1a120c, transparent: true, opacity: 0.8, depthWrite: false }));
    this.say('¡METEORITOS!', 1.6);
  }
  spawn() {
    const tr = this.race.track, hum = this.race.humans.length ? this.race.humans : this.race.trucks;
    let x, z;
    if (Math.random() < 0.6) { const t = hum[Math.floor(Math.random() * hum.length)]; x = t.x + t.vx * 1.5 + rnd(-4, 4); z = t.z + t.vz * 1.5 + rnd(-4, 4); } else { const p = randomTrackPoint(this.race, 0.12); x = p.x; z = p.z; }
    x = Math.max(-66, Math.min(66, x)); z = Math.max(-38, Math.min(38, z)); const y = this.world.heightAt(x, z);
    const ring = new THREE.Mesh(this.ringGeo, this.D(new THREE.MeshBasicMaterial({ color: 0xff2a10, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }))); ring.rotation.x = -Math.PI / 2; ring.position.set(x, y + 0.25, z); this.group.add(ring);
    const ball = new THREE.Mesh(this.fireGeo, this.fireMat); const sp = new THREE.Sprite(this.D(new THREE.SpriteMaterial({ map: this.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))); sp.scale.set(7, 7, 1); ball.add(sp); this.group.add(ball);
    this.list.push({ id: this.ev.nextId++, x, z, y, ring, ball, t: 0, fall: 1.7, hit: false });
  }
  obstacles() { return this.list.filter((m) => !m.hit).map((m) => ({ id: m.id, x: m.x, z: m.z, r: 3.6 })); }
  update(dt) {
    if (this.age < this.dur - 3) { this.next -= dt; if (this.next <= 0) { this.spawn(); this.next = this.ev.level === 3 ? rnd(0.45, 0.9) : rnd(0.8, 1.4); } }
    for (const m of this.list) {
      if (m.hit) continue; m.t += dt; const k = Math.min(1, m.t / m.fall);
      m.ring.material.opacity = 0.4 + 0.4 * Math.abs(Math.sin(m.t * 12)); m.ring.scale.setScalar(1.1 - 0.25 * k);
      m.ball.position.set(m.x + (1 - k) * 22, m.y + (1 - k * k) * 52 + 1, m.z - (1 - k) * 14);
      if (Math.random() < 0.7) this.race.particles.emit(m.ball.position.x, m.ball.position.y, m.ball.position.z, rnd(-1, 1), rnd(0, 2), rnd(-1, 1), this.race.sparkColor, 1.4, 0.5, 0.5, 1);
      if (k >= 1) {
        m.hit = true; this.group.remove(m.ball); m.ring.material.opacity = 0; this.group.remove(m.ring);
        if (Math.abs(this.world.heightAt(m.x, m.z) - m.y) < 0.5 && !this.world.craters.some((c) => Math.hypot(c.x - m.x, c.z - m.z) < 5)) this.world.crater(m.x, m.z, 2.7, 0.75);
        if (this.race.sound) this.race.sound.boom();
        for (let q = 0; q < 26; q++) { const a = rnd(0, 6.28), v = rnd(3, 11); this.race.particles.emit(m.x, m.y + 0.6, m.z, Math.cos(a) * v, rnd(2, 9), Math.sin(a) * v, q % 3 ? this.race.dustColor : this.race.sparkColor, rnd(1.2, 2.6), rnd(0.5, 1.2), 0.7, 1.6); }
        this.race.shake = Math.max(this.race.shake, 0.5);
        for (const t of this.race.trucks) {
          const dx = t.x - m.x, dz = t.z - m.z, d = Math.hypot(dx, dz); if (d > 5.2 || Math.abs(t.y - m.y) > 2.5) continue;
          const f = 1 - d / 5.2; t.vx += dx / (d + 0.1) * 12 * f; t.vz += dz / (d + 0.1) * 12 * f; t.vy = Math.max(t.vy, 7 * f + 2); t.onGround = false; t.events.push('bump'); this.hurt(t, 1.2 * f + 0.3);
        }
      }
    }
    if (this.age >= this.dur) this.done = true;
  }
}

// ---------------------------------------------------------------- vacas cruzando la pista
class Cows extends Base {
  constructor(ev) {
    super(ev); this.title = '🐄 ¡VACAS!'; this.sub = 'Un rebaño cruza la pista'; this.dur = 15; this.alert = false;
    const p = randomTrackPoint(this.race, 0.14); this.i = p.i; const tr = this.race.track; this.nx = -tr.tz[p.i]; this.nz = tr.tx[p.i]; this.tx = tr.tx[p.i]; this.tz = tr.tz[p.i];
    const side = Math.random() < 0.5 ? 1 : -1; this.side = side;
    const white = this.D(mat(0xf4f1ea)), black = this.D(mat(0x1b1b1b)), pink = this.D(mat(0xe6a0a0)), horn = this.D(mat(0xd8cba0));
    this.cows = [];
    const n = 4 + (Math.random() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const g = new THREE.Group(); const bx = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(this.D(new THREE.BoxGeometry(w, h, d)), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
      bx(1.0, 0.9, 1.9, white, 0, 1.15, 0); bx(0.52, 0.01 + 0.5, 0.8, black, 0.02, 1.6, -0.2); bx(0.8, 0.45, 0.7, black, 0, 1.18, 0.5);
      const head = new THREE.Group(); head.position.set(0, 1.45, 1.1); g.add(head); const hm = new THREE.Mesh(this.D(new THREE.BoxGeometry(0.55, 0.5, 0.6)), white); head.add(hm); const nose = new THREE.Mesh(this.D(new THREE.BoxGeometry(0.4, 0.28, 0.2)), pink); nose.position.set(0, -0.12, 0.38); head.add(nose);
      for (const s of [-1, 1]) { const hn = new THREE.Mesh(this.D(new THREE.BoxGeometry(0.1, 0.22, 0.1)), horn); hn.position.set(s * 0.28, 0.3, 0); head.add(hn); }
      const legs = [[-0.35, 0.7], [0.35, 0.7], [-0.35, -0.7], [0.35, -0.7]].map(([x, z]) => { const l = new THREE.Group(); l.position.set(x, 0.75, z); g.add(l); const o = new THREE.Mesh(this.D(new THREE.BoxGeometry(0.2, 0.75, 0.2)), black); o.position.y = -0.37; l.add(o); return l; });
      g.scale.setScalar(1.7); this.group.add(g);
      this.cows.push({ g, legs, id: this.ev.nextId++, l: -side * (15 + k * 0.5), along: (k - n / 2) * 4.2 + rnd(-1, 1), v: rnd(2.2, 3.1), t: rnd(0, 6), state: 'walk', stop: 0, fly: null });
    }
    this.say('¡VACAS!', 1.5);
  }
  pos(c) { const tr = this.race.track; const j = Math.max(0, Math.min(tr.N - 1, this.i + Math.round(c.along / tr.step))); return { x: tr.sx[j] + this.nx * c.l, z: tr.sz[j] + this.nz * c.l, j }; }
  obstacles() { return this.cows.filter((c) => c.state === 'walk').map((c) => ({ id: c.id, x: c.x || 0, z: c.z || 0, r: 1.8 })); }
  update(dt) {
    let alive = 0;
    for (const c of this.cows) {
      if (c.state === 'walk') {
        c.t += dt; if (c.stop > 0) c.stop -= dt; else { c.l += this.side * c.v * dt; if (Math.abs(c.l) < 0.5 && !c.chewed && Math.random() < 0.02) { c.chewed = true; c.stop = 1.6; if (this.race.sound) this.race.sound.moo(); } }
        const p = this.pos(c); c.x = p.x; c.z = p.z; c.y = this.world.heightAt(p.x, p.z); c.g.position.set(c.x, c.y, c.z); c.g.rotation.y = Math.atan2(this.nx * this.side, this.nz * this.side);
        const sw = c.stop > 0 ? 0 : Math.sin(c.t * 7) * 0.5; c.legs[0].rotation.x = c.legs[3].rotation.x = sw; c.legs[1].rotation.x = c.legs[2].rotation.x = -sw;
        for (const tk of this.race.trucks) {
          if (Math.abs(tk.y - c.y) > 1.8) continue; if (Math.hypot(tk.x - c.x, tk.z - c.z) < 2.3 && tk.speed > 2) {
            c.state = 'fly'; c.fly = { vx: tk.vx * 0.9, vy: 9, vz: tk.vz * 0.9, sx: rnd(-5, 5), sz: rnd(-5, 5), t: 0 };
            tk.vx *= 0.38; tk.vz *= 0.38; this.hurt(tk, 1.4); tk.events.push('bump'); if (this.race.sound) this.race.sound.moo(true);
            if (tk.human && this.race.humans.length === 1) this.race.setMessage('¡MUUUU!', 1.3);
            for (let q = 0; q < 10; q++) this.race.particles.emit(c.x, c.y + 1.4, c.z, rnd(-4, 4), rnd(2, 6), rnd(-4, 4), this.race.dustColor, 1.6, 0.8, 0.6, 1.4);
            break;
          }
        }
        if (Math.abs(c.l) > 17) c.state = 'gone'; else alive++;
      } else if (c.state === 'fly') {
        const f = c.fly; f.t += dt; f.vy -= 24 * dt; c.g.position.x += f.vx * dt; c.g.position.z += f.vz * dt; c.g.position.y += f.vy * dt; c.g.rotation.x += f.sx * dt; c.g.rotation.z += f.sz * dt;
        if (f.t > 1.8) { c.state = 'gone'; c.g.visible = false; } else alive++;
      }
    }
    if (!alive || this.age >= this.dur) this.done = true;
  }
}

// ---------------------------------------------------------------- helicóptero de la tele
class Heli extends Base {
  constructor(ev) {
    super(ev); this.title = '🚁 ¡HELICÓPTERO!'; this.sub = 'La tele te persigue: ¡qué ventarrón!'; this.dur = 15; this.alert = true;
    const body = this.D(mat(0xdd2222, { metalness: 0.4 })), white = this.D(mat(0xf2f2f2)), dark = this.D(mat(0x20242c)), glass = this.D(new THREE.MeshStandardMaterial({ color: 0x7fc4ff, metalness: 0.8, roughness: 0.1, transparent: true, opacity: 0.8 }));
    const bx = (w, h, d, m, x, y, z, p = this.group) => { const o = new THREE.Mesh(this.D(new THREE.BoxGeometry(w, h, d)), m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
    this.heli = new THREE.Group(); this.group.add(this.heli); const h = this.heli;
    bx(2.2, 1.8, 3.6, body, 0, 0, 0, h); bx(1.9, 1.0, 1.4, glass, 0, 0.35, 1.6, h); bx(0.5, 0.5, 4.2, body, 0, 0.3, -3.6, h); bx(0.15, 1.2, 0.5, white, 0, 0.9, -5.6, h);
    bx(2.5, 0.1, 0.5, dark, 0, -1.2, 0.8, h); bx(2.5, 0.1, 0.5, dark, 0, -1.2, -0.8, h); bx(0.15, 0.6, 0.15, dark, 1.1, -0.9, 0.8, h); bx(0.15, 0.6, 0.15, dark, -1.1, -0.9, -0.8, h);
    this.rotor = new THREE.Group(); this.rotor.position.y = 1.2; h.add(this.rotor); bx(9, 0.08, 0.35, dark, 0, 0, 0, this.rotor); bx(0.35, 0.08, 9, dark, 0, 0, 0, this.rotor);
    this.tail = new THREE.Group(); this.tail.position.set(0.3, 0.9, -5.6); h.add(this.tail); bx(0.06, 1.8, 0.2, dark, 0, 0, 0, this.tail);
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = '#ffe000'; c.fillRect(0, 0, 128, 64); c.fillStyle = '#000'; c.font = 'bold 44px Arial'; c.textAlign = 'center'; c.fillText('TV', 64, 48);
    const tt = this.D(new THREE.CanvasTexture(cv)); for (const s of [-1, 1]) { const m = new THREE.Mesh(this.D(new THREE.PlaneGeometry(1.6, 0.8)), this.D(new THREE.MeshBasicMaterial({ map: tt, side: THREE.DoubleSide }))); m.position.set(s * 1.11, 0.0, -0.1); m.rotation.y = Math.PI / 2; h.add(m); }
    h.scale.setScalar(1.5);
    this.beam = new THREE.Mesh(this.D(new THREE.CylinderGeometry(0.4, 5, 1, 20, 1, true)), this.D(new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))); this.group.add(this.beam);
    this.pos = new THREE.Vector3(); this.started = false; this.say('¡HELICÓPTERO!', 1.5);
  }
  update(dt) {
    const lead = (this.race.rank && this.race.rank.find((t) => !t.finished)) || this.race.trucks[0];
    const env = Math.min(smoothstep(0, 2, this.age), 1 - smoothstep(this.dur - 2.5, this.dur, this.age));
    const want = new THREE.Vector3(lead.x - lead.vx * 0.3, 10 + (1 - env) * 25, lead.z - lead.vz * 0.3 + 4);
    if (!this.started) { this.pos.set(lead.x - 60, 34, lead.z); this.started = true; } this.pos.lerp(want, Math.min(1, dt * 1.6)); this.heli.position.copy(this.pos);
    this.heli.rotation.y = Math.atan2(lead.vx, lead.vz) * 0.5; this.heli.rotation.z = Math.max(-0.3, Math.min(0.3, (want.x - this.pos.x) * 0.02)); this.heli.rotation.x = 0.12;
    this.rotor.rotation.y += dt * 36; this.tail.rotation.x += dt * 40;
    // foco
    const ty = lead.y; const dx = lead.x - this.pos.x, dy = ty - this.pos.y, dz = lead.z - this.pos.z, len = Math.hypot(dx, dy, dz);
    this.beam.position.set(this.pos.x + dx / 2, this.pos.y + dy / 2, this.pos.z + dz / 2); this.beam.scale.set(1, len, 1); this.beam.lookAt(lead.x, ty, lead.z); this.beam.rotateX(Math.PI / 2); this.beam.material.opacity = 0.28 * env;
    if (this.race.sound) this.race.sound.chop(env);
    // ventarrón: empuja a los coches de debajo hacia fuera
    for (const t of this.race.trucks) {
      const ex = t.x - this.pos.x, ez = t.z - this.pos.z, d = Math.hypot(ex, ez); if (d > 11) continue;
      const f = (1 - d / 11) * 16 * env; t.vx += ex / (d + 0.2) * f * dt; t.vz += ez / (d + 0.2) * f * dt;
      if (d < 7 && t.onGround) t.slowT = Math.max(t.slowT, 0.25);
    }
    if (Math.random() < 0.9) { const a = rnd(0, 6.28), r = rnd(1, 9); this.race.particles.emit(this.pos.x + Math.cos(a) * r, this.world.heightAt(this.pos.x, this.pos.z) + 0.5, this.pos.z + Math.sin(a) * r, Math.cos(a) * 7, rnd(0.5, 2), Math.sin(a) * 7, this.race.dustColor, 1.7, 0.9, 0.55, 1.4); }
    this.race.shake = Math.max(this.race.shake, 0.08 * env);
    if (this.age >= this.dur) this.done = true;
  }
  end() { if (this.race.sound) this.race.sound.chop(0); super.end(); }
}

// ---------------------------------------------------------------- tormenta de arena
class Sand extends Base {
  constructor(ev) {
    super(ev); this.title = '🌪 TORMENTA DE ARENA'; this.sub = 'Poca visibilidad y viento lateral'; this.dur = 20; this.alert = true; this.dir = Math.random() < 0.5 ? 1 : -1;
    if (this.race.sound) this.race.sound.rain(false); this.say('¡TORMENTA DE ARENA!', 1.6);
  }
  env() { return Math.min(smoothstep(0, 3, this.age), 1 - smoothstep(this.dur - 3.5, this.dur, this.age)); }
  update(dt) {
    const e = this.env(); this.world.setWeather(0.4 * e, 0); this.world.setHaze(e, 0xc9a46a);
    for (let q = 0; q < 4; q++) this.race.particles.emit(rnd(-70, 70), rnd(0.5, 5), rnd(-42, 42), this.dir * rnd(22, 34), rnd(-0.5, 1.5), rnd(-3, 3), this.race.dustColor, rnd(1.6, 3.2), rnd(0.7, 1.2), 0.3 * e, 1.1);
    for (const t of this.race.trucks) { t.vx += this.dir * 3.4 * e * dt; }
    this.wt = (this.wt || 0) - dt; if (this.wt <= 0 && this.race.sound) { this.wt = 0.55; this.race.sound.wind(e * 1.6); }
    if (this.age >= this.dur) this.done = true;
  }
  end() { this.world.setWeather(0, 0); super.end(); }
}

// ---------------------------------------------------------------- concierto de Imageniero DJ
class Dj extends Base {
  constructor(ev) {
    super(ev); this.title = '🎧 ¡IMAGENIERO DJ!'; this.sub = 'Los coches botan al ritmo… ¡cuesta controlarlos!'; this.dur = 22; this.alert = true; this.prev = 9; this.clock = 0;
    this.top = { material: { color: new THREE.Color() } };
    this.lights = [0xff2a8a, 0x2aa8ff, 0xffd000, 0x40ff60].map((col, i) => { const L = new THREE.PointLight(col, 0, 70, 1.6); L.position.set(-24 + i * 16, 10, -34); this.group.add(L); return L; });
    this.rays = [0xff2a8a, 0x2aa8ff, 0xffd000, 0x40ff60].map((col, i) => { const m = new THREE.Mesh(this.D(new THREE.CylinderGeometry(0.2, 4, 60, 12, 1, true)), this.D(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))); m.position.set(-22 + i * 14.6, 26, -46); this.group.add(m); return m; });
    this.say('¡IMAGENIERO DJ!', 1.8);
  }
  update(dt) {
    const env = Math.min(smoothstep(0, 2, this.age), 1 - smoothstep(this.dur - 2, this.dur, this.age));
    this.clock += dt; const music = this.race.beatIn ? this.race.beatIn() : null; const B = 60 / 136.34;
    const x = music != null ? music : B - (this.clock % B); const beat = x > this.prev + 0.05; this.prev = x;
    if (beat && this.age > 1.2 && this.age < this.dur - 1) {
      for (const t of this.race.trucks) { if (!t.onGround || t.finished) continue; t.vy = Math.max(t.vy, 3.2); t.onGround = false; t.heading += rnd(-0.07, 0.07); if (t.human && this.race.lastPlayers) rumble(t.playerIndex, this.race.lastPlayers, 0.35, 90); }
      this.pulse = 1; this.hue = (this.hue || 0) + 1;
    }
    this.pulse = Math.max(0, (this.pulse || 0) - dt * 4);
    this.race.djShow = env;
    this.lights.forEach((L, i) => { L.intensity = env * (60 + this.pulse * 260) * ((i + (this.hue || 0)) % 2 ? 1 : 0.25); });
    this.rays.forEach((m, i) => { m.rotation.z = Math.sin(this.age * 1.3 + i * 1.7) * 0.7; m.rotation.x = Math.cos(this.age * 0.9 + i) * 0.35; m.material.opacity = 0.2 * env * (0.6 + this.pulse * 0.8); });
    this.group.visible = env > 0.01;
    if (this.age >= this.dur) this.done = true;
  }
  end() { this.race.djShow = 0; super.end(); }
}
