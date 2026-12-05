// Música dinámica a partir de stems ("El Mundo es Simulado"): secciones de 16 compases en bucle, todas con los stems
// sincronizados; la mezcla (qué stems suenan y cuánto) cambia por circuito, cuenta atrás, última vuelta, eventos…
const BASE = { drums: 1, bass: 1, synth: 1, vocals: 1, bvox: 1, strings: 1, fx: 1, extra: 1 };
export const MENU_MIX = { drums: 0.9, bass: 0.9, synth: 1, vocals: 0.8, bvox: 0.8, strings: 1, fx: 0.8, extra: 1 };
export const FIN_MIX = { drums: 1, bass: 1, synth: 1, vocals: 1, bvox: 1, strings: 0.6, fx: 0.7, extra: 1 };
// sección + mezcla por circuito (distintos trozos de la canción y distintos instrumentos protagonistas)
export const TRACK_MUSIC = {
  dunas:    ['r1', { drums: 1, bass: 1, synth: 0.8, vocals: 0, bvox: 0, strings: 0, fx: 0.4, extra: 1 }],
  pinar:    ['r2', { drums: 1, bass: 0.9, synth: 0.8, vocals: 0.9, bvox: 0.6, strings: 0.3, fx: 0, extra: 0.8 }],
  ventisca: ['r3', { drums: 0.9, bass: 0.9, synth: 0.7, vocals: 0.7, bvox: 0.8, strings: 0.8, fx: 0.3, extra: 0.6 }],
  canon:    ['r1', { drums: 1, bass: 1, synth: 1, vocals: 0.8, bvox: 0.4, strings: 0, fx: 0, extra: 1 }],
  bahia:    ['r3', { drums: 0.8, bass: 0.9, synth: 1, vocals: 1, bvox: 0.6, strings: 0, fx: 0, extra: 1 }],
  caldera:  ['r4', { drums: 1, bass: 1, synth: 0.8, vocals: 0.9, bvox: 0.9, strings: 0.7, fx: 0.5, extra: 1 }],
  sabana:   ['r2', { drums: 1, bass: 1, synth: 0.6, vocals: 1, bvox: 0.3, strings: 0, fx: 0, extra: 1 }],
  cienaga:  ['r4', { drums: 0.8, bass: 1, synth: 1, vocals: 0.5, bvox: 0.8, strings: 0.6, fx: 0, extra: 0.8 }],
  rusa:     ['r2', { drums: 1, bass: 1, synth: 1, vocals: 1, bvox: 1, strings: 0.4, fx: 0, extra: 1 }],
  ocho:     ['r3', { drums: 1, bass: 1, synth: 0.9, vocals: 0.9, bvox: 0.9, strings: 0.5, fx: 0.4, extra: 1 }],
  torre:    ['r4', { drums: 1, bass: 1, synth: 1, vocals: 1, bvox: 1, strings: 1, fx: 0.6, extra: 1 }],
};
const CURVE_IN = new Float32Array(64).map((_, i) => Math.sin(i / 63 * Math.PI / 2));   // fundido equal-power: sin al entrar, cos al salir
const CURVE_OUT = CURVE_IN.slice().reverse();
export function trackMusic(id) { return TRACK_MUSIC[id] || ['r2', BASE]; }

export class Music {
  constructor(sound) { this.s = sound; this.cache = {}; this.cur = null; this.want = null; this.busy = false; this.vol = 0.6; this.bus = null; this.keepIds = []; }
  get data() { return window.UOR_MUSIC; }
  setVolume(v) { this.vol = v; if (this.bus) this.bus.gain.value = v * 0.8; }
  play(id, mix, fade = 1.5, keep = []) { this.want = { id, mix, fade }; this.keepIds = [id, ...keep]; }
  setMix(mix, t = 1.2) { if (!this.want) return; this.want.mix = mix; if (this.cur && this.cur.id === this.want.id) this.apply(this.cur, mix, t); }
  stop() { this.want = null; if (this.cur) { this.fadeOut(this.cur, 1); this.cur = null; } }
  bus_() {
    const c = this.s.ctx;
    if (!this.bus || this.busCtx !== c) {
      this.bus = c.createGain(); this.bus.gain.value = this.vol * 0.8; const comp = c.createDynamicsCompressor();
      comp.threshold.value = -12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
      this.bus.connect(comp); comp.connect(this.s.master); this.busCtx = c;
    }
    return this.bus;
  }
  decode(id) {
    if (this.cache[id]) return this.cache[id];
    const sec = this.data.sections[id], c = this.s.ctx;
    const toBuf = (u) => { const b = atob(u.slice(u.indexOf(',') + 1)); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
    const names = Object.keys(sec.stems);
    this.cache[id] = Promise.all(names.map((n) => new Promise((ok, no) => c.decodeAudioData(toBuf(sec.stems[n]), ok, no)))).then((bufs) => { const o = {}; names.forEach((n, i) => { o[n] = bufs[i]; }); return { stems: o, len: sec.len }; }).catch(() => { delete this.cache[id]; return null; });
    return this.cache[id];
  }
  apply(sec, mix, t) { const c = this.s.ctx; for (const n in sec.g) sec.g[n].gain.setTargetAtTime(Math.max(0, mix[n] ?? 0), c.currentTime, Math.max(0.02, t / 3)); }
  fadeOut(sec, t) {
    const c = this.s.ctx; sec.out.gain.cancelScheduledValues(c.currentTime); sec.out.gain.setValueAtTime(sec.out.gain.value, c.currentTime); sec.out.gain.setValueCurveAtTime(CURVE_OUT, c.currentTime + 0.001, t);
    setTimeout(() => { for (const n in sec.src) { try { sec.src[n].stop(); } catch (e) {} } try { sec.out.disconnect(); } catch (e) {} }, t * 1000 + 300);
  }
  beatIn() { const c = this.s.ctx; if (!c || !this.cur || !this.data) return null; const b = 60 / this.data.bpm, e = c.currentTime - this.cur.t0; return b - (((e % b) + b) % b); }
  // llamar cada fotograma
  tick() {
    const c = this.s.ctx; if (!c || !this.data || !this.want || c.state !== 'running') return;
    const w = this.want; if (this.cur && this.cur.id === w.id && this.cur.ctx === c) return;
    if (this.busy || !this.data.sections[w.id]) return;
    this.busy = true;
    this.decode(w.id).then((d) => {
      this.busy = false; if (!d || this.want !== w) return;
      const now = c.currentTime + 0.08; let off = 0;
      if (this.cur && this.cur.ctx === c) { const bar = this.data.bar, e = (now - this.cur.t0) % this.cur.len, nb = Math.max(1, Math.round(d.len / bar)); off = (Math.floor(e / bar) % nb * bar + e % bar) % d.len; }   // conserva la fase del compás entre secciones
      const out = c.createGain(); out.gain.value = 0; out.connect(this.bus_());
      const sec = { id: w.id, ctx: c, out, g: {}, src: {}, t0: now - off, len: d.len };
      for (const n in d.stems) {
        const s = c.createBufferSource(); s.buffer = d.stems[n]; s.loop = true; s.loopStart = 0; s.loopEnd = d.stems[n].duration;
        const g = c.createGain(); g.gain.value = Math.max(0, w.mix[n] ?? 0); s.connect(g); g.connect(out); s.start(now, off); sec.g[n] = g; sec.src[n] = s;
      }
      out.gain.setValueAtTime(0, now); if (this.cur) out.gain.setValueCurveAtTime(CURVE_IN, now, w.fade); else out.gain.linearRampToValueAtTime(1, now + w.fade);
      if (this.cur) this.fadeOut(this.cur, w.fade);
      this.cur = sec;
      // libera secciones que ya no hacen falta
      for (const k in this.cache) if (!this.keepIds.includes(k)) delete this.cache[k];
      for (const k of this.keepIds) if (k !== w.id && this.data.sections[k]) this.decode(k);
    });
  }
}
