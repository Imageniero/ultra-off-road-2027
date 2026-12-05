// Partículas (polvo, salpicaduras, chispas de nitro) y sonido sintetizado.
import * as THREE from 'three';

export class Particles {
  constructor(scene, max = 900) {
    this.max = max; this.n = 0; this.cursor = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grow = new Float32Array(max); this.baseA = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('psize', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { scale: { value: 600 } },
      vertexShader: 'attribute vec4 pcolor; attribute float psize; varying vec4 vc; uniform float scale; void main(){ vc=pcolor; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=psize*scale/-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec4 vc; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d)*2.0; float a=smoothstep(1.0,0.25,r); if(a*vc.a<0.01) discard; gl_FragColor=vec4(vc.rgb, vc.a*a); }',
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points); this.geo = g;
  }
  emit(x, y, z, vx, vy, vz, color, size, life, alpha = 0.5, grow = 1.5) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = color.r; this.col[i * 4 + 1] = color.g; this.col[i * 4 + 2] = color.b; this.col[i * 4 + 3] = alpha;
    this.size[i] = size; this.life[i] = life; this.maxLife[i] = life; this.grow[i] = grow; this.baseA[i] = alpha;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.col[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3 + 1] -= (this.grow[i] < 0 ? 18 : 0.6) * dt;
      if (this.grow[i] > 0) this.size[i] += this.grow[i] * dt;
      this.col[i * 4 + 3] = this.baseA[i] * Math.max(0, this.life[i] / this.maxLife[i]);
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.pcolor.needsUpdate = true; this.geo.attributes.psize.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// ---------- Audio ----------
export class Sound {
  constructor() { this.ctx = null; this.vol = 0.7; this.engines = []; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate; const buf = this.ctx.createBuffer(1, len, len); const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; this.noise = buf;
      return true;
    } catch (e) { return false; }
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  tone(freq, dur, type = 'square', vol = 0.2, slide = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime; const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur);
  }
  burst(dur, freq, vol = 0.3, q = 1) {
    if (!this.ctx) return; const t = this.ctx.currentTime; const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur);
  }
  moo(hit) { this.tone(hit ? 150 : 110, 0.7, 'sawtooth', 0.14, hit ? -70 : -25); setTimeout(() => this.tone(hit ? 120 : 98, 0.45, 'square', 0.07, -20), 90); }
  boom() { this.burst(0.7, 140, 0.55, 0.7); this.tone(70, 0.5, 'sine', 0.35, -45); }
  chop(k) { if (!this.ctx) return; const t = this.ctx.currentTime; if (!this._chop) { if (!k) return; const o = this.ctx.createOscillator(), g = this.ctx.createGain(), l = this.ctx.createOscillator(), lg = this.ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = 62; l.frequency.value = 17; lg.gain.value = 0.5; g.gain.value = 0; l.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(this.master); o.start(); l.start(); this._chop = { g, o, l, lg }; } const c = this._chop; c.g.gain.setTargetAtTime(k * 0.12, t, 0.15); if (!k) { c.o.stop(t + 0.6); c.l.stop(t + 0.6); this._chop = null; } }
  ui() { this.tone(660, 0.05, 'square', 0.08); }
  ok() { this.tone(520, 0.07, 'square', 0.1); setTimeout(() => this.tone(780, 0.1, 'square', 0.1), 60); }
  deny() { this.tone(160, 0.15, 'sawtooth', 0.12); }
  beep(hi) { this.tone(hi ? 880 : 440, hi ? 0.5 : 0.18, 'square', 0.16); }
  nitro() { this.burst(1.2, 1800, 0.35, 0.6); this.tone(200, 1.0, 'sawtooth', 0.08, 500); }
  land() { this.burst(0.18, 140, 0.5, 0.8); }
  splash(loud) { this.burst(0.45, 2600, loud ? 0.4 : 0.15, 0.5); this.burst(0.3, 700, loud ? 0.3 : 0.1, 0.7); }
  bump() { this.burst(0.12, 400, 0.4, 1.5); }
  pickup() { this.tone(880, 0.08, 'triangle', 0.18); setTimeout(() => this.tone(1320, 0.14, 'triangle', 0.18), 70); }
  cash() { this.tone(1200, 0.06, 'square', 0.1); setTimeout(() => this.tone(1600, 0.12, 'square', 0.1), 60); }
  alert() { for (let i = 0; i < 3; i++) setTimeout(() => this.tone(i % 2 ? 620 : 880, 0.22, 'sawtooth', 0.1), i * 230); }
  rain(on) {
    if (!this.ctx) return;
    if (this.rainSrc) { try { this.rainSrc.stop(); } catch (e) { /* ya parado */ } this.rainSrc.disconnect(); this.rainSrc = null; }
    if (!on) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800;
    const g = this.ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.master); s.start(); this.rainSrc = s; this.rainGain = g;
  }
  rainLevel(e) { if (this.rainGain) this.rainGain.gain.setTargetAtTime(0.12 * e, this.ctx.currentTime, 0.1); }
  thunder() { this.burst(1.6, 160, 0.55, 0.5); this.burst(0.9, 90, 0.5, 0.4); }
  wind(g) { this.burst(0.7, 420, 0.12 * g, 0.4); }
  roar() { this.tone(110, 1.3, 'sawtooth', 0.22, -60); this.tone(75, 1.3, 'square', 0.12, -30); this.burst(1.2, 500, 0.25, 0.4); }
  stomp() { this.burst(0.35, 90, 0.7, 0.8); this.tone(55, 0.3, 'sine', 0.35, -20); }
  ouch() { this.tone(900, 0.12, 'square', 0.12, -500); setTimeout(() => this.tone(420, 0.2, 'triangle', 0.14, -200), 90); this.burst(0.15, 600, 0.25, 1.2); }
  beam() { this.tone(300, 1.6, 'sine', 0.12, 700); this.tone(310, 1.6, 'sine', 0.1, 650); }
  startEngines(n) {
    this.stopEngines(); if (!this.ctx) return;
    for (let i = 0; i < n; i++) {
      const o = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(this.master); o.start(); o2.start(); this.engines.push({ o, o2, f, g });
    }
  }
  updateEngine(i, speedFrac, throttle, human) {
    const e = this.engines[i]; if (!e) return; const t = this.ctx.currentTime;
    const f = 48 + speedFrac * 95 + i * 5; e.o.frequency.setTargetAtTime(f, t, 0.05); e.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    e.f.frequency.setTargetAtTime(300 + speedFrac * 900 + throttle * 300, t, 0.05);
    e.g.gain.setTargetAtTime((human ? 0.07 : 0.03) * (0.6 + throttle * 0.4), t, 0.05);
  }
  stopEngines() { for (const e of this.engines) { try { e.o.stop(); e.o2.stop(); } catch (x) { /* ya parado */ } e.g.disconnect(); } this.engines = []; }
}
