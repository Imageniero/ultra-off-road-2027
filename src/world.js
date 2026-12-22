// Construcción del estadio: terreno, textura, vallas, gradas, decoración, luces.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildTrack, buildField, sampleField, sampleDeck, DECK_W, pointAt, noise2, fbm, smoothstep, HALF_W, CELL, WORLD, ARENA } from './track.js';

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const rgb = (hex) => [(hex >> 16 & 255), (hex >> 8 & 255), (hex & 255)];

import dirtUrl from './assets/dirt.jpg';
import arenaUrl from './assets/arena.jpg';
import barroUrl from './assets/barro.jpg';
import nieveUrl from './assets/nieve.jpg';
import interiorUrl from './assets/interior.jpg';
import publicoUrl from './assets/publico.jpg';
// texturas de detalle generadas con IA (luminancia), incrustadas como data URL
const DETAIL_URLS = { tierra: dirtUrl, arena: arenaUrl, barro: barroUrl, nieve: nieveUrl, interior: interiorUrl };
const details = {};
let crowdImg = null;
export async function loadDetail() {
  for (const k in DETAIL_URLS) {
    try {
      const img = new Image(); img.src = DETAIL_URLS[k]; await img.decode();
      const cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d'); c.drawImage(img, 0, 0, 512, 512);
      const d = c.getImageData(0, 0, 512, 512).data; const arr = new Float32Array(512 * 512); let sum = 0;
      for (let i = 0; i < arr.length; i++) { arr[i] = d[i * 4] / 255; sum += arr[i]; }
      const mean = sum / arr.length; for (let i = 0; i < arr.length; i++) arr[i] = arr[i] / mean;
      details[k] = arr;
    } catch (e) { /* sin detalle */ }
  }
  try { crowdImg = new Image(); crowdImg.src = publicoUrl; await crowdImg.decode(); } catch (e) { crowdImg = null; }
}
const DET = 512 / 17; // píxeles de detalle por unidad de mundo
function detailAt(arr, x, z) {
  // dos muestras a distinta escala y orientación, mezcladas con ruido lento: rompe la repetición visible
  const u = Math.floor((x + 500) * DET) & 511, v = Math.floor((z + 500) * DET) & 511;
  const u2 = Math.floor((z + 517) * DET * 0.73) & 511, v2 = Math.floor((x + 483) * DET * 0.73) & 511;
  const m = smoothstep(0.42, 0.58, noise2(x * 0.09 + 31, z * 0.09 + 17, 91));
  return arr[v * 512 + u] * (1 - m) + arr[v2 * 512 + u2] * m;
}
const TRACK_DETAIL = { nieve: 'nieve', playa: 'arena', pantano: 'barro' };
const FIELD_DETAIL = { nieve: 'nieve', playa: 'arena' };

function makeTerrainTexture(track, field, quality) {
  const def = track.def, th = def.theme;
  const TW = quality >= 2 ? 3072 : quality === 1 ? 2048 : 1024;
  const TH = Math.round(TW * (WORLD.z1 - WORLD.z0) / (WORLD.x1 - WORLD.x0));
  const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(TW, TH);
  const data = img.data;
  const g0 = rgb(th.ground[0]), g1 = rgb(th.ground[1]), g2 = rgb(th.ground[2]);
  const t0 = rgb(th.track[0]), t1 = rgb(th.track[1]);
  const wet = t1.map((c) => c * 0.34);
  const detT = details[TRACK_DETAIL[th.key] || 'tierra'], detF = details[FIELD_DETAIL[th.key] || 'interior'] || detT;
  const L = track.length;
  const pud = (def.puddles || []).map((p) => { const c = pointAt(track, p.at, p.lat || 0); return [c.x, c.z, p.r || 3.2]; });
  const seed = def.seed || 1;
  const sx = (WORLD.x1 - WORLD.x0) / TW, sz = (WORLD.z1 - WORLD.z0) / TH;
  for (let py = 0; py < TH; py++) {
    const z = WORLD.z0 + (py + 0.5) * sz;
    for (let px = 0; px < TW; px++) {
      const x = WORLD.x0 + (px + 0.5) * sx;
      const lat = sampleField(field.dist, field, x, z);
      const d = Math.abs(lat);
      const fi = Math.round((x - WORLD.x0) / CELL), fj = Math.round((z - WORLD.z0) / CELL);
      const fo = Math.min(field.H - 1, Math.max(0, fj)) * field.W + Math.min(field.W - 1, Math.max(0, fi));
      const t = field.tpar[fo];
      const hgt = field.height[fo];
      const nA = fbm(x * 0.11, z * 0.11, seed + 3, 3);
      const nB = noise2(x * 1.3, z * 1.3, seed + 5);
      const grain = noise2(x * 7.1, z * 7.1, seed + 8);
      let r, g, b;
      const w = smoothstep(HALF_W + 0.35, HALF_W - 0.45, d + (nB - 0.5) * 0.5);
      // interior (fuera de pista)
      let ir = g0[0] + (g1[0] - g0[0]) * nA, ig = g0[1] + (g1[1] - g0[1]) * nA, ib = g0[2] + (g1[2] - g0[2]) * nA;
      const hl = Math.min(1, Math.max(0, hgt * 0.22)) * 0.7 + nB * 0.2;
      ir += (g2[0] - ir) * hl; ig += (g2[1] - ig) * hl; ib += (g2[2] - ib) * hl;
      if (w > 0) {
        const nT = fbm(x * 0.2 + 40, z * 0.2, seed + 13, 2);
        let tr = t0[0] + (t1[0] - t0[0]) * nT, tg = t0[1] + (t1[1] - t0[1]) * nT, tb = t0[2] + (t1[2] - t0[2]) * nT;
        // roderas
        const s = t * L;
        let rut = 0;
        for (let k = 0; k < 4; k++) {
          const lane = (k - 1.5) * 2.1 + (noise2(s * 0.06, k * 9.7, seed) - 0.5) * 2.2;
          const dd = lat - lane; rut += Math.exp(-dd * dd / 0.09);
        }
        const dark = 1 - Math.min(1, rut) * 0.09 - smoothstep(HALF_W - 1.4, HALF_W, d) * 0.12;
        tr *= dark; tg *= dark; tb *= dark;
        // línea de meta ajedrezada
        let along = t * L; if (along > L / 2) along -= L;
        if (Math.abs(along) < 1.2 && d < HALF_W - 0.1) {
          const c = ((Math.floor((lat + 20) / 0.8) + Math.floor((along + 20) / 0.8)) & 1) ? 235 : 25;
          tr = tr * 0.15 + c * 0.85; tg = tg * 0.15 + c * 0.85; tb = tb * 0.15 + c * 0.85;
        }
        r = ir + (tr - ir) * w; g = ig + (tg - ig) * w; b = ib + (tb - ib) * w;
      } else { r = ir; g = ig; b = ib; }
      for (let k = 0; k < pud.length; k++) {
        const dp = Math.hypot(x - pud[k][0], z - pud[k][1]);
        if (dp < pud[k][2] + 1.9) { const m = smoothstep(pud[k][2] + 1.9, pud[k][2] * 0.95, dp + (nB - 0.5) * 1.2) * 0.9; r += (wet[0] - r) * m; g += (wet[1] - g) * m; b += (wet[2] - b) * m; }
      }
      const gr = detT ? (0.45 + 0.55 * (w > 0 ? detailAt(detF, x, z) * (1 - w) + detailAt(detT, x, z) * w : detailAt(detF, x, z))) * (0.96 + grain * 0.08) : 0.86 + grain * 0.22 + (nB - 0.5) * 0.08;
      const o = (py * TW + px) * 4;
      data[o] = r * gr; data[o + 1] = g * gr; data[o + 2] = b * gr; data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}
function canvasTexture(cv) { const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return tex; }

function makeBumpTexture() {
  const S = 256; const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    // ruido teselable
    const u = x / S, v = y / S;
    let n = 0, a = 0.5, f = 8;
    for (let o = 0; o < 4; o++) {
      const fx = u * f, fy = v * f; const ix = Math.floor(fx), iy = Math.floor(fy); const tx = fx - ix, ty = fy - iy;
      const h = (i, j) => { const q = Math.sin(((i % f) + f) % f * 127.1 + ((j % f) + f) % f * 311.7 + o * 74.7) * 43758.5453; return q - Math.floor(q); };
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      n += a * (h(ix, iy) * (1 - sx) * (1 - sy) + h(ix + 1, iy) * sx * (1 - sy) + h(ix, iy + 1) * (1 - sx) * sy + h(ix + 1, iy + 1) * sx * sy);
      a *= 0.5; f *= 2;
    }
    const c = n * 255; const o = (y * S + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = c; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(36, 22);
  return tex;
}

function skyTexture(top, bottom) {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256;
  const ctx = cv.getContext('2d'); const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#' + top.toString(16).padStart(6, '0')); g.addColorStop(1, '#' + bottom.toString(16).padStart(6, '0'));
  ctx.fillStyle = g; ctx.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function rippleTexture() {
  const S = 256; const cv = document.createElement('canvas'); cv.width = cv.height = S; const ctx = cv.getContext('2d'); const img = ctx.createImageData(S, S);
  const hgt = (x, y) => { let v = 0; for (let k = 1; k <= 4; k++) v += Math.sin((x * k * 2 + y * (5 - k)) / S * Math.PI * 2 + k * 1.7) * Math.cos((y * k * 3 - x * k) / S * Math.PI * 2 + k) / k; return v; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1); const o = (y * S + x) * 4;
    img.data[o] = 128 + dx * 420; img.data[o + 1] = 128 + dy * 420; img.data[o + 2] = 255; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function stripeTexture() {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 16;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f2f2f2'; ctx.fillRect(0, 0, 64, 16); ctx.fillStyle = '#d0181c'; ctx.fillRect(0, 0, 32, 16);
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, 12, 64, 4);
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function crowdTexture(seed, night) {
  const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 256;
  const ctx = cv.getContext('2d'); const r = rng(seed);
  ctx.fillStyle = night ? '#1c1e28' : '#4a4e58'; ctx.fillRect(0, 0, 2048, 256);
  const cols = ['#e04040', '#3a78e0', '#f0d040', '#f4f4f4', '#30a860', '#e08030', '#b040c0', '#202428', '#f0b8a0', '#60c8e8'];
  for (let row = 0; row < 16; row++) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, row * 16 + 13, 2048, 3);
    for (let c = 0; c < 256; c++) {
      if (r() < 0.12) continue;
      const x = c * 8 + r() * 2, y = row * 16 + 3 + r() * 2;
      ctx.fillStyle = cols[Math.floor(r() * cols.length)]; ctx.fillRect(x, y + 4, 6, 7);
      ctx.fillStyle = ['#f0c8a8', '#c89070', '#8a5a40', '#f4d8c0'][Math.floor(r() * 4)]; ctx.fillRect(x + 1, y, 4, 4);
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function bannerTexture(seed) {
  const cv = document.createElement('canvas'); cv.width = 4096; cv.height = 64;
  const ctx = cv.getContext('2d'); const r = rng(seed);
  const names = ['TURBO BARRO', 'NITRO+', 'FURIA 4x4', 'RUEDAS TITÁN', 'ACEITES PUMA', 'GRAN PREMIO DEL POLVO', 'TALLERES RAYO', 'MOTOR CLUB', 'AMORTIGUADORES OSO', 'RADIO DERRAPE', 'IMAGENIERO.COM', 'IMAGENIERO'];
  const bg = ['#1a3a8a', '#b01818', '#f0c020', '#101418', '#f4f4f4', '#187838'];
  let x = 0;
  while (x < 4096) {
    const n = names[Math.floor(r() * names.length)]; const b = bg[Math.floor(r() * bg.length)];
    ctx.font = 'bold 40px Arial, sans-serif'; const w = ctx.measureText(n).width + 80;
    ctx.fillStyle = b; ctx.fillRect(x, 0, w, 64);
    ctx.fillStyle = (b === '#f0c020' || b === '#f4f4f4') ? '#101418' : '#ffffff'; ctx.textBaseline = 'middle'; ctx.fillText(n, x + 40, 34);
    x += w + 4;
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function textTexture(text, bg, fg) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 96;
  const ctx = cv.getContext('2d'); ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, 96);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) { ctx.fillStyle = (i + j) & 1 ? '#111' : '#eee'; ctx.fillRect(i * 12, j * 24, 12, 24); ctx.fillRect(1024 - 144 + i * 12, j * 24, 12, 24); }
  ctx.fillStyle = fg; ctx.font = 'bold 72px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 512, 52);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// geometría con color por vértice
function colored(geo, hex) {
  const c = new THREE.Color(hex); const n = geo.attributes.position.count; const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); return g;
}

function decorGeometries() {
  const G = {};
  { // paca de paja
    G.bale = mergeGeometries([colored(new THREE.BoxGeometry(1.5, 0.8, 0.9).translate(0, 0.4, 0), 0xd8b450), colored(new THREE.BoxGeometry(1.52, 0.08, 0.92).translate(0, 0.3, 0), 0x9a7a30), colored(new THREE.BoxGeometry(1.52, 0.08, 0.92).translate(0, 0.55, 0), 0x9a7a30)]);
  }
  { // pila de neumáticos
    const parts = [];
    for (let i = 0; i < 3; i++) parts.push(colored(new THREE.TorusGeometry(0.42, 0.2, 8, 14).rotateX(Math.PI / 2).translate(0, 0.2 + i * 0.38, 0), i === 1 ? 0xe8e8e8 : 0x1c1c1e));
    G.tires = mergeGeometries(parts);
  }
  { // roca
    const g = new THREE.IcosahedronGeometry(1, 1); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 0.75 + noise2(p.getX(i) * 3 + 5, p.getY(i) * 3 + p.getZ(i) * 2, 3) * 0.5; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); }
    g.computeVertexNormals(); G.rock = colored(g, 0x8a8078);
  }
  { // cactus
    const parts = [colored(new THREE.CylinderGeometry(0.28, 0.32, 2.6, 8).translate(0, 1.3, 0), 0x3f8a3a), colored(new THREE.SphereGeometry(0.28, 8, 6).translate(0, 2.6, 0), 0x3f8a3a)];
    parts.push(colored(new THREE.CylinderGeometry(0.18, 0.18, 0.7, 6).rotateZ(Math.PI / 2).translate(0.5, 1.3, 0), 0x3a8034), colored(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 6).translate(0.85, 1.7, 0), 0x3a8034));
    parts.push(colored(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 6).rotateZ(Math.PI / 2).translate(-0.45, 1.7, 0), 0x3a8034), colored(new THREE.CylinderGeometry(0.16, 0.16, 0.7, 6).translate(-0.75, 2.0, 0), 0x3a8034));
    G.cactus = mergeGeometries(parts);
  }
  { // pino
    const parts = [colored(new THREE.CylinderGeometry(0.16, 0.22, 1, 6).translate(0, 0.5, 0), 0x5a3c22)];
    for (let i = 0; i < 3; i++) parts.push(colored(new THREE.ConeGeometry(1.2 - i * 0.3, 1.5, 9).translate(0, 1.5 + i * 0.95, 0), [0x2c6a34, 0x327a3a, 0x3a8a42][i]));
    G.pine = mergeGeometries(parts);
  }
  { // palmera
    const parts = [];
    for (let i = 0; i < 5; i++) parts.push(colored(new THREE.CylinderGeometry(0.16, 0.2, 0.8, 6).translate(i * i * 0.03, 0.4 + i * 0.75, 0), 0x8a6a40));
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; parts.push(colored(new THREE.ConeGeometry(0.34, 2.3, 4).scale(1, 1, 0.25).rotateZ(-Math.PI / 2 - 0.45).translate(1.0, 3.7, 0).rotateY(a).translate(0.48, 0, 0), 0x3a9a3a)); }
    G.palm = mergeGeometries(parts);
  }
  return G;
}

// lo que más tarda en calcularse se guarda para los últimos circuitos visitados
const geoCache = new Map(), texCache = new Map(); let envTex = null, bumpTex = null, rippleTex = null;
function cached(map, key, max, make) { let v = map.get(key); if (v) map.delete(key); else v = make(); map.set(key, v); while (map.size > max) map.delete(map.keys().next().value); return v; }

export function createWorld(def, renderer, quality = 2) {
  const th = def.theme;
  const base = cached(geoCache, def.id, 11, () => { const track = buildTrack(def); return { track, field: buildField(track) }; });
  const track = base.track, field = { ...base.field, height: base.field.height.slice() };   // copia: los meteoritos deforman el terreno
  const scene = new THREE.Scene();
  const disposables = [];
  const D = (o) => { disposables.push(o); return o; };
  scene.background = D(skyTexture(th.sky[0], th.sky[1]));
  if (!envTex) { const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
  scene.environment = envTex;
  scene.environmentIntensity = th.night ? 0.25 : 0.55;

  // y opcional: con puente, elige la capa (cubierta o suelo) según la altura de quien pregunta
  const heightAt = (x, z, y) => {
    const g = sampleField(field.height, field, x, z);
    if (y === undefined || !field.decks) return g;
    let best = g;
    for (const L of field.decks) { const d = sampleDeck(L, field, x, z); if (d > -500 && y >= d - 0.7 && d > best) best = d; }
    return best;
  };

  // --- terreno ---
  const W = field.W, H = field.H;
  const geo = D(new THREE.PlaneGeometry(WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0, W - 1, H - 1));
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, field.height[i]);
  geo.computeVertexNormals();
  const terrainMat = D(new THREE.MeshStandardMaterial({ map: D(canvasTexture(cached(texCache, def.id + quality, 4, () => makeTerrainTexture(track, base.field, quality)))), bumpMap: bumpTex || (bumpTex = makeBumpTexture()), bumpScale: 0.9, roughness: 0.95, metalness: 0 }));
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true; terrain.castShadow = quality >= 1;
  scene.add(terrain);
  // rodadas: capa transparente sobre el terreno donde se dibujan las huellas de las ruedas
  const RW = quality >= 2 ? 2048 : 1024, RH = Math.round(RW * (WORLD.z1 - WORLD.z0) / (WORLD.x1 - WORLD.x0));
  const rutCv = document.createElement('canvas'); rutCv.width = RW; rutCv.height = RH; const rutCtx = rutCv.getContext('2d');
  rutCtx.lineCap = 'round'; const dk = new THREE.Color(th.track[1]).multiplyScalar(th.night ? 0.3 : 0.42), snowy = th.name === 'Copa de Invierno';
  rutCtx.strokeStyle = `rgb(${Math.round(dk.r * 255)},${Math.round(dk.g * 255)},${Math.round(dk.b * 255)})`; const rutA = snowy ? 0.06 : th.name === 'Estadio de la Bahía' ? 0.04 : 0.05; rutCtx.lineWidth = Math.max(1.2, RW / (WORLD.x1 - WORLD.x0) * 0.38);
  const rutTex = D(new THREE.CanvasTexture(rutCv)); rutTex.anisotropy = 4;
  const rutMesh = new THREE.Mesh(geo, D(new THREE.MeshBasicMaterial({ map: rutTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  rutMesh.renderOrder = 1; scene.add(rutMesh);
  let rutDirty = 0;
  const kx = RW / (WORLD.x1 - WORLD.x0), kz = RH / (WORLD.z1 - WORLD.z0);
  const mark = (x1, z1, x2, z2) => { const dd = Math.abs(sampleField(field.dist, field, x2, z2)); rutCtx.globalAlpha = rutA * (dd < HALF_W ? 1 : dd < HALF_W + 1.5 ? 0.6 : 0.3); rutCtx.beginPath(); rutCtx.moveTo((x1 - WORLD.x0) * kx, (z1 - WORLD.z0) * kz); rutCtx.lineTo((x2 - WORLD.x0) * kx, (z2 - WORLD.z0) * kz); rutCtx.stroke(); rutDirty = 1; };

  // --- exterior ---
  const outMat = D(new THREE.MeshStandardMaterial({ color: th.night ? 0x14161c : 0x5a5c62, roughness: 1 }));
  for (const [cx, cz, sw, sd] of [[0, WORLD.z0 - 300, 1200, 600], [0, WORLD.z1 + 300, 1200, 600], [WORLD.x0 - 300, 0, 600, WORLD.z1 - WORLD.z0], [WORLD.x1 + 300, 0, 600, WORLD.z1 - WORLD.z0]]) {
    const out = new THREE.Mesh(D(new THREE.PlaneGeometry(sw, sd)), outMat); out.rotation.x = -Math.PI / 2; out.position.set(cx, -0.3, cz); out.receiveShadow = true; scene.add(out);
  }

  // --- vallas rojas y blancas siguiendo la pista ---
  const stripe = D(stripeTexture());
  const wallMat = D(new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.55, side: THREE.DoubleSide }));
  const wallGeos = [];
  const WOFF = HALF_W + 0.5, WH = 0.85, WT = 0.16;
  const wallRibbon = (seg) => {
    const P = [], UV = [], I = [];
    let len = 0;
    for (let k = 0; k < seg.length; k++) {
      const s = seg[k]; if (k) len += Math.hypot(s.x - seg[k - 1].x, s.z - seg[k - 1].z);
      const u = len / 3.2;
      const ox = s.nx * WT, oz = s.nz * WT;
      P.push(s.x - ox, s.y - 0.4, s.z - oz, s.x - ox, s.y + WH, s.z - oz, s.x + ox, s.y + WH, s.z + oz, s.x + ox, s.y - 0.4, s.z + oz);
      UV.push(u, 0, u, 0.9, u, 0.9, u, 0);
      if (k) { const a = (k - 1) * 4, b = k * 4; for (let q = 0; q < 3; q++) I.push(a + q, b + q, a + q + 1, a + q + 1, b + q, b + q + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
    return g;
  };
  for (const side of [-1, 1]) {
    let seg = [];
    const flush = () => { if (seg.length > 2) wallGeos.push(wallRibbon(seg)); seg = []; };
    for (let i = 0; i <= track.N; i++) {
      const k = i % track.N;
      const nx = -track.tz[k] * side, nz = track.tx[k] * side;
      const x = track.sx[k] + nx * WOFF, z = track.sz[k] + nz * WOFF;
      if ((track.isDeck && track.isDeck[k]) || (track.gap && track.gap[k])) { flush(); continue; }
      if (Math.abs(sampleField(field.dist, field, x, z)) < WOFF - 0.3) { flush(); continue; }
      seg.push({ x, z, y: heightAt(x, z), nx, nz });
    }
    flush();
  }
  // --- puente: cubierta de tablones, terraplén en las rampas, losa y pilares sobre la pista de debajo ---
  for (const piece of track.decks) {
    const { ia, ib, slab } = piece; const N = track.N;
    const lat = (k, l) => ({ x: track.sx[k] - track.tz[k] * l, z: track.sz[k] + track.tx[k] * l });
    const dkAt = (k) => track.deckProfile(k / N) + 0.02;
    const rings = [];
    for (let k = ia; k <= ib; k++) {
      const a = lat(k, -DECK_W), b = lat(k, DECK_W), top = dkAt(k);
      const ga = heightAt(a.x, a.z), gb = heightAt(b.x, b.z);
      const bot = slab[k] ? top - 0.65 : Math.min(ga, gb, top) - 0.35;
      rings.push({ a, b, top, bot, slab: slab[k] });
    }
    const buckets = { top: [], wood: [], dirt: [] };
    const tri = (arr, p0, p1, p2, uv0, uv1, uv2) => { arr.push({ p: [p0, p1, p2], uv: [uv0, uv1, uv2] }); };
    const quad = (arr, p0, p1, p2, p3, uvs) => { tri(arr, p0, p1, p2, uvs[0], uvs[1], uvs[2]); tri(arr, p0, p2, p3, uvs[0], uvs[2], uvs[3]); };
    let run = 0;
    for (let q = 0; q + 1 < rings.length; q++) {
      const r0 = rings[q], r1 = rings[q + 1]; const l0 = run / 6, l1 = (run + track.step) / 6; run += track.step;
      const V = (r, side, y) => { const c = side < 0 ? r.a : r.b; return [c.x, y, c.z]; };
      quad(buckets.top, V(r0, -1, r0.top), V(r0, 1, r0.top), V(r1, 1, r1.top), V(r1, -1, r1.top), [[0, l0], [1, l0], [1, l1], [0, l1]]);
      const wood = r0.slab || r1.slab, arr = wood ? buckets.wood : buckets.dirt; const z0 = [0, 0];
      quad(arr, V(r0, -1, r0.top), V(r1, -1, r1.top), V(r1, -1, r1.bot), V(r0, -1, r0.bot), [z0, z0, z0, z0]);
      quad(arr, V(r0, 1, r0.top), V(r0, 1, r0.bot), V(r1, 1, r1.bot), V(r1, 1, r1.top), [z0, z0, z0, z0]);
      if (wood) quad(buckets.wood, V(r0, -1, r0.bot), V(r1, -1, r1.bot), V(r1, 1, r1.bot), V(r0, 1, r0.bot), [z0, z0, z0, z0]);
    }
    // cierre de los extremos
    const cap = (r, arr) => quad(arr, [r.a.x, r.top, r.a.z], [r.b.x, r.top, r.b.z], [r.b.x, r.bot, r.b.z], [r.a.x, r.bot, r.a.z], [[0, 0], [0, 0], [0, 0], [0, 0]]);
    cap(rings[0], rings[0].slab ? buckets.wood : buckets.dirt); cap(rings[rings.length - 1], rings[rings.length - 1].slab ? buckets.wood : buckets.dirt);
    const toGeo = (list) => {
      const P = [], UV = []; for (const t of list) for (let i = 0; i < 3; i++) { P.push(...t.p[i]); UV.push(...t.uv[i]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.computeVertexNormals(); return g;
    };
    const plank = (() => {
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const c = cv.getContext('2d');
      for (let i = 0; i < 8; i++) {
        const y0 = i * 32, sh = 0.78 + noise2(i * 3.1, 7, 5) * 0.4;
        c.fillStyle = `rgb(${Math.round(132 * sh)},${Math.round(92 * sh)},${Math.round(54 * sh)})`; c.fillRect(0, y0, 128, 32);
        for (let g = 0; g < 14; g++) { c.strokeStyle = `rgba(40,24,10,${0.08 + noise2(g, i, 9) * 0.12})`; c.lineWidth = 1; const gx = 4 + noise2(g * 1.7, i, 3) * 120; c.beginPath(); c.moveTo(gx, y0 + 1); c.lineTo(gx + (noise2(g, i, 4) - 0.5) * 8, y0 + 31); c.stroke(); }
        c.fillStyle = 'rgba(20,10,4,0.85)'; c.fillRect(0, y0, 128, 2);
        c.fillStyle = 'rgba(30,20,10,0.8)'; c.fillRect(6, y0 + 15, 3, 3); c.fillRect(119, y0 + 15, 3, 3);
      }
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(3, 0, 3, 256); c.fillRect(122, 0, 3, 256);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return D(t);
    })();
    const topMesh = new THREE.Mesh(D(toGeo(buckets.top)), D(new THREE.MeshStandardMaterial({ map: plank, roughness: 0.9, side: THREE.DoubleSide }))); topMesh.receiveShadow = true; topMesh.castShadow = true; scene.add(topMesh);
    const woodMesh = new THREE.Mesh(D(toGeo(buckets.wood)), D(new THREE.MeshStandardMaterial({ color: 0x5a3c20, roughness: 0.95, side: THREE.DoubleSide }))); woodMesh.receiveShadow = true; woodMesh.castShadow = true; scene.add(woodMesh);
    const dirtMesh = new THREE.Mesh(D(toGeo(buckets.dirt)), D(new THREE.MeshStandardMaterial({ color: th.track[1], roughness: 1, side: THREE.DoubleSide }))); dirtMesh.receiveShadow = true; scene.add(dirtMesh);
    // pilares bajo la losa (salvo donde pasa la pista de abajo)
    const posts = [];
    for (let k = ia; k <= ib; k += 6) {
      if (!slab[k]) continue;
      for (const side of [-1, 1]) {
        const c = lat(k, side * (DECK_W - 0.7)); const top = dkAt(k) - 0.6; const gy = heightAt(c.x, c.z) - 0.3;
        let near = Infinity; for (let j = 0; j < N; j++) { if (j >= ia - 30 && j <= ib + 30) continue; const d = Math.hypot(c.x - track.sx[j], c.z - track.sz[j]); if (d < near) near = d; }
        if (near < HALF_W + 1.2) continue;
        const g = new THREE.CylinderGeometry(0.38, 0.5, top - gy, 8); g.translate(c.x, (top + gy) / 2, c.z); posts.push(g);
      }
    }
    if (posts.length) { const pm = new THREE.Mesh(D(mergeGeometries(posts)), D(new THREE.MeshStandardMaterial({ color: 0x4a3018, roughness: 1 }))); pm.castShadow = true; pm.receiveShadow = true; scene.add(pm); }
    // vallas sobre la cubierta (las piezas abiertas no llevan: puedes caerte)
    for (const side of piece.open ? [] : [-1, 1]) {
      const seg = [];
      for (let k = ia; k <= ib; k++) { const nx = -track.tz[k] * side, nz = track.tx[k] * side; seg.push({ x: track.sx[k] + nx * WOFF, z: track.sz[k] + nz * WOFF, y: dkAt(k), nx, nz }); }
      if (seg.length > 2) wallGeos.push(wallRibbon(seg));
    }
  }
  if (wallGeos.length) {
    const walls = new THREE.Mesh(D(mergeGeometries(wallGeos)), wallMat); walls.castShadow = true; walls.receiveShadow = true; scene.add(walls);
  }

  // --- muro del estadio con publicidad + gradas ---
  const banner = D(bannerTexture(def.seed + 100));
  const bannerMat = D(new THREE.MeshStandardMaterial({ map: banner, roughness: 0.6 }));
  const concrete = D(new THREE.MeshStandardMaterial({ color: th.night ? 0x3a3e4a : 0x8a8d94, roughness: 0.9 }));
  const AX = ARENA.x, AZ = ARENA.z, MH = 2.2;
  const addWall = (x, z, len, rotY, flip) => {
    const g = D(new THREE.PlaneGeometry(len, MH)); const uv = g.attributes.uv; const rep = len / 130;
    const off = Math.abs(x * 0.013 + z * 0.021) % 1;
    for (let i = 0; i < uv.count; i++) uv.setX(i, off + uv.getX(i) * rep);
    const m = new THREE.Mesh(g, bannerMat); m.position.set(x, MH / 2 - 0.1, z); m.rotation.y = rotY; m.receiveShadow = true; scene.add(m);
    const top = new THREE.Mesh(D(new THREE.BoxGeometry(len, 0.25, 1.2)), concrete); top.position.set(x, MH, z); top.rotation.y = rotY; top.translateZ(-0.5); top.castShadow = true; scene.add(top);
  };
  banner.wrapS = THREE.RepeatWrapping;
  addWall(0, -AZ, AX * 2, 0); addWall(-AX, 0, AZ * 2, Math.PI / 2); addWall(AX, 0, AZ * 2, -Math.PI / 2);
  // muro frontal bajo (visto por detrás)
  const front = new THREE.Mesh(D(new THREE.BoxGeometry(AX * 2 + 2, 1.2, 0.8)), concrete); front.position.set(0, 0.4, AZ + 0.4); front.castShadow = true; scene.add(front);
  // gradas
  let crowd, photo = false;
  if (crowdImg) { crowd = D(new THREE.Texture(crowdImg)); crowd.needsUpdate = true; crowd.colorSpace = THREE.SRGBColorSpace; crowd.anisotropy = 8; crowd.wrapS = crowd.wrapT = THREE.RepeatWrapping; photo = true; }
  else { crowd = D(crowdTexture(def.seed + 7, th.night)); crowd.wrapS = THREE.RepeatWrapping; }
  const crowdMat = D(new THREE.MeshStandardMaterial({ map: crowd, roughness: 0.9, emissive: 0xffffff, emissiveMap: crowd, emissiveIntensity: photo ? (th.night ? 0.12 : 0) : (th.night ? 0.25 : 0.05), color: photo ? (th.night ? 0x59607a : 0x8c8c8c) : 0xffffff }));
  const addStand = (x, z, len, rotY) => {
    const depth = 20, rise = 13;
    const g = D(new THREE.PlaneGeometry(len, Math.hypot(depth, rise)));
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { if (photo) { uv.setX(i, uv.getX(i) * len / 70 + rotY * 0.37); uv.setY(i, uv.getY(i) * 2.2); } else uv.setX(i, uv.getX(i) * len / 80); }
    const m = new THREE.Mesh(g, crowdMat);
    const grp = new THREE.Group(); grp.position.set(x, MH, z); grp.rotation.y = rotY;
    m.rotation.x = -Math.atan2(depth, rise); m.position.set(0, rise / 2, -depth / 2 - 1.2); grp.add(m);
    const back = new THREE.Mesh(D(new THREE.BoxGeometry(len, 4, 1)), concrete); back.position.set(0, rise + 1.5, -depth - 1.5); grp.add(back);
    const roof = new THREE.Mesh(D(new THREE.BoxGeometry(len, 0.4, 8)), concrete); roof.position.set(0, rise + 3.6, -depth + 2); roof.rotation.x = 0.12; grp.add(roof);
    scene.add(grp);
  };
  addStand(0, -AZ, AX * 2, 0); addStand(-AX, 0, AZ * 2, Math.PI / 2); addStand(AX, 0, AZ * 2, -Math.PI / 2);
  // esquinas y torres de focos
  const lampMat = D(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d0, emissiveIntensity: th.night ? 6 : 0.6 }));
  const steel = D(new THREE.MeshStandardMaterial({ color: 0x555a66, roughness: 0.5, metalness: 0.6 }));
  for (const [cx, cz] of [[-AX - 6, -AZ - 6], [AX + 6, -AZ - 6], [-AX - 8, AZ - 4], [AX + 8, AZ - 4]]) {
    const pole = new THREE.Mesh(D(new THREE.CylinderGeometry(0.5, 0.8, 30, 8)), steel); pole.position.set(cx, 15, cz); scene.add(pole);
    const panel = new THREE.Mesh(D(new THREE.BoxGeometry(7, 4, 0.6)), steel); panel.position.set(cx, 31, cz); panel.lookAt(0, 0, 0); scene.add(panel);
    const lamps = new THREE.Mesh(D(new THREE.PlaneGeometry(6.4, 3.4)), lampMat); lamps.position.copy(panel.position); lamps.lookAt(0, 0, 0); lamps.translateZ(0.35); scene.add(lamps);
  }

  // --- charcas: contorno irregular, reflejos y ondas animadas ---
  const ripple = rippleTex || (rippleTex = rippleTexture());
  const waterMat = D(new THREE.MeshPhysicalMaterial({ color: th.water, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.82, normalMap: ripple, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 2.2, clearcoat: 1, clearcoatRoughness: 0.02 }));
  const puddles = [];
  (def.puddles || []).forEach((p, pi) => {
    const c = pointAt(track, p.at, p.lat || 0); const r = p.r || 3.2;
    const SEG = 44, P = [0, 0, 0], UV = [0.5, 0.5], I = [];
    for (let k = 0; k <= SEG; k++) {
      const a = k / SEG * Math.PI * 2; const rr = r * (0.84 + 0.2 * (noise2(Math.cos(a) * 1.3 + pi * 7.1, Math.sin(a) * 1.3 + 3, def.seed + 60) - 0.5) + 0.06 * Math.sin(a * 5 + pi));
      P.push(Math.cos(a) * rr, 0, Math.sin(a) * rr); UV.push(0.5 + Math.cos(a) * rr / 6, 0.5 + Math.sin(a) * rr / 6);
      if (k) I.push(0, k + 1, k);
    }
    const g = D(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, waterMat); m.position.set(c.x, heightAt(c.x, c.z) + 0.15, c.z); m.receiveShadow = true; scene.add(m);
    puddles.push({ x: c.x, z: c.z, r: r * 0.9 });
  });
  let rutT = 0;
  // hoyo de meteorito: hunde el terreno (con reborde) y lo tizna con el color de la tierra de este circuito
  const craters = [];
  const crater = (cx, cz, r, depth) => {
    const R = r * 1.45, i0 = Math.max(1, Math.floor((cx - R - WORLD.x0) / CELL)), i1 = Math.min(W - 2, Math.ceil((cx + R - WORLD.x0) / CELL)), j0 = Math.max(1, Math.floor((cz - R - WORLD.z0) / CELL)), j1 = Math.min(H - 2, Math.ceil((cz + R - WORLD.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(WORLD.x0 + i * CELL - cx, WORLD.z0 + j * CELL - cz) / r; if (d >= 1.45) continue;
      const bowl = d < 1 ? -depth * (1 - d * d) * (0.85 + 0.15 * Math.sin(i * 1.7 + j * 2.3)) : 0, rim = 0.3 * depth * Math.exp(-((d - 1.05) ** 2) / 0.03);
      const o = j * W + i; field.height[o] += bowl + rim; pos.setY(o, field.height[o]);
    }
    pos.needsUpdate = true; geo.computeVertexNormals();
    const px = (cx - WORLD.x0) * kx, pz = (cz - WORLD.z0) * kz, pr = r * 1.3 * kx; const g = rutCtx.createRadialGradient(px, pz, 0, px, pz, pr);
    const c0 = `${Math.round(dk.r * 150)},${Math.round(dk.g * 150)},${Math.round(dk.b * 150)}`;
    g.addColorStop(0, `rgba(${c0},.92)`); g.addColorStop(0.6, `rgba(${c0},.8)`); g.addColorStop(0.8, `rgba(${Math.round(dk.r * 255)},${Math.round(dk.g * 255)},${Math.round(dk.b * 255)},.55)`); g.addColorStop(1, `rgba(${c0},0)`);
    rutCtx.save(); rutCtx.globalAlpha = 1; rutCtx.fillStyle = g; rutCtx.beginPath(); rutCtx.arc(px, pz, pr, 0, 6.3); rutCtx.fill();
    rutCtx.strokeStyle = 'rgba(20,12,8,.5)'; rutCtx.lineWidth = Math.max(1, kx * 0.12); for (let q = 0; q < 9; q++) { const a = q * 0.7 + cx, l = pr * (0.75 + 0.3 * Math.sin(q * 5.1)); rutCtx.beginPath(); rutCtx.moveTo(px + Math.cos(a) * pr * 0.3, pz + Math.sin(a) * pr * 0.3); rutCtx.lineTo(px + Math.cos(a) * l, pz + Math.sin(a) * l); rutCtx.stroke(); }
    rutCtx.restore(); rutDirty = 1; craters.push({ x: cx, z: cz, r: r * 0.95, y: heightAt(cx, cz) + depth });
  };
  const update = (dt) => { rutT += dt; if (rutDirty && rutT > 0.15) { rutTex.needsUpdate = true; rutDirty = 0; rutT = 0; } ripple.offset.x += dt * 0.035; ripple.offset.y += dt * 0.022; };

  // --- arco de salida y banderines ---
  const flagCols = [0xd0181c, 0xf2f2f2, 0x1a5ad0, 0xf0c020];
  const postGeo = D(new THREE.CylinderGeometry(0.14, 0.14, 1, 8));
  const postMat = D(new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.4, metalness: 0.3 }));
  const flagMat = D(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }));
  const addGate = (t, withBanner) => {
    const c = pointAt(track, t, 0); const nx = -c.tz, nz = c.tx; const hgt = withBanner ? 5.2 : 4.2;
    const ends = [];
    for (const s of [-1, 1]) {
      const x = c.x + nx * s * (HALF_W + 0.9), z = c.z + nz * s * (HALF_W + 0.9); const y = heightAt(x, z);
      const post = new THREE.Mesh(postGeo, postMat); post.scale.y = hgt + 0.4; post.position.set(x, y + hgt / 2 - 0.2, z); post.castShadow = true; scene.add(post);
      ends.push(new THREE.Vector3(x, y + hgt, z));
    }
    if (withBanner) {
      const tex = D(textTexture('SALIDA', '#c01418', '#ffffff'));
      const b = new THREE.Mesh(D(new THREE.BoxGeometry(HALF_W * 2 + 1.8, 1.1, 0.12)), [postMat, postMat, postMat, postMat, D(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })), D(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }))]);
      b.position.copy(ends[0]).add(ends[1]).multiplyScalar(0.5); b.position.y -= 0.4; b.rotation.y = Math.atan2(c.tx, c.tz); b.castShadow = true; scene.add(b);
    } else {
      const n = 13; const parts = [];
      for (let i = 0; i < n; i++) {
        const u0 = i / n, u1 = (i + 1) / n; const sag = (u) => -Math.sin(u * Math.PI) * 0.7;
        const a = ends[0].clone().lerp(ends[1], u0); a.y += sag(u0); const b = ends[0].clone().lerp(ends[1], u1); b.y += sag(u1);
        const m = a.clone().lerp(b, 0.5); m.y -= 0.85;
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, m.x, m.y, m.z], 3)); g.computeVertexNormals();
        parts.push(colored(g, flagCols[i % flagCols.length]));
      }
      const fm = new THREE.Mesh(D(mergeGeometries(parts)), flagMat); fm.castShadow = true; scene.add(fm);
    }
  };
  addGate(0.004, true);
  for (const t of (def.flags || [0.25, 0.5, 0.75])) addGate(t, false);

  // --- decoración instanciada ---
  const G = decorGeometries(); Object.values(G).forEach(D);
  const decoMat = D(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }));
  const r = rng(def.seed * 977 + 13);
  const place = (geoKey, count, minS, maxS, nearTrack) => {
    const mesh = new THREE.InstancedMesh(G[geoKey], decoMat, count); let n = 0; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let tries = 0; tries < count * 30 && n < count; tries++) {
      const x = (r() * 2 - 1) * (AX - 2.5), z = (r() * 2 - 1) * (AZ - 2.5);
      const d = Math.abs(sampleField(field.dist, field, x, z));
      if (d < HALF_W + 1.8) continue; if (nearTrack && d > HALF_W + 4.5) continue;
      const s = minS + r() * (maxS - minS);
      e.set(0, r() * Math.PI * 2, 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(x, heightAt(x, z) - 0.05, z), q, new THREE.Vector3(s, s, s)); mesh.setMatrixAt(n++, m4);
    }
    mesh.count = n; mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
  };
  place('bale', 46, 0.9, 1.1, true); place('tires', 40, 0.9, 1.1, true); place('rock', 34, 0.4, 1.3, false);
  if (th.plant) place(th.plant, 26, 0.8, 1.3, false);

  // --- luces ---
  const hemi = new THREE.HemisphereLight(th.amb[0], th.amb[1], th.amb[2]); scene.add(hemi);
  const sun = new THREE.DirectionalLight(th.sun, th.sunI);
  const sd = new THREE.Vector3(...th.sunDir).normalize();
  sun.position.copy(sd).multiplyScalar(120); sun.target.position.set(0, 0, 0); scene.add(sun.target);
  const setQuality = (q) => { const S = q >= 2 ? 4096 : 2048; terrain.castShadow = sun.castShadow = q >= 1; if (sun.shadow.mapSize.x !== S) { sun.shadow.mapSize.set(S, S); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } };
  setQuality(quality);
  {
    const c = sun.shadow.camera; c.left = -80; c.right = 80; c.top = 62; c.bottom = -62; c.near = 20; c.far = 260; sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.35;
  }
  scene.add(sun);

  function dispose() {
    scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    for (const d of disposables) d.dispose && d.dispose();
  }
  // clima: 0 = sol, 1 = tormenta (oscurece, moja el suelo); flash = destello de relámpago
  let weather = 0;
  const setWeather = (k, flash = 0) => {
    weather = k;
    sun.intensity = th.sunI * (1 - 0.7 * k) + flash * 3.5; hemi.intensity = th.amb[2] * (1 - 0.3 * k) + flash * 1.6;
    scene.environmentIntensity = (th.night ? 0.25 : 0.55) * (1 - 0.45 * k) + flash * 0.7;
    if ('backgroundIntensity' in scene) scene.backgroundIntensity = 1 - 0.5 * k + flash * 0.5;
    if (k > 0.01) { if (!scene.fog) scene.fog = new THREE.Fog(0x7b8794, 90, 700); scene.fog.near = 90; scene.fog.far = 700 - 330 * k; scene.fog.color.setHex(th.night ? 0x10141c : 0x7b8794); } else scene.fog = null;
    terrainMat.color.setScalar(1 - 0.3 * k); terrainMat.roughness = 0.95 - 0.32 * k;
  };
  const setHaze = (k, hex) => { if (k <= 0.01) return; if (!scene.fog) scene.fog = new THREE.Fog(hex, 90, 700); scene.fog.color.setHex(hex); scene.fog.near = 80 - 45 * k; scene.fog.far = 700 - 440 * k; };
  return { scene, track, field, heightAt, puddles, craters, crater, def, dispose, update, setQuality, setWeather, setHaze, mark, get weather() { return weather; } };
}

// Cámara fija que encuadra todo el estadio
export function fitCamera(camera, aspect) {
  camera.aspect = aspect; camera.fov = 30; camera.updateProjectionMatrix();
  const elev = 56 * Math.PI / 180;
  const dir = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev));
  const target = new THREE.Vector3(0, 0, 1.5);
  const corners = [];
  for (const x of [-ARENA.x - 1, ARENA.x + 1]) for (const z of [-ARENA.z - 3, ARENA.z + 1]) for (const y of [0, 3]) corners.push(new THREE.Vector3(x, y, z));
  const v = new THREE.Vector3();
  let dist = 200;
  for (let pass = 0; pass < 5; pass++) {
    let lo = 40, hi = 600;
    for (let it = 0; it < 30; it++) {
      const mid = (lo + hi) / 2;
      camera.position.copy(target).addScaledVector(dir, mid); camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      let ok = true;
      for (const c of corners) { v.copy(c).project(camera); if (Math.abs(v.x) > 0.99 || v.y > 0.9 || v.y < -0.985) { ok = false; break; } }
      if (ok) hi = mid; else lo = mid;
    }
    dist = hi;
    camera.position.copy(target).addScaledVector(dir, dist); camera.lookAt(target); camera.updateMatrixWorld();
    let y0 = 9, y1 = -9; for (const c of corners) { v.copy(c).project(camera); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const off = (y0 + y1) / 2 - (-0.0425);
    target.z -= off * dist * Math.tan(camera.fov * Math.PI / 360) / Math.sin(elev);
  }
  camera.position.copy(target).addScaledVector(dir, dist); camera.lookAt(target);
  camera.near = 10; camera.far = 1200; camera.updateProjectionMatrix();
}
