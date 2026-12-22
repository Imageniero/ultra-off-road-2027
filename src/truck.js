// Camioneta: modelo 3D procedural y física arcade.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { locate, sampleField, HALF_W } from './track.js';

export const COLORS = [
  { name: 'Rojo', hex: 0xd81e1e, css: '#e83030' }, { name: 'Azul', hex: 0x1c50d8, css: '#3a78f0' },
  { name: 'Amarillo', hex: 0xf0c010, css: '#f4cc20' }, { name: 'Verde', hex: 0x18a040, css: '#30c060' },
  { name: 'Blanco', hex: 0xe8e8e8, css: '#f0f0f0' }, { name: 'Naranja', hex: 0xf07010, css: '#f88020' },
  { name: 'Morado', hex: 0x8030c0, css: '#a050e0' }, { name: 'Negro', hex: 0x18181c, css: '#50505a' },
];

export const UPGRADES = [
  { key: 'motor', name: 'Motor', desc: 'Más aceleración', max: 6, base: 20000 },
  { key: 'speed', name: 'Velocidad punta', desc: 'Más velocidad máxima', max: 6, base: 20000 },
  { key: 'tires', name: 'Neumáticos', desc: 'Más agarre en curva', max: 6, base: 15000 },
  { key: 'shocks', name: 'Amortiguadores', desc: 'Menos pérdida en saltos y baches', max: 6, base: 15000 },
];
export const NITRO_PRICE = 10000;
export const upgradePrice = (u, lvl) => Math.round(u.base * (1 + lvl * 0.6) / 1000) * 1000;

// ---------- modelos ----------
// perfil lateral [z, y] (morro en +z); glass = ventanillas; stats = multiplicadores
export const MODELS = [
  { key: 'pickup', belt: 1.24, name: 'Coyote', desc: 'Pickup clásica todoterreno. Equilibrada.', width: 1.9, bevel: 0.07, wheelR: 0.53, axF: 1.38, axR: -1.34,
    profile: [[-2.1, 0.55], [-2.12, 1.15], [-0.5, 1.18], [-0.42, 1.74], [0.5, 1.74], [1.05, 1.22], [2.08, 1.1], [2.15, 0.6]],
    glass: [[-0.36, 1.26], [-0.34, 1.68], [0.47, 1.68], [0.9, 1.27]],
    hood: { z: 1.56, y: 1.245, len: 1.12, tilt: 0.115 }, roof: { z: 0.04, y: 1.818, len: 0.98 }, sideY: 0.9, extras: ['rollbar', 'bed'], stats: { acc: 1, spd: 1, grip: 1, shk: 1 } },
  { key: 'hatch', belt: 1.27, name: 'Burbuja', desc: 'Utilitario redondeado. Acelera mucho, corre algo menos.', width: 1.62, bevel: 0.16, bevelSeg: 5, spline: true, wheelR: 0.47, axF: 1.3, axR: -1.25,
    profile: [[-1.85, 0.6], [-1.95, 1.05], [-1.72, 1.5], [-1.05, 1.74], [0.0, 1.74], [0.72, 1.5], [1.2, 1.2], [1.86, 1.06], [1.96, 0.62]],
    glass: [[-1.5, 1.3], [-1.02, 1.68], [0.0, 1.68], [0.62, 1.47], [0.95, 1.28]],
    hood: { z: 1.5, y: 1.3, len: 0.62, tilt: 0.2 }, roof: { z: -0.5, y: 1.905, len: 0.95 }, sideY: 0.93, extras: ['rack'], stats: { acc: 1.12, spd: 0.95, grip: 1.05, shk: 1.05 } },
  { key: 'wagon', belt: 1.36, name: 'Ladrillo', desc: '4x4 cuadradote de los 80. Mucho agarre, punta justa.', width: 1.92, bevel: 0.045, wheelR: 0.54, axF: 1.36, axR: -1.3,
    profile: [[-2.1, 0.55], [-2.12, 1.3], [-2.02, 1.92], [0.55, 1.92], [0.92, 1.32], [2.08, 1.26], [2.14, 0.6]],
    glass: [[-1.9, 1.38], [-1.86, 1.84], [0.48, 1.84], [0.78, 1.38]],
    hood: { z: 1.52, y: 1.34, len: 1.0, tilt: 0.05 }, roof: { z: -0.72, y: 1.97, len: 2.4 }, sideY: 0.92, extras: ['spare', 'bullbar'], stats: { acc: 0.97, spd: 0.96, grip: 1.15, shk: 0.92 } },
  { key: 'van', belt: 1.4, name: 'Mula', desc: 'Furgoneta robusta. Aguanta saltos y golpes; lenta al arrancar.', width: 1.95, bevel: 0.07, wheelR: 0.51, axF: 1.42, axR: -1.32,
    profile: [[-2.15, 0.55], [-2.15, 2.02], [1.15, 2.02], [1.72, 1.36], [2.1, 1.2], [2.15, 0.6]],
    glass: [[0.3, 1.42], [0.3, 1.92], [1.1, 1.92], [1.56, 1.42]],
    hood: null, roof: { z: -0.5, y: 2.095, len: 3.1 }, sideY: 1.0, sideH: 0.8, extras: ['rack', 'bullbar'], stats: { acc: 0.9, spd: 1.0, grip: 0.97, shk: 0.8 } },
  { key: 'coupe', special: true, belt: 1.2, name: 'Flecha', desc: 'Deportivo en cuña. El más rápido; sufre en los baches.', width: 1.86, bevel: 0.06, wheelR: 0.47, axF: 1.36, axR: -1.3,
    profile: [[-2.1, 0.52], [-2.14, 1.1], [-1.3, 1.18], [-0.62, 1.46], [0.3, 1.46], [1.0, 1.06], [2.1, 0.82], [2.16, 0.56]],
    glass: [[-1.12, 1.17], [-0.58, 1.42], [0.28, 1.42], [0.9, 1.08]],
    hood: { z: 1.56, y: 1.01, len: 1.05, tilt: 0.215 }, roof: { z: -0.16, y: 1.535, len: 0.86 }, sideY: 0.8, sideH: 0.5, extras: ['spoiler'], stats: { acc: 1.03, spd: 1.08, grip: 1.0, shk: 1.25 } },
  { key: 'buggy', special: true, name: 'Saltamontes', desc: 'Buggy ligero con jaula. Vuela en los saltos; derrapa más.', width: 1.45, bevel: 0.08, wheelR: 0.56, axF: 1.5, axR: -1.4, wide: 0.22,
    profile: [[-1.9, 0.55], [-2.0, 1.0], [-0.9, 1.05], [-0.6, 1.16], [0.5, 1.16], [1.1, 0.96], [2.1, 0.86], [2.12, 0.6]],
    glass: null,
    hood: { z: 1.55, y: 1.0, len: 0.95, tilt: 0.1 }, roof: { z: -0.05, y: 1.99, len: 1.0 }, sideY: 0.82, sideH: 0.45, extras: ['cage'], stats: { acc: 1.08, spd: 1.0, grip: 0.9, shk: 0.72 } },
  { key: 'rally', belt: 1.28, name: 'Centella', desc: 'Compacto de rally cuadrado. Ágil y con buen agarre.', width: 1.7, bevel: 0.05, wheelR: 0.48, axF: 1.3, axR: -1.28,
    profile: [[-1.9, 0.55], [-1.95, 1.2], [-1.75, 1.72], [0.2, 1.72], [0.85, 1.22], [1.9, 1.12], [1.96, 0.6]],
    glass: [[-1.6, 1.3], [-1.55, 1.65], [0.15, 1.65], [0.72, 1.3]],
    hood: { z: 1.4, y: 1.245, len: 0.9, tilt: 0.095 }, roof: { z: -0.75, y: 1.775, len: 1.8 }, sideY: 0.9, extras: ['rack'], stats: { acc: 1.06, spd: 1.0, grip: 1.08, shk: 1.05 } },
  { key: 'imageniero', special: true, belt: 1.28, name: 'Imageniero Mk.I', desc: 'El coche del propio Imageniero: altavoces, tubos dorados y mucha clase. Equilibrado y rápido.', width: 1.74, bevel: 0.06, wheelR: 0.5, axF: 1.32, axR: -1.3,
    profile: [[-1.95, 0.55], [-2.0, 1.15], [-1.7, 1.62], [0.1, 1.7], [0.9, 1.25], [1.95, 1.1], [2.0, 0.6]],
    glass: [[-1.5, 1.28], [-1.45, 1.6], [0.1, 1.62], [0.72, 1.28]],
    hood: { z: 1.42, y: 1.25, len: 0.95, tilt: 0.1 }, roof: { z: -0.7, y: 1.72, len: 1.7 }, sideY: 0.9, extras: ['dj'], stats: { acc: 1.1, spd: 1.05, grip: 1.04, shk: 0.9 } },
  { key: 'muscle', special: true, belt: 1.2, name: 'Trueno', desc: 'Cupé de capó largo. Sale disparado; culea en las curvas.', width: 1.9, bevel: 0.06, wheelR: 0.5, axF: 1.45, axR: -1.3,
    profile: [[-2.1, 0.55], [-2.15, 1.12], [-1.5, 1.2], [-0.75, 1.5], [0.05, 1.5], [0.55, 1.15], [2.1, 1.05], [2.16, 0.6]],
    glass: [[-1.35, 1.22], [-0.72, 1.45], [0.02, 1.45], [0.45, 1.17]],
    hood: { z: 1.35, y: 1.175, len: 1.4, tilt: 0.065 }, roof: { z: -0.35, y: 1.575, len: 0.7 }, sideY: 0.86, sideH: 0.52, extras: ['spoiler', 'scoop'], stats: { acc: 1.1, spd: 1.05, grip: 0.92, shk: 1.1 } },
  { key: 'jeep', name: 'Cabra', desc: '4x4 corto y descubierto. Trepa y gira como ninguno.', width: 1.7, bevel: 0.05, wheelR: 0.55, axF: 1.3, axR: -1.2,
    profile: [[-1.8, 0.55], [-1.82, 1.2], [0.5, 1.2], [0.56, 1.3], [1.8, 1.25], [1.86, 0.6]],
    glass: null,
    hood: { z: 1.2, y: 1.325, len: 1.1, tilt: 0.04 }, roof: null, sideY: 0.88, sideH: 0.55, extras: ['open', 'spare'], stats: { acc: 1.05, spd: 0.95, grip: 1.12, shk: 0.85 } },
  { key: 'monster', special: true, belt: 1.6, name: 'Mamut', desc: 'Pickup gigante de ruedas enormes. Se traga los baches; pesada.', width: 2.0, bevel: 0.07, wheelR: 0.7, axF: 1.4, axR: -1.36, exY: 0.36,
    profile: [[-2.1, 0.78], [-2.12, 1.5], [-0.5, 1.53], [-0.42, 2.1], [0.5, 2.1], [1.05, 1.58], [2.08, 1.46], [2.15, 0.82]],
    glass: [[-0.36, 1.62], [-0.34, 2.04], [0.47, 2.04], [0.9, 1.63]],
    hood: { z: 1.56, y: 1.605, len: 1.12, tilt: 0.115 }, roof: { z: 0.04, y: 2.178, len: 0.98 }, sideY: 1.2, extras: ['rollbar', 'bed'], stats: { acc: 0.93, spd: 0.97, grip: 1.0, shk: 0.62 } },
  { key: 'sedan', belt: 1.3, name: 'Gota', desc: 'Berlina redondeada de los 90. Rápida y noble.', width: 1.7, bevel: 0.13, bevelSeg: 5, spline: true, wheelR: 0.47, axF: 1.35, axR: -1.3,
    profile: [[-2.0, 0.6], [-2.08, 1.0], [-1.9, 1.2], [-1.2, 1.28], [-0.7, 1.6], [0.1, 1.62], [0.75, 1.28], [1.4, 1.13], [2.0, 1.02], [2.08, 0.62]],
    glass: [[-1.08, 1.32], [-0.68, 1.55], [0.08, 1.56], [0.62, 1.32]],
    hood: { z: 1.42, y: 1.3, len: 0.8, tilt: 0.14 }, roof: { z: -0.3, y: 1.775, len: 0.72 }, sideY: 0.9, extras: [], stats: { acc: 1.0, spd: 1.04, grip: 1.04, shk: 1.0 } },
];

let shared = null;
const CAB_IN = 0.11;                    // estrechamiento de la cabina por cada lado
const LIFT = 0.14;                       // elevación de la carrocería sobre el suelo
const archR = (m) => m.wheelR + 0.13;    // radio del paso de rueda
function shapeOf(pts, spline, arches) {
  const sh = new THREE.Shape();
  if (spline) { sh.moveTo(pts[0][0], pts[0][1]); sh.splineThru(pts.slice(1).map((p) => new THREE.Vector2(p[0], p[1]))); }
  else { sh.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]); }
  if (arches) {
    // pasos de rueda recortados en el borde inferior (de morro a zaga)
    const yb = pts[0][1];
    for (const ax of [arches.axF, arches.axR]) {
      const dy = yb - arches.cy; if (dy >= arches.r) continue; const t0 = Math.asin(Math.max(-1, dy / arches.r));
      sh.lineTo(ax + Math.cos(t0) * arches.r, yb); sh.absarc(ax, arches.cy, arches.r, t0, Math.PI - t0, false);
    }
  }
  sh.closePath(); return sh;
}
function sharedAssets() {
  if (shared) return shared;
  const s = { geo: {} };
  // neumático redondeado con tacos
  const prof = [[0.36, -0.3], [0.56, -0.3], [0.62, -0.25], [0.64, -0.12], [0.64, 0.12], [0.62, 0.25], [0.56, 0.3], [0.36, 0.3]].map((p) => new THREE.Vector2(p[0], p[1]));
  s.tire = new THREE.LatheGeometry(prof, 28).rotateZ(Math.PI / 2);
  const tp = s.tire.attributes.position;
  for (let i = 0; i < tp.count; i++) { const y = tp.getY(i), z = tp.getZ(i); const r = Math.hypot(y, z); if (r > 0.6) { const a = Math.atan2(z, y); const k = 1 + (Math.round(a / (Math.PI / 14)) % 2 ? 0.035 : -0.012); tp.setY(i, y * k); tp.setZ(i, z * k); } }
  s.tire.computeVertexNormals();
  const rimParts = [new THREE.CylinderGeometry(0.37, 0.37, 0.5, 20).rotateZ(Math.PI / 2), new THREE.CylinderGeometry(0.12, 0.12, 0.64, 10).rotateZ(Math.PI / 2)];
  for (let i = 0; i < 5; i++) rimParts.push(new THREE.BoxGeometry(0.62, 0.09, 0.34).translate(0, 0, 0.19).rotateX(i / 5 * Math.PI * 2));
  s.rim = mergeGeometries(rimParts);
  s.flare = new THREE.TorusGeometry(0.74, 0.075, 8, 16, Math.PI).rotateY(Math.PI / 2);
  s.tireMat = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.92 });
  s.rimMat = new THREE.MeshStandardMaterial({ color: 0xd8dade, roughness: 0.28, metalness: 0.95 });
  s.glassMat = new THREE.MeshStandardMaterial({ color: 0x0a1420, roughness: 0.06, metalness: 0.7 });
  s.darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.6, metalness: 0.4 });
  s.chromeMat = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, roughness: 0.22, metalness: 1 });
  s.headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2c0, emissiveIntensity: 2.5 });
  s.tailMat = new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 1.5 });
  s.amberMat = new THREE.MeshStandardMaterial({ color: 0xffa020, emissive: 0xff8000, emissiveIntensity: 0.8 });
  s.box = new THREE.BoxGeometry(1, 1, 1);
  s.planeUp = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI);
  s.planeSide = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2);
  s.tube = new THREE.CylinderGeometry(0.055, 0.055, 1, 8);
  s.flame = new THREE.ConeGeometry(0.28, 1.6, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.8);
  s.flameMat = new THREE.MeshBasicMaterial({ color: 0x60c8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  shared = s; return s;
}
function modelGeo(m) {
  const s = sharedAssets(); if (s.geo[m.key]) return s.geo[m.key];
  const g = {};
  const ext = (pts, depth, bevel, seg, spline, arches) => new THREE.ExtrudeGeometry(shapeOf(pts, spline, arches), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg || 2, curveSegments: 10 }).translate(0, 0, -depth / 2).rotateY(-Math.PI / 2);
  // el perfil se cierra por abajo a una altura común para que los pasos de rueda corten limpio
  const yb = Math.min(m.profile[0][1], m.profile[m.profile.length - 1][1]);
  let prof = m.profile.map((p) => [p[0], p[1]]);
  if (m.spline) prof = new THREE.SplineCurve(prof.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(44).map((v) => [v.x, v.y]);
  prof[0][1] = yb; prof[prof.length - 1][1] = yb;
  const arches = m.key === 'buggy' ? null : { axF: m.axF, axR: m.axR, cy: m.wheelR - LIFT, r: archR(m) };
  if (m.belt) {
    // carrocería en dos cuerpos: bajo a todo el ancho y cabina más estrecha (como un coche real)
    const clip = (pts, b, above) => { const out = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; const ia = above ? a[1] >= b : a[1] <= b, ic = above ? c[1] >= b : c[1] <= b; if (ia) out.push(a); if (ia !== ic) { const t = (b - a[1]) / (c[1] - a[1]); out.push([a[0] + (c[0] - a[0]) * t, b]); } } return out; };
    const lower = ext(clip(prof, m.belt, false), m.width, m.bevel, m.bevelSeg, false, arches);
    const upper = ext(clip(prof, m.belt - 0.02, true), m.width - CAB_IN * 2, m.bevel, m.bevelSeg, false, null);
    g.body = mergeGeometries([lower, upper]);
  } else g.body = ext(prof, m.width, m.bevel, m.bevelSeg, false, arches);
  // UV de pintura por proyección: laterales → mitad izquierda de la textura; capó, techo y frentes → mitad derecha
  { const P = g.body.attributes.position, Nn = g.body.attributes.normal, uv = new Float32Array(P.count * 2);
    for (let i = 0; i < P.count; i++) { if (Math.abs(Nn.getX(i)) > 0.6) { uv[i * 2] = ((P.getZ(i) + 2.3) / 4.6) * 0.5; uv[i * 2 + 1] = Math.min(0.99, Math.max(0.01, (P.getY(i) - 0.5) / 1.5)); } else if (Math.abs(Nn.getZ(i)) > 0.6) { uv[i * 2] = 0.5 + ((P.getX(i) + 1.15) / 2.3) * 0.5; uv[i * 2 + 1] = Math.min(0.99, Math.max(0.01, (P.getY(i) - 0.5) / 1.5)) * 0.5; } else { uv[i * 2] = 0.5 + ((P.getX(i) + 1.15) / 2.3) * 0.5; uv[i * 2 + 1] = (P.getZ(i) + 2.3) / 4.6; } }
    g.body.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  const cabW = m.belt ? m.width - CAB_IN * 2 : m.width;
  if (m.glass) {
    g.glass = ext(m.glass, cabW + m.bevel * 2 + 0.03, 0);
    let cz = 0, cy = 0; for (const p of m.glass) { cz += p[0]; cy += p[1]; } cz /= m.glass.length; cy /= m.glass.length;
    g.glassF = ext(m.glass.map((p) => [cz + (p[0] - cz) * 1.1 + 0.02, cy + (p[1] - cy) * 1.12 + 0.02]), cabW - 0.24, 0);
  }
  s.geo[m.key] = g; return g;
}

const SPONSORS = ['NITRO+', 'TURBO BARRO', 'PUMA OIL', 'TITÁN', 'RAYO', 'OSO', 'DERRAPE', 'FURIA', 'IMAGENIERO'];
function canvasTex(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function makeLivery(number, c1, c2, sp1, sp2) {
  const roundel = (c, x, y, r) => { c.fillStyle = '#fff'; c.strokeStyle = '#111'; c.lineWidth = r * 0.14; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#111'; c.font = `900 ${r * 1.45}px Arial Black, Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(number, x, y + r * 0.08); };
  const stripes = (c, w, h) => { c.fillStyle = c1; c.fillRect(w * 0.36, 0, w * 0.11, h); c.fillRect(w * 0.53, 0, w * 0.11, h); c.fillStyle = c2; c.fillRect(w * 0.485, 0, w * 0.03, h); };
  const hood = canvasTex(256, 160, (c, w, h) => { stripes(c, w, h); c.fillStyle = c1; c.font = '900 30px Arial Black, Arial'; c.textAlign = 'center'; c.save(); c.translate(42, h / 2); c.rotate(-Math.PI / 2); c.fillText(sp1, 0, 10); c.restore(); c.save(); c.translate(w - 42, h / 2); c.rotate(Math.PI / 2); c.fillText(sp2, 0, 10); c.restore(); });
  const roof = canvasTex(256, 256, (c, w, h) => { stripes(c, w, h); roundel(c, w / 2, h / 2, 56); });
  const side = canvasTex(512, 84, (c, w, h) => {
    c.fillStyle = c2; c.beginPath(); c.moveTo(0, h); c.lineTo(w, h); c.lineTo(w, h * 0.55); c.lineTo(w * 0.62, h * 0.72); c.lineTo(0, h * 0.3); c.fill();
    c.fillStyle = c1; c.beginPath(); c.moveTo(0, h * 0.3); c.lineTo(w * 0.62, h * 0.72); c.lineTo(w, h * 0.55); c.lineTo(w, h * 0.42); c.lineTo(w * 0.62, h * 0.58); c.lineTo(0, h * 0.14); c.fill();
    roundel(c, w * 0.5, h * 0.44, 30);
    c.fillStyle = 'rgba(0,0,0,0.55)'; for (const x of [0.36, 0.64]) c.fillRect(w * x, 0, 2.5, h); c.fillRect(w * 0.58, h * 0.2, 22, 5);
    c.fillStyle = '#111'; c.font = '900 22px Arial Black, Arial'; c.textAlign = 'center'; c.fillText(sp1, w * 0.2, h * 0.86); c.fillText(sp2, w * 0.82, h * 0.9);
  });
  return { hood, roof, side };
}

import paintUrl from './assets/paint.jpg';
let paintTex = null;
export async function loadPaint() {
  try { const img = new Image(); img.src = paintUrl; await img.decode(); paintTex = new THREE.Texture(img); paintTex.colorSpace = THREE.SRGBColorSpace; paintTex.anisotropy = 8; paintTex.needsUpdate = true; } catch (e) { paintTex = null; }
}

// funde las piezas fijas de la carrocería en una malla por material (muchas menos órdenes de dibujo); la geometría se comparte entre coches del mismo modelo
const baked = {};
function bake(chassis, key, own, skip) {
  chassis.updateMatrixWorld(true); const inv = chassis.matrixWorld.clone().invert(), by = new Map(), list = [];
  chassis.traverse((o) => { if (o.isMesh && !skip.includes(o)) list.push(o); });
  for (const o of list) { if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o); }
  for (const [mat, ms] of by) {
    const k = key + '|' + (own.get(mat) || mat.uuid);
    if (!baked[k]) baked[k] = mergeGeometries(ms.map((o) => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const a in g.attributes) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); g.clearGroups(); return g.applyMatrix4(inv.clone().multiply(o.matrixWorld)); }));
    const one = new THREE.Mesh(baked[k], mat); one.castShadow = ms[0].castShadow; one.userData.baked = true; chassis.add(one);
  }
  for (const o of list) o.parent.remove(o);
}
let warm = false;   // el primer coche no libera sus materiales: así la tarjeta conserva los shaders ya compilados

export function buildTruckMesh(colorHex, colorIdx = 0, number = 1, modelIdx = 0) {
  const s = sharedAssets(); const m = MODELS[modelIdx % MODELS.length]; const g = modelGeo(m);
  const root = new THREE.Group();
  const chassis = new THREE.Group(); chassis.position.y = LIFT; root.add(chassis);
  const paint = new THREE.MeshPhysicalMaterial({ color: colorHex, roughness: 0.3, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.1, map: paintTex });
  const cabHw = (m.belt ? m.width / 2 - CAB_IN : m.width / 2) + m.bevel;
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent = chassis) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; parent.add(o); return o; };
  const hw = m.width / 2 + m.bevel;                       // semiancho exterior
  const P = m.profile, front = P[P.length - 1], rear = P[0];
  const noseY = P[P.length - 2][1], tailY = P[1][1];
  add(g.body, paint, 0, 0, 0);
  if (g.glass) { add(g.glass, s.glassMat, 0, 0, 0); add(g.glassF, s.glassMat, 0, 0, 0); }
  { const top = m.wheelR - LIFT + archR(m) - 0.03, bot = 0.36; add(s.box, s.darkMat, 0, (top + bot) / 2, 0, m.width * 0.78, top - bot, 3.7); }   // bajos e interior de los pasos de rueda
  const ybm = Math.min(front[1], rear[1]);
  add(s.box, s.darkMat, 0, ybm + 0.09, front[0] + 0.1, hw * 2 + 0.06, 0.24, 0.22);                 // parachoques
  add(s.box, s.darkMat, 0, ybm + 0.09, rear[0] - 0.1, hw * 2 + 0.06, 0.24, 0.2);
  const fy = (noseY + ybm + 0.07) / 2 + 0.06, fz = front[0] + m.bevel - 0.02;
  add(s.box, s.darkMat, 0, fy, fz, m.width * 0.5, 0.2, 0.05);                                // calandra
  for (const sx of [-1, 1]) {
    add(s.box, s.headMat, sx * m.width * 0.37, fy, fz + 0.01, m.width * 0.2, 0.19, 0.06);
    add(s.box, s.amberMat, sx * (hw - 0.08), fy - 0.02, fz - 0.03, 0.1, 0.12, 0.08);
    add(s.box, s.tailMat, sx * m.width * 0.38, Math.min(tailY - 0.14, ybm + 0.5), rear[0] - m.bevel - 0.01, m.width * 0.18, 0.2, 0.06);
    if (m.glass) add(s.box, s.darkMat, sx * (cabHw + 0.1), m.glass[0][1] + 0.08, m.glass[m.glass.length - 1][0] - 0.12, 0.2, 0.14, 0.1);   // retrovisores
  }
  // decoración tipo rally
  const lightBody = [2, 4].includes(colorIdx);
  const liv = makeLivery(number, lightBody ? '#15161a' : '#ffffff', lightBody ? '#d0181c' : '#f4cc20', SPONSORS[(number * 3) % SPONSORS.length], SPONSORS[(number * 5 + 2) % SPONSORS.length]);
  const decal = (tex) => new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.35, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -4 });
  const mats = [decal(liv.hood), decal(liv.roof), decal(liv.side)];
  const dw = m.width * 0.96;
  if (m.hood) { const h = new THREE.Mesh(s.planeUp, mats[0]); h.scale.set(dw, 1, m.hood.len); h.position.set(0, m.hood.y, m.hood.z); h.rotation.x = m.hood.tilt; chassis.add(h); }
  if (m.key === 'buggy') add(s.box, paint, 0, m.roof.y - 0.04, m.roof.z, 1.3, 0.06, m.roof.len + 0.1);
  if (m.roof) { const rw = Math.min(dw, m.key === 'buggy' ? 1.25 : (cabHw - m.bevel) * 1.92); const r = new THREE.Mesh(s.planeUp, mats[1]); r.scale.set(rw, 1, m.roof.len); liv.roof.repeat.set(1, Math.min(1, m.roof.len / rw)); liv.roof.offset.y = (1 - liv.roof.repeat.y) / 2; r.position.set(0, m.roof.y, m.roof.z); chassis.add(r); }
  for (const sx of [-1, 1]) { const d = new THREE.Mesh(s.planeSide, mats[2]); d.scale.set(1, m.sideH || 0.62, 3.9); d.position.set(sx * (hw + 0.006), m.sideY, 0); d.rotation.y = sx > 0 ? 0 : Math.PI; chassis.add(d); }
  // extras
  const ex = m.extras || [];
  const tube = (x1, y1, z1, x2, y2, z2, mat = s.chromeMat) => { const o = new THREE.Mesh(s.tube, mat); const a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2); o.position.copy(a).add(b).multiplyScalar(0.5); o.scale.y = a.distanceTo(b); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); o.castShadow = true; chassis.add(o); };
  const lightbar = (y, z, n, span) => { for (let i = 0; i < n; i++) { const x = -span / 2 + i * span / (n - 1); add(s.box, s.darkMat, x, y, z - 0.04, 0.3, 0.26, 0.2); add(s.box, s.headMat, x, y, z + 0.07, 0.22, 0.18, 0.04); } };
  const ey = m.exY || 0;
  if (ex.includes('bed')) add(s.box, s.darkMat, 0, 1.17 + ey, -1.3, m.width - 0.28, 0.1, 1.4);
  if (ex.includes('rollbar')) { for (const sx of [-1, 1]) { tube(sx * 0.86, 1.15 + ey, -0.75, sx * 0.86, 2.06 + ey, -0.75); tube(sx * 0.86, 2.06 + ey, -0.75, sx * 0.86, 1.15 + ey, -1.6); } tube(-0.86, 2.06 + ey, -0.75, 0.86, 2.06 + ey, -0.75); lightbar(2.2 + ey, -0.76, 4, 1.2); }
  if (ex.includes('scoop')) { add(s.box, s.darkMat, 0, m.hood.y + 0.08, m.hood.z + 0.1, 0.5, 0.16, 0.7); }
  if (ex.includes('open')) {
    // parabrisas con marco, arco antivuelco y asientos
    const x = hw - 0.12, zb = 0.5; add(s.box, s.glassMat, 0, 1.52, zb + 0.06, x * 2 - 0.1, 0.42, 0.04).rotation.x = -0.2;
    for (const sx of [-1, 1]) { tube(sx * x, 1.22, zb, sx * x, 1.78, zb + 0.12, s.darkMat); tube(sx * x, 1.2, -0.55, sx * x, 1.95, -0.55); tube(sx * x, 1.95, -0.55, sx * x, 1.2, -1.5); add(s.box, s.darkMat, sx * 0.4, 1.4, -0.15, 0.5, 0.7, 0.45); }
    tube(-x, 1.78, zb + 0.12, x, 1.78, zb + 0.12, s.darkMat); tube(-x, 1.95, -0.55, x, 1.95, -0.55); add(s.box, s.darkMat, 0, 1.21, -0.5, m.width - 0.2, 0.06, 2.3); lightbar(2.09, -0.55, 4, 1.1);
  }
  if (ex.includes('rack')) { const y = m.roof.y + 0.1, z0 = m.roof.z - m.roof.len / 2 + 0.1, z1 = m.roof.z + m.roof.len / 2 - 0.1, x = cabHw - m.bevel - 0.1; for (const sx of [-1, 1]) tube(sx * x, y, z0, sx * x, y, z1, s.darkMat); tube(-x, y, z0, x, y, z0, s.darkMat); tube(-x, y, z1, x, y, z1, s.darkMat); lightbar(y + 0.12, z1 + 0.05, 4, m.width * 0.62); }
  if (ex.includes('spare')) { const w = new THREE.Group(); w.position.set(0.25, 1.22, rear[0] - 0.3); w.rotation.y = Math.PI / 2; w.scale.setScalar(0.82); chassis.add(w); add(s.tire, s.tireMat, 0, 0, 0, 1, 1, 1, w); add(s.rim, s.rimMat, 0, 0, 0, 1, 1, 1, w); if (m.roof) lightbar(m.roof.y + 0.12, 0.45, 4, 1.2); }
  if (ex.includes('bullbar')) { const z = front[0] + 0.26; for (const sx of [-1, 1]) tube(sx * 0.5, 0.55, z, sx * 0.5, noseY + 0.05, z, s.darkMat); tube(-0.75, noseY + 0.05, z, 0.75, noseY + 0.05, z, s.darkMat); tube(-0.75, 0.85, z, 0.75, 0.85, z, s.darkMat); }
  if (ex.includes('dj')) {
    for (const sx of [-1, 1]) { add(s.box, s.darkMat, sx * 0.45, 1.86, -1.25, 0.62, 0.5, 0.5); add(s.box, s.chromeMat, sx * 0.45, 1.86, -1.5, 0.4, 0.34, 0.04); tube(sx * (hw - 0.05), 0.75, -1.9, sx * (hw - 0.05), 1.55, -1.5); tube(sx * (hw - 0.05), 1.55, -1.5, sx * (hw - 0.05), 1.95, -0.7); }
    add(s.box, s.chromeMat, 0, 1.78, -0.55, hw * 2 - 0.2, 0.06, 0.12); lightbar(1.86, 0.1, 3, 0.9);
  }
  if (ex.includes('spoiler')) { for (const sx of [-1, 1]) add(s.box, s.darkMat, sx * 0.7, 1.3, -1.9, 0.08, 0.3, 0.3); add(s.box, paint, 0, 1.47, -1.95, hw * 2, 0.06, 0.5); lightbar(1.66, 0.2, 4, 1.1); }
  if (ex.includes('cage')) {
    const x = 0.66, y = 1.92;
    for (const sx of [-1, 1]) { tube(sx * x, 1.1, 0.55, sx * x, y, 0.4); tube(sx * x, y, 0.4, sx * x, y, -0.6); tube(sx * x, y, -0.6, sx * x, 1.0, -0.9); tube(sx * x, y, -0.6, sx * x * 0.8, 1.0, -1.85); add(s.box, s.darkMat, sx * 0.34, 1.35, -0.2, 0.5, 0.75, 0.5); }
    tube(-x, y, 0.4, x, y, 0.4); tube(-x, y, -0.6, x, y, -0.6); tube(-x, 1.1, 0.55, x, 1.1, 0.55);
    add(s.box, s.chromeMat, 0, 1.25, -1.45, 0.9, 0.45, 0.8); lightbar(2.14, 0.4, 4, 1.1);
  }
  // ruedas y aletas
  const wheels = []; const k = m.wheelR / 0.64; const wx = m.key === 'buggy' ? hw + 0.36 : hw - 0.1;
  for (const [sx, wz, isFront] of [[-1, m.axF, true], [1, m.axF, true], [-1, m.axR, false], [1, m.axR, false]]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * wx, m.wheelR, wz); root.add(pivot);
    const spin = new THREE.Group(); spin.scale.set(0.8, k, k); pivot.add(spin);
    add(s.tire, s.tireMat, 0, 0, 0, 1, 1, 1, spin); add(s.rim, s.rimMat, 0, 0, 0, sx, 1, 1, spin);
    wheels.push({ pivot, spin, front: isFront, baseY: m.wheelR });
    if (m.key !== 'buggy') { const fk = archR(m) / 0.74; add(s.flare, m.key === 'coupe' || m.key === 'hatch' ? paint : s.darkMat, sx * (hw + 0.005), m.wheelR - LIFT, wz, 1.7, fk, fk); }
  }
  const flames = [];
  for (const sx of [-0.5, 0.5]) { const f = new THREE.Mesh(s.flame, s.flameMat); f.position.set(sx, 0.75, rear[0] - 0.15); f.visible = false; chassis.add(f); flames.push(f); }
  bake(chassis, m.key, new Map([[paint, 'paint'], ...mats.map((x, i) => [x, 'd' + i])]), flames);
  return { root, chassis, wheels, flames, paint, mats, wheelR: m.wheelR };
}

export function makeMarker(css, label) {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const c = cv.getContext('2d');
  c.fillStyle = css; c.strokeStyle = '#000'; c.lineWidth = 6;
  c.beginPath(); c.moveTo(64, 122); c.lineTo(30, 78); c.lineTo(98, 78); c.closePath(); c.stroke(); c.fill();
  c.beginPath(); c.roundRect(14, 10, 100, 70, 14); c.stroke(); c.fill();
  c.fillStyle = '#000'; c.font = 'bold 50px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 64, 47);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(3.4, 3.4, 1); sp.renderOrder = 10; return sp;
}

const G = 30;

export class Truck {
  constructor(world, opts) {
    this.world = world; this.track = world.track;
    this.index = opts.index; this.human = opts.human; this.playerIndex = opts.playerIndex ?? -1;
    this.colorIdx = opts.colorIdx; this.name = opts.name;
    this.up = opts.up; this.nitro = opts.nitro; this.skill = opts.skill ?? 1;
    this.model = (opts.model || 0) % MODELS.length;
    this.mesh = buildTruckMesh(COLORS[this.colorIdx].hex, this.colorIdx, opts.number || this.index + 1, this.model);
    world.scene.add(this.mesh.root);
    if (this.human) { this.marker = makeMarker(COLORS[this.colorIdx].css, 'J' + (this.playerIndex + 1)); world.scene.add(this.marker); }
    this.x = 0; this.z = 0; this.y = 0; this.vx = 0; this.vz = 0; this.vy = 0; this.heading = 0;
    this.pitch = 0; this.roll = 0; this.airPitch = 0; this.onGround = true; this.airTime = 0;
    this.susp = 0; this.suspV = 0; this.wheelRot = 0; this.steerVis = 0;
    this.ti = 0; this.lat = 0; this.progress = 0; this.lap = 0; this.finished = false; this.finishTime = 0; this.place = 0;
    this.boost = 0; this.gripT = 0; this.slowT = 0; this.rub = 1; this.nitroLatch = false; this.stuck = 0; this.wrong = 0; this.inWater = false; this.slide = 0;
    this.lapStart = 0; this.bestLap = 0; this.lastLap = 0; this.speed = 0; this.resetCool = 0; this.earned = 0;
    this.ctl = { steer: 0, throttle: 0, brake: 0, nitro: false, reset: false };
    this.events = [];
    this.recalc();
  }
  recalc() {
    const u = this.up;
    const st = MODELS[this.model].stats;
    this.accel = (17 + 2.2 * u.motor) * st.acc * (this.human ? 1 : this.skill);
    this.maxSpeed = (25 + 1.6 * u.speed) * st.spd * (this.human ? 1 : this.skill);
    this.grip = (4.2 + 0.75 * u.tires) * st.grip;
    this.shock = (1 - 0.13 * u.shocks) * st.shk;   // multiplicador de penalización
  }
  place_(t, lat) {
    const tr = this.track; const f = ((t % 1) + 1) % 1; const i = Math.floor(f * tr.N) % tr.N;
    this.x = tr.sx[i] - tr.tz[i] * lat; this.z = tr.sz[i] + tr.tx[i] * lat;
    this.heading = Math.atan2(tr.tx[i], tr.tz[i]); this.ti = i; this.lat = lat; this.lastSafe = i;
    this.vx = this.vz = this.vy = 0; this.y = this.world.heightAt(this.x, this.z, tr.isDeck && tr.isDeck[i] ? 99 : 0); this.onGround = true; this.pitch = this.roll = 0;
  }
  // caída desde una cubierta o salto fallido: aterrizas en la pista de abajo (pierdes posición) o vuelves al último punto seguro
  fall_(h) {
    const tr = this.track, N = tr.N, wrap = (d) => { d %= N; if (d > N / 2) d -= N; if (d < -N / 2) d += N; return d; };
    let best = -1, bd = 81;
    for (let j = 0; j < N; j++) {
      const L = tr.level(j); if (L < 0 || Math.abs(L - h) > 1.5) continue;
      const q = (tr.sx[j] - this.x) ** 2 + (tr.sz[j] - this.z) ** 2; if (q < bd) { bd = q; best = j; }
    }
    let target = this.lastSafe, lat = 0;
    if (best >= 0 && wrap(best - this.ti) < -5) { target = best; lat = (this.x - tr.sx[best]) * -tr.tz[best] + (this.z - tr.sz[best]) * tr.tx[best]; lat = Math.max(-3, Math.min(3, lat)); }
    this.progress += wrap(target - this.ti);
    this.place_(target / N, lat); this.resetCool = 1.5; this.stuck = 0; this.dirt = Math.min(1, this.dirt + 0.05);
    this.vx = tr.tx[target] * 3; this.vz = tr.tz[target] * 3;
    this.events.push('fell');
  }
  resetToTrack() {
    const tr = this.track; this.place_(this.ti / tr.N, Math.max(-2.5, Math.min(2.5, this.lat))); this.resetCool = 1.5; this.stuck = 0;
  }
  step(dt, time, racing) {
    const tr = this.track, w = this.world, c = this.ctl;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = Math.cos(this.heading), rz = -Math.sin(this.heading);
    let vf = this.vx * fx + this.vz * fz, vl = this.vx * rx + this.vz * rz;
    let throttle = racing ? c.throttle : 0, brake = racing ? c.brake : 0, steer = c.steer;
    if (!racing) { this.vx *= Math.exp(-6 * dt); this.vz *= Math.exp(-6 * dt); vf = this.vx * fx + this.vz * fz; vl = this.vx * rx + this.vz * rz; }
    if (this.finished) { throttle = 0.25; brake = 0; }
    // nitro
    if (racing && c.nitro && !this.nitroLatch && this.nitro > 0 && this.boost <= 0 && !this.finished) { this.nitro--; this.boost = 1.4; this.events.push('nitro'); }
    this.nitroLatch = c.nitro;
    if (this.boost > 0) this.boost -= dt;
    const boosting = this.boost > 0;
    // superficie
    this.inWater = false;
    for (const p of w.puddles) { const dx = this.x - p.x, dz = this.z - p.z; if (dx * dx + dz * dz < p.r * p.r) { this.inWater = true; break; } }
    this.inHole = false;
    if (w.craters) for (const p of w.craters) { const dx = this.x - p.x, dz = this.z - p.z; if (dx * dx + dz * dz < p.r * p.r) { this.inHole = this.y < p.y + 1.5; break; } }
    if (this.inHole && !this.wasHole && this.onGround && this.speed > 6) { this.vy = Math.max(this.vy, 2.2 + this.speed * 0.14); this.onGround = false; this.events.push('bump'); }   // hoyo de meteorito: bote
    this.wasHole = this.inHole;
    if (this.inWater && !this.wasWet && this.speed > 5) this.events.push('splash');
    this.wasWet = this.inWater;
    if (this.gripT > 0) { this.gripT -= dt; this.inWater = false; }
    if (this.slowT > 0) this.slowT -= dt;
    const surfGrip = this.gripT > 0 ? 1.7 : (tr.def.theme.grip || 1) * (this.inWater ? 0.6 : 1) * (1 - 0.3 * (w.weather || 0));
    let maxS = this.maxSpeed * (boosting ? 1.45 : 1) * (this.inWater ? 0.62 : 1) * (this.slowT > 0 ? 0.55 : 1) * (this.inHole ? 0.72 : 1) * this.rub;
    if (this.onGround) {
      if (throttle > 0) {
        const a = this.accel * (boosting ? 2.4 : 1) * throttle * Math.max(0, 1 - Math.max(0, vf) / maxS);
        vf += a * dt; if (vf > maxS) vf -= (vf - maxS) * Math.min(1, 3 * dt);
      } else if (boosting) vf += this.accel * 2 * Math.max(0, 1 - vf / maxS) * dt;
      if (brake > 0) { if (vf > 0.5) vf -= 34 * brake * dt; else vf -= 12 * brake * Math.max(0, 1 + vf / 9) * dt; }
      vf *= Math.exp(-(0.22 + (this.inWater ? 1.6 : 0) + (this.inHole ? 1.3 : 0)) * dt);
      const prevL = vl; vl *= Math.exp(-this.grip * surfGrip * dt);
      this.slide = Math.abs(prevL);
      const sr = (2.9 - 1.0 * Math.min(1, Math.abs(vf) / 30)) * Math.max(-1, Math.min(1, vf / 6));
      this.heading += steer * sr * dt;
      // pendiente
      const gy = this.y + 0.3;
      const gx = (w.heightAt(this.x + 0.6, this.z, gy) - w.heightAt(this.x - 0.6, this.z, gy)) / 1.2;
      const gz = (w.heightAt(this.x, this.z + 0.6, gy) - w.heightAt(this.x, this.z - 0.6, gy)) / 1.2;
      this.vx = fx * vf + rx * vl - gx * 7 * dt; this.vz = fz * vf + rz * vl - gz * 7 * dt;
    } else {
      this.heading += steer * 0.5 * dt;
      this.vx *= Math.exp(-0.1 * dt); this.vz *= Math.exp(-0.1 * dt);
      if (boosting) { this.vx += fx * 6 * dt; this.vz += fz * 6 * dt; }
    }
    const hPrev = w.heightAt(this.x, this.z, this.y + 0.3);
    this.x += this.vx * dt; this.z += this.vz * dt;
    // vallas
    const loc = locate(tr, this.x, this.z, this.ti);
    const prevTi = this.ti; this.ti = loc.i; this.lat = loc.lat;
    const lim = HALF_W - 0.75;
    if (Math.abs(loc.lat) > lim && !(tr.open && tr.open[loc.i])) {
      const s = Math.sign(loc.lat); const nx = -tr.tz[loc.i] * s, nz = tr.tx[loc.i] * s;
      const over = Math.abs(loc.lat) - lim; this.x -= nx * over; this.z -= nz * over;
      const vn = this.vx * nx + this.vz * nz;
      if (vn > 0) {
        this.vx -= nx * vn * 1.35; this.vz -= nz * vn * 1.35;
        const k = 1 - Math.min(0.5, vn * 0.035); this.vx *= k; this.vz *= k;
        if (vn > 4) this.events.push('wall');
        // alinear un poco con la pista para no quedarse clavado
        const th = Math.atan2(tr.tx[loc.i], tr.tz[loc.i]); let d = th - this.heading; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        if (Math.abs(d) < 1.6) this.heading += d * Math.min(1, 2.5 * dt);
      }
    }
    // progreso
    let di = this.ti - prevTi; if (di > tr.N / 2) di -= tr.N; if (di < -tr.N / 2) di += tr.N;
    this.progress += di;
    // vertical
    const h = w.heightAt(this.x, this.z, this.y + 0.3);
    this.vy -= G * dt; this.y += this.vy * dt;
    const wasGround = this.onGround;
    if (this.y <= h) {
      const gv = (h - hPrev) / dt;
      if (!wasGround) {
        const impact = Math.max(0, gv - this.vy);
        if (this.airTime > 0.25) {
          const loss = Math.min(0.3, impact * 0.012) * this.shock; this.vx *= 1 - loss; this.vz *= 1 - loss;
          this.suspV -= Math.min(6, impact * 0.35); this.events.push('land');
        }
      } else {
        // baches: pérdida proporcional al cambio brusco de pendiente
        const jolt = Math.abs(gv - this.vy - (-G * dt)) ;
        if (jolt > 2.2) { const loss = Math.min(0.05, (jolt - 2.2) * 0.006) * this.shock; this.vx *= 1 - loss; this.vz *= 1 - loss; this.suspV -= Math.min(2, jolt * 0.12); }
      }
      this.y = h; this.vy = Math.max(Math.min(gv, 14), -30); this.onGround = true; this.airTime = 0;
      if (tr.level && tr.isDeck) {
        const lvl = tr.level(this.ti);
        const fell = (lvl === -1 && h < 1.5) || (tr.isDeck && tr.isDeck[this.ti] && h < lvl - 1.8);
        if (fell && !wasGround) this.fall_(h);
        else if (fell) this.fall_(h);
        else if (tr.isDeck && !tr.gap[this.ti] && Math.abs(this.lat) < 3.5 && (!tr.isDeck[this.ti] || Math.abs(h - lvl) < 1)) this.lastSafe = this.ti;
      }
    } else if (this.y - h > 0.12) { this.onGround = false; this.airTime += dt; }
    this.speed = Math.hypot(this.vx, this.vz);
    // atascos / sentido contrario
    if (racing && !this.finished) {
      const fwdProg = this.vx * tr.tx[this.ti] + this.vz * tr.tz[this.ti];
      if (this.speed < 2.0 && (throttle > 0.3 || !this.human)) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2);
      if (fwdProg < -3) this.wrong += dt; else this.wrong = 0;
      this.resetCool -= dt;
      if ((c.reset && this.resetCool <= 0) || (!this.human && (this.stuck > 1.6 || this.wrong > 1.5)) || this.stuck > 4) this.resetToTrack();
    }
  }
  updateVisual(dt, time) {
    // barro acumulado: sube al rodar por tierra (mucho más en charcos) y tiñe la pintura
    const pm = this.mesh.paint;
    if (!this.mudBase) { this.mudBase = pm.color.clone(); const th = this.world.def.theme; this.mudCol = new THREE.Color(th.track[1]).multiplyScalar(0.62); this.mudK = th.name === 'Copa de Invierno' ? 0.45 : th.name === 'Estadio de la Bahía' ? 0.6 : 1; this.dirt = 0; }
    if (this.onGround) this.dirt = Math.min(1, this.dirt + dt * this.mudK * (this.speed * 0.0006 + (this.inWater ? 0.05 : 0) + (this.world.weather || 0) * 0.0025));
    const d = this.dirt;
    pm.color.copy(this.mudBase).lerp(this.mudCol, d * 0.4);
    pm.roughness = 0.3 + d * 0.35; pm.clearcoat = 1 - d * 0.5; pm.metalness = 0.4 * (1 - d * 0.4);
    const w = this.world, m = this.mesh;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading), rx = Math.cos(this.heading), rz = -Math.sin(this.heading);
    if (this.onGround) {
      const yy = this.y + 0.3;
      const hf = w.heightAt(this.x + fx * 1.4, this.z + fz * 1.4, yy), hb = w.heightAt(this.x - fx * 1.4, this.z - fz * 1.4, yy);
      const hr = w.heightAt(this.x + rx * 1.1, this.z + rz * 1.1, yy), hl = w.heightAt(this.x - rx * 1.1, this.z - rz * 1.1, yy);
      const k = Math.min(1, 14 * dt);
      this.pitch += (Math.atan2(hf - hb, 2.8) - this.pitch) * k; this.roll += (Math.atan2(hr - hl, 2.2) - this.roll) * k;
    } else { this.pitch += (-0.12 - this.pitch) * Math.min(1, 1.2 * dt); this.roll *= 1 - Math.min(1, 2 * dt); }
    // suspensión de la carrocería
    this.suspV += (-this.susp * 90 - this.suspV * 9) * dt; this.susp += this.suspV * dt; this.susp = Math.max(-0.28, Math.min(0.3, this.susp));
    m.root.position.set(this.x, this.y, this.z);
    m.root.rotation.set(-this.pitch, this.heading, this.roll, 'YXZ');
    const vf = this.vx * fx + this.vz * fz, vl = this.vx * rx + this.vz * rz;
    m.chassis.position.y = this.susp + 0.02 + LIFT; m.chassis.rotation.z = Math.max(-0.12, Math.min(0.12, -vl * 0.02 - this.ctl.steer * Math.min(1, this.speed / 20) * 0.06));
    m.chassis.rotation.x = Math.max(-0.08, Math.min(0.08, this.suspV * 0.02));
    this.wheelRot += vf * dt / m.wheelR; this.steerVis += (this.ctl.steer * 0.45 - this.steerVis) * Math.min(1, 12 * dt);
    for (const wh of m.wheels) { wh.spin.rotation.x = this.wheelRot; if (wh.front) wh.pivot.rotation.y = this.steerVis; wh.pivot.position.y = wh.baseY + (this.onGround ? 0 : -0.16); }
    const b = this.boost > 0;
    for (const f of m.flames) { f.visible = b; if (b) f.scale.set(1 + Math.random() * 0.3, 1 + Math.random() * 0.3, 0.8 + Math.random() * 0.7); }
    if (this.marker) { this.marker.position.set(this.x, this.y + 4.6 + Math.sin(time * 5) * 0.15, this.z); }
  }
  dispose() { this.world.scene.remove(this.mesh.root); if (this.marker) { this.world.scene.remove(this.marker); this.marker.material.map.dispose(); this.marker.material.dispose(); } if (!warm) { warm = true; return; } this.mesh.paint.dispose(); for (const m of this.mesh.mats) { m.map.dispose(); m.dispose(); } }
}

// colisiones entre camionetas (círculos)
export function collideTrucks(trucks) {
  const R = 1.5;
  for (let i = 0; i < trucks.length; i++) for (let j = i + 1; j < trucks.length; j++) {
    const a = trucks[i], b = trucks[j];
    if (Math.abs(a.y - b.y) > 1.6) continue;
    const dx = b.x - a.x, dz = b.z - a.z; const d2 = dx * dx + dz * dz;
    if (d2 < 4 * R * R && d2 > 1e-6) {
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = (2 * R - d) / 2;
      a.x -= nx * pen; a.z -= nz * pen; b.x += nx * pen; b.z += nz * pen;
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rv < 0) { const j2 = -rv * 0.7; a.vx -= nx * j2; a.vz -= nz * j2; b.vx += nx * j2; b.vz += nz * j2; if (rv < -4) { a.events.push('bump'); b.events.push('bump'); } }
    }
  }
}

// IA: sigue la línea central con anticipación
export function aiControl(t, trucks, time) {
  const tr = t.track, N = tr.N;
  if (t.aiLane === undefined) { t.aiLane = ((t.index % 4) - 1.5) * 1.1; t.aiSeed = t.index * 3.7; }
  const lane = t.aiLane + Math.sin(time * 0.35 + t.aiSeed) * 1.2;
  const look = Math.round((6 + t.speed * 0.42) / tr.step);
  const k = (t.ti + look) % N;
  // curvatura por delante
  let maxC = 0;
  const horizon = Math.round((8 + t.speed * 0.9) / tr.step);
  for (let o = 0; o < horizon; o += 2) { const c = Math.abs(tr.curv[(t.ti + o) % N]); if (c > maxC) maxC = c; }
  const laneK = Math.max(-3.2, Math.min(3.2, lane)) * (1 - Math.min(1, maxC * 6));
  let txp = tr.sx[k] - tr.tz[k] * laneK, tzp = tr.sz[k] + tr.tx[k] * laneK;
  // esquivar al de delante
  for (const o of trucks) { if (o === t) continue; const dx = o.x - t.x, dz = o.z - t.z; const ah = dx * Math.sin(t.heading) + dz * Math.cos(t.heading); const sd = dx * Math.cos(t.heading) - dz * Math.sin(t.heading); if (ah > 0 && ah < 7 && Math.abs(sd) < 2.2) { const s = sd > 0 ? -1 : 1; txp += Math.cos(t.heading) * s * 1.8; tzp += -Math.sin(t.heading) * s * 1.8; } }
  // obstáculos de eventos (tornado, espontáneo): la mayoría los ve y los esquiva
  if (t.obst) for (const o of t.obst) {
    if (((t.index * 0.37 + o.id * 0.71) % 1) > 0.72) continue;
    const dx = o.x - t.x, dz = o.z - t.z; const ah = dx * Math.sin(t.heading) + dz * Math.cos(t.heading); const sd = dx * Math.cos(t.heading) - dz * Math.sin(t.heading);
    if (ah > -o.r && ah < 9 + o.r * 1.5 && Math.abs(sd) < 2.4 + o.r) { const s = sd > 0 ? -1 : 1; const k = 2.2 + o.r * 0.9; txp += Math.cos(t.heading) * s * k; tzp += -Math.sin(t.heading) * s * k; }
  }
  let want = Math.atan2(txp - t.x, tzp - t.z) - t.heading; while (want > Math.PI) want -= 2 * Math.PI; while (want < -Math.PI) want += 2 * Math.PI;
  const c = t.ctl;
  c.steer = Math.max(-1, Math.min(1, want * 2.6));
  const vT = maxC > 0.001 ? Math.sqrt((30 + t.grip * 4.5) * t.skill / maxC) : 999;
  c.throttle = t.speed < vT ? 1 : 0; c.brake = t.speed > vT * 1.15 ? 0.8 : 0;
  if (Math.abs(want) > 1.2 && t.speed < 3) { c.throttle = 1; }
  c.nitro = false;
  if (t.nitro > 0 && maxC < 0.02 && t.onGround && t.speed > t.maxSpeed * 0.6 && Math.sin(time * 1.3 + t.aiSeed * 5) > 0.985) c.nitro = true;
  c.reset = false;
}
