// Contrarreloj: graba tu vuelta y la reproduce como coche fantasma.
import * as THREE from 'three';
import { buildTruckMesh } from './truck.js';

const HZ = 20, KEY = 'ultra-offroad-2027-ghosts';
let store = null;
const load = () => { if (!store) { try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { store = {}; } } return store; };
const write = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* sin espacio: se mantiene en memoria */ } };
// cada muestra son 5 enteros: x, y, z (cm), rumbo (mrad) y avance (centésimas de muestra de pista)
export const getGhost = (id) => load()[id] || null;
export function saveGhost(id, g) { load()[id] = g; write(); }
export function clearGhosts(id) { load(); if (id) delete store[id]; else store = {}; write(); }

export class GhostRun {
  constructor(world, id, onLap) { this.world = world; this.id = id; this.onLap = onLap; this.rec = []; this.next = 0; this.best = getGhost(id); this.mesh = null; this.delta = null; this.last = 0; this.build(); }
  build() {
    this.drop(); if (!this.best) return;
    const m = buildTruckMesh(0x9fe8ff, 0, 1, this.best.model); const mat = this.mat = new THREE.MeshStandardMaterial({ color: 0x20a8ff, emissive: 0x0060c0, emissiveIntensity: 0.6, transparent: true, opacity: 0.5, depthWrite: false });
    m.paint.dispose(); for (const x of m.mats) { x.map.dispose(); x.dispose(); }
    const kill = []; m.root.traverse((o) => { if (!o.isMesh) return; if (m.mats.includes(o.material) || m.flames.includes(o)) kill.push(o); o.material = mat; o.castShadow = false; o.renderOrder = 3; }); kill.forEach((o) => o.parent.remove(o));
    this.mesh = m; this.world.scene.add(m.root);
  }
  drop() { if (this.mesh) { this.world.scene.remove(this.mesh.root); this.mat.dispose(); this.mesh = null; } }
  // en cada paso de física: guarda la posición a 20 Hz
  sample(t, time) {
    const lt = time - t.lapStart;
    while (lt >= this.next / HZ) { this.rec.push(Math.round(t.x * 100), Math.round(t.y * 100), Math.round(t.z * 100), Math.round(Math.atan2(Math.sin(t.heading), Math.cos(t.heading)) * 1000), Math.round((t.progress - Math.max(0, t.lap) * t.track.N) * 100)); this.next++; }
  }
  // al cruzar la meta; devuelve true si es la mejor vuelta
  lap(t, time) {
    const prev = this.best ? this.best.t : 0; this.last = time; const better = !prev || time < prev;
    if (better) { this.best = { t: time, model: t.model, name: t.name, date: new Date().toLocaleDateString('es-ES'), d: this.rec }; saveGhost(this.id, this.best); this.build(); }
    this.rec = []; this.next = 0; this.onLap && this.onLap(time, prev, better); return better;
  }
  update(t, time) {
    this.delta = null; if (!this.best || !this.mesh) return; const d = this.best.d, n = d.length / 5, lt = time - t.lapStart;
    const f = Math.min(n - 1.001, Math.max(0, lt * HZ)), i = Math.floor(f), u = f - i, a = i * 5, b = Math.min(n - 1, i + 1) * 5;
    let dh = (d[b + 3] - d[a + 3]) / 1000; if (dh > Math.PI) dh -= 2 * Math.PI; if (dh < -Math.PI) dh += 2 * Math.PI;
    this.mesh.root.position.set((d[a] + (d[b] - d[a]) * u) / 100, (d[a + 1] + (d[b + 1] - d[a + 1]) * u) / 100, (d[a + 2] + (d[b + 2] - d[a + 2]) * u) / 100);
    this.mesh.root.rotation.y = d[a + 3] / 1000 + dh * u;
    // se desvanece cuando te tapa
    const near = Math.hypot(this.mesh.root.position.x - t.x, this.mesh.root.position.z - t.z); this.mat.opacity = 0.15 + 0.4 * Math.min(1, near / 5); this.mesh.root.visible = lt < this.best.t + 0.6;
    // diferencia con el fantasma al mismo punto del circuito
    const p = (t.progress - Math.max(0, t.lap) * t.track.N) * 100; let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (d[m * 5 + 4] < p) lo = m + 1; else hi = m; }
    if (lt > 1) this.delta = lt - lo / HZ;
  }
  dispose() { this.drop(); }
}
