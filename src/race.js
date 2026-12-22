// Lógica de carrera: parrilla, cuenta atrás, vueltas, posiciones, objetos, efectos.
import * as THREE from 'three';
import { Truck, collideTrucks, aiControl, COLORS } from './truck.js';
import { Particles } from './fx.js';
import { pointAt } from './track.js';
import { playerControl, rumble } from './input.js';
import { Events } from './events.js';

const STEP = 1 / 120;
export const PRIZES = [50000, 36000, 26000, 19000, 13000, 9000, 6000, 4000];

export class Race {
  constructor(world, cfg, sound) {
    this.world = world; this.cfg = cfg; this.sound = sound; this.track = world.track;
    this.laps = cfg.laps; this.demo = !!cfg.demo;
    this.trucks = cfg.entrants.map((e, i) => new Truck(world, { ...e, index: i }));
    this.humans = this.trucks.filter((t) => t.human);
    // parrilla: IA delante, humanos detrás
    const order = [...this.trucks].sort((a, b) => (a.human ? 1 : 0) - (b.human ? 1 : 0));
    order.forEach((t, k) => { const row = Math.floor(k / 2), col = k % 2; t.place_(-(4.5 + row * 5.2) / this.track.length, col ? 2.2 : -2.2); t.progress = t.ti - this.track.N; });
    this.state = this.demo ? 'racing' : 'countdown'; this.count = 3.6; this.lastBeep = 4; this.time = 0; this.clock = 0; this.acc = 0; this.endTimer = 0;
    this.particles = new Particles(world.scene);
    this.dustColor = new THREE.Color(world.def.theme.dust); this.waterColor = new THREE.Color(world.def.theme.water).lerp(new THREE.Color(0xffffff), 0.5);
    this.flameColor = new THREE.Color(0x80d0ff);
    this.pickups = []; this.pickupTimer = 3; this.finishOrder = [];
    this.buildPickupAssets();
    if (sound && !this.demo) sound.startEngines(this.trucks.length);
    this.message = ''; this.messageT = 0; this.shake = 0; this.eventBanner = null; this.djShow = 0; this.obstacles = []; this.lastPlayers = 1;
    this.events = this.demo ? null : new Events(this);
    this.hurry = 0; this.tt = cfg.tt ? cfg.tt(world) : null;   // tt: contrarreloj con fantasma
    for (const t of this.trucks) t.updateVisual(0.016, 0);
  }
  buildPickupAssets() {
    // cada objeto: orbe luminoso + icono siempre de cara a la cámara + anillo y haz de luz en el suelo
    const icon = (draw, color) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
      const g = c.createRadialGradient(64, 64, 8, 64, 64, 62); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, color); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill();
      c.fillStyle = color; c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.arc(64, 64, 40, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.strokeStyle = '#101018'; c.lineWidth = 7; c.lineJoin = 'round'; draw(c);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const text = (txt, size) => (c) => { c.font = `900 ${size}px Arial Black, Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeText(txt, 64, 68); c.fillText(txt, 64, 68); };
    const poly = (pts) => (c) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.stroke(); c.fill(); };
    const defs = {
      nitro: { color: '#1e7bff', w: 0.26, draw: text('N', 62) },
      cash: { color: '#e0a000', w: 0.26, draw: text('$', 62) },
      turbo: { color: '#ff5a10', w: 0.18, msg: '¡TURBO!', draw: (c) => { poly([[34, 40], [62, 64], [34, 88]])(c); poly([[64, 40], [94, 64], [64, 88]])(c); } },
      grip: { color: '#18a848', w: 0.15, msg: '¡AGARRE!', draw: (c) => { c.lineWidth = 16; c.strokeStyle = '#fff'; c.beginPath(); c.arc(64, 64, 20, 0, 7); c.stroke(); c.lineWidth = 5; c.strokeStyle = '#101018'; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(64 + Math.cos(a) * 13, 64 + Math.sin(a) * 13); c.lineTo(64 + Math.cos(a) * 27, 64 + Math.sin(a) * 27); c.stroke(); } } },
      rayo: { color: '#c8b000', w: 0.15, msg: '¡RAYO!', draw: poly([[72, 26], [44, 70], [62, 70], [54, 102], [86, 56], [66, 56]]) },
    };
    this.pickGeo = { orb: new THREE.SphereGeometry(1, 20, 14), ring: new THREE.RingGeometry(1.25, 1.6, 36).rotateX(-Math.PI / 2), beam: new THREE.CylinderGeometry(0.5, 0.9, 5, 16, 1, true) };
    this.kinds = {};
    for (const k in defs) {
      const d = defs[k]; const col = new THREE.Color(d.color); const tex = icon(d.draw, d.color);
      this.kinds[k] = { w: d.w, msg: d.msg, col, tex,
        sprite: new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
        orb: new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }),
        ring: new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
        beam: new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }) };
    }
    this.sparkColor = new THREE.Color(0xfff040);
  }
  spawnPickup() {
    let kind = 'nitro', r = Math.random(); for (const k in this.kinds) { r -= this.kinds[k].w; if (r <= 0) { kind = k; break; } }
    if (kind === 'cash' && !this.cfg.cash) kind = 'nitro';
    const p = pointAt(this.track, Math.random(), (Math.random() * 2 - 1) * 3);
    for (const w of this.world.puddles) if (Math.hypot(p.x - w.x, p.z - w.z) < w.r + 1) return;
    if (this.track.gap && this.track.gap[p.i]) return;
    for (const o of this.pickups) if (Math.hypot(p.x - o.x, p.z - o.z) < 8) return;
    const K = this.kinds[kind]; const y = this.world.heightAt(p.x, p.z, this.track.isDeck && this.track.isDeck[p.i] ? 99 : 0);
    const g = new THREE.Group(); g.position.set(p.x, y, p.z);
    const orb = new THREE.Mesh(this.pickGeo.orb, K.orb); orb.position.y = 1.5; orb.scale.setScalar(1.15);
    const sp = new THREE.Sprite(K.sprite); sp.position.y = 1.5; sp.scale.setScalar(2.5); sp.renderOrder = 6;
    const ring = new THREE.Mesh(this.pickGeo.ring, K.ring); ring.position.y = 0.12;
    const beam = new THREE.Mesh(this.pickGeo.beam, K.beam); beam.position.y = 2.5;
    g.add(ring, beam, orb, sp);
    this.world.scene.add(g); this.pickups.push({ kind, mesh: g, orb, sp, ring, x: p.x, z: p.z, y, life: 16, age: 0 });
  }
  setMessage(m, t = 1.5) { this.message = m; this.messageT = t; }
  update(dt, players) {
    this.clock += dt; this.lastPlayers = players;
    if (this.state === 'countdown') {
      this.count -= dt; const n = Math.ceil(this.count - 0.6);
      if (n < this.lastBeep && n >= 0) { this.lastBeep = n; this.sound && this.sound.beep(n === 0); this.setMessage(n > 0 ? String(n) : '¡YA!', n > 0 ? 0.9 : 1.2); }
      if (this.count <= 0.6) { this.state = 'racing'; for (const t of this.trucks) t.lapStart = 0; }
    }
    const racing = this.state === 'racing' || this.state === 'ending';
    if (this.events) this.events.update(dt, this.state === 'racing');
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.6);
    // controles
    for (const t of this.trucks) {
      t.obst = this.obstacles;
      if (t.human && !this.cfg.autopilot) { t.ctl = playerControl(t.playerIndex, players, t); t.ctl.steer = -t.ctl.steer; } else aiControl(t, this.trucks, this.clock);
    }
    // goma elástica suave: la IA que se escapa afloja y la que se descuelga aprieta
    if (this.humans.length && !this.demo) {
      let best = -Infinity; for (const h of this.humans) if (!h.finished) best = Math.max(best, h.progress);
      for (const t of this.trucks) if (!t.human) { const lead = best === -Infinity ? 0 : (t.progress - best) / this.track.N; t.rub = lead > 0 ? 1 - Math.min(0.14, lead * 0.45) : 1 + Math.min(0.05, -lead * 0.2); }
    }
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= STEP) {
      this.acc -= STEP; if (racing) this.time += STEP;
      for (const t of this.trucks) t.step(STEP, this.time, racing);
      collideTrucks(this.trucks);
      if (racing) for (const t of this.trucks) this.checkLap(t);
      if (racing && this.tt) this.tt.sample(this.humans[0], this.time);
    }
    if (racing && this.tt) this.tt.update(this.humans[0], this.time);
    // varios jugadores: cuando llega el primero, los demás tienen 30 s para terminar
    if (this.hurry > 0 && this.state === 'racing') { this.hurry -= dt; if (this.hurry <= 0) { this.state = 'ending'; this.endTimer = 2; this.setMessage('¡TIEMPO!', 2); } }
    // objetos
    if (racing && !this.demo && !this.tt) {
      this.pickupTimer -= dt; if (this.pickupTimer <= 0 && this.pickups.length < 2 + this.trucks.length / 2) { this.spawnPickup(); this.pickupTimer = (2.2 + Math.random() * 2.5) * (4 / this.trucks.length + 0.5); }
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i]; p.life -= dt; p.age += dt;
      const bob = Math.sin(this.clock * 3.5 + i * 2) * 0.22, pulse = 1 + Math.sin(this.clock * 6 + i) * 0.12, grow = Math.min(1, p.age * 4) * Math.min(1, p.life * 2);
      p.sp.position.y = p.orb.position.y = 1.5 + bob; p.sp.scale.setScalar(3.3 * grow); p.orb.scale.setScalar(1.5 * pulse * grow); p.ring.scale.setScalar((1 + ((this.clock * 0.9 + i * 0.37) % 1) * 0.55) * grow); p.ring.rotation.y += dt * 2;
      let taken = null;
      for (const t of this.trucks) if (Math.hypot(t.x - p.x, t.z - p.z) < 2.1 && Math.abs(t.y - p.y) < 2.5) { taken = t; break; }
      if (taken) {
        if (p.kind === 'nitro') taken.nitro += 2;
        else if (p.kind === 'cash') taken.earned += 5000;
        else if (p.kind === 'turbo') { taken.boost = 3; taken.events.push('nitro'); }
        else if (p.kind === 'grip') taken.gripT = 9;
        else if (p.kind === 'rayo') { for (const o of this.trucks) if (o !== taken && !o.finished) { o.slowT = 3; if (o.human && this.humans.length === 1) this.setMessage('¡ZAS!', 1); } }
        if (taken.human && this.sound) { if (p.kind === 'cash') this.sound.cash(); else this.sound.pickup(); }
        if (taken.human && this.humans.length === 1 && this.kinds[p.kind].msg) this.setMessage(this.kinds[p.kind].msg, 1);
        for (let k = 0; k < 26; k++) { const a = Math.random() * 6.28, v = 4 + Math.random() * 7; this.particles.emit(p.x, p.y + 1.4, p.z, Math.cos(a) * v, 4 + Math.random() * 6, Math.sin(a) * v, this.kinds[p.kind].col, 0.55, 0.7, 1, -1); }
      }
      if (taken || p.life <= 0) { this.world.scene.remove(p.mesh); this.pickups.splice(i, 1); }
    }
    // efectos y eventos
    this.trucks.forEach((t, i) => {
      t.updateVisual(dt, this.clock);
      const fx = Math.sin(t.heading), fz = Math.cos(t.heading);
      if (t.onGround && t.speed > 4) {
        const rate = Math.min(1, t.speed / 22) * 0.5 + Math.min(1, t.slide / 5) * 0.6 + (t.inWater ? 1 : 0);
        if (Math.random() < rate * dt * 60 * 0.5) {
          const sx = (Math.random() - 0.5) * 2, bx = t.x - fx * 1.7 + Math.cos(t.heading) * sx, bz = t.z - fz * 1.7 - Math.sin(t.heading) * sx;
          if (t.inWater) this.particles.emit(bx, t.y + 0.4, bz, -fx * 3 + (Math.random() - 0.5) * 5, 5 + Math.random() * 4, -fz * 3 + (Math.random() - 0.5) * 5, this.waterColor, 0.45, 0.6, 0.9, -1);
          else this.particles.emit(bx, t.y + 0.3, bz, -t.vx * 0.1 + (Math.random() - 0.5) * 1.5, 0.8 + Math.random(), -t.vz * 0.1 + (Math.random() - 0.5) * 1.5, this.dustColor, 1.0 + Math.random() * 0.6, 0.9 + Math.random() * 0.6, 0.34, 2.4);
        }
      }
      if (t.slowT > 0 && Math.random() < 30 * dt) this.particles.emit(t.x + (Math.random() - 0.5) * 2, t.y + 1.5, t.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 4, 3, (Math.random() - 0.5) * 4, this.sparkColor, 0.35, 0.3, 1, -1);
      if (t.boost > 0 && Math.random() < 60 * dt) this.particles.emit(t.x - fx * 2.6, t.y + 0.8, t.z - fz * 2.6, -fx * 6 + (Math.random() - 0.5) * 2, Math.random() * 2, -fz * 6 + (Math.random() - 0.5) * 2, this.flameColor, 0.7, 0.3, 0.8, 1);
      for (const ev of t.events) {
        if (ev === 'splash') {
          // entrada en la charca: corona de agua + rociada hacia delante
          const sp = Math.min(1.6, t.speed / 16);
          for (let k = 0; k < 34; k++) { const a = Math.random() * 6.28, v = (3 + Math.random() * 6) * sp; this.particles.emit(t.x + Math.cos(a) * 1.2, t.y + 0.3, t.z + Math.sin(a) * 1.2, Math.cos(a) * v + t.vx * 0.35, (5 + Math.random() * 7) * sp, Math.sin(a) * v + t.vz * 0.35, this.waterColor, 0.5 + Math.random() * 0.3, 0.7 + Math.random() * 0.4, 0.95, -1); }
          for (let k = 0; k < 8; k++) this.particles.emit(t.x + (Math.random() - 0.5) * 2, t.y + 0.5, t.z + (Math.random() - 0.5) * 2, t.vx * 0.2, 1.5, t.vz * 0.2, this.waterColor, 1.6, 0.6, 0.35, 4);
          if (this.sound && !this.demo) this.sound.splash(t.human);
          if (t.human) rumble(t.playerIndex, players, 0.4, 120);
        }
        if (ev === 'land') { for (let k = 0; k < 8; k++) this.particles.emit(t.x + (Math.random() - 0.5) * 2.5, t.y + 0.3, t.z + (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 5, 1 + Math.random() * 2, (Math.random() - 0.5) * 5, this.dustColor, 1.3, 0.9, 0.4, 3); }
        if (t.human && this.sound) {
          if (ev === 'nitro') this.sound.nitro(); if (ev === 'land') { this.sound.land(); rumble(t.playerIndex, players, 0.7, 160); }
          if (ev === 'fell') { this.sound.bump(); rumble(t.playerIndex, players, 0.9, 300); this.setMessage('¡CAÍDA!', 1.8); }
          if (ev === 'wall' || ev === 'bump') { this.sound.bump(); rumble(t.playerIndex, players, 0.5, 100); }
        }
      }
      t.events.length = 0;
      if (this.sound && !this.demo) this.sound.updateEngine(i, Math.min(1.4, t.speed / 30), t.ctl.throttle || 0, t.human);
    });
    if (this.state !== 'countdown' || true) for (const t of this.trucks) {
      if (!t.onGround || t.inWater || t.speed < 3 || (this.track.isDeck && this.track.isDeck[t.ti] && t.y > 1)) { t.lastW = null; continue; }
      const fx = Math.sin(t.heading), fz = Math.cos(t.heading), rx = fz, rz = -fx; const bx = t.x - fx * 1.25, bz = t.z - fz * 1.25;
      const w = [bx + rx * 0.95, bz + rz * 0.95, bx - rx * 0.95, bz - rz * 0.95];
      if (t.lastW) { this.world.mark(t.lastW[0], t.lastW[1], w[0], w[1]); this.world.mark(t.lastW[2], t.lastW[3], w[2], w[3]); }
      t.lastW = w;
    }
    this.particles.update(dt); this.world.update(dt);
    if (this.messageT > 0) this.messageT -= dt;
    // posiciones
    const rank = [...this.trucks].sort((a, b) => (a.finished && b.finished) ? a.finishTime - b.finishTime : a.finished ? -1 : b.finished ? 1 : b.progress - a.progress);
    rank.forEach((t, k) => { t.place = k + 1; });
    this.rank = rank;
    if (this.state === 'ending') { this.endTimer -= dt; if (this.endTimer <= 0) { this.state = 'done'; this.sound && this.sound.stopEngines(); } }
  }
  checkLap(t) {
    const N = this.track.N;
    const lap = Math.floor(t.progress / N);
    if (lap > t.lap) {
      t.lap = lap;
      if (lap >= 1) { const lt = this.time - t.lapStart; t.lastLap = lt; if (!t.bestLap || lt < t.bestLap) t.bestLap = lt; if (this.tt && t.human) { this.tt.lap(t, lt); t.nitro = this.cfg.ttNitro; } }
      t.lapStart = this.time;
      if (lap >= this.laps && !t.finished && !this.demo) {
        t.finished = true; t.finishTime = this.time; this.finishOrder.push(t);
        if (t.human) { this.sound && this.sound.ok(); if (this.humans.length === 1) this.setMessage('¡META!', 2.5); }
        if (this.humans.every((h) => h.finished) && this.state === 'racing') { this.state = 'ending'; this.endTimer = 2.5; }
        else if (t.human && this.humans.length > 1 && !this.hurry) this.hurry = 30;
      } else if (t.human && lap >= 1 && lap === this.laps - 1 && this.humans.length === 1) this.setMessage('¡ÚLTIMA VUELTA!', 1.6);
    }
  }
  results() {
    const N = this.track.N;
    return this.rank.map((t, k) => {
      // tiempo estimado para quien no llegó a cruzar la meta
      let est = 0; if (!t.finished) { const done = Math.max(1, t.progress + N), total = this.laps * N + N; est = this.time * total / done; }
      return { truck: t, place: k + 1, prize: PRIZES[k] || 0, est };
    });
  }
  dispose() {
    if (this.events) this.events.dispose(); if (this.tt) this.tt.dispose();
    this.sound && this.sound.stopEngines();
    for (const t of this.trucks) t.dispose();
    for (const p of this.pickups) this.world.scene.remove(p.mesh);
    this.world.scene.remove(this.particles.points); this.particles.dispose();
    for (const k in this.kinds) { const K = this.kinds[k]; K.tex.dispose(); K.sprite.dispose(); K.orb.dispose(); K.ring.dispose(); K.beam.dispose(); } for (const k in this.pickGeo) this.pickGeo[k].dispose();
  }
}
export { COLORS };
