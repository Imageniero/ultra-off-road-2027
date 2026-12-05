// Geometría de circuito: spline cerrada, muestreo, campo de distancias y mapa de alturas.
// Sin dependencias (se usa también desde herramientas de node).

export const HALF_W = 5.2;       // semiancho de pista
export const WALL = HALF_W + 0.5; // límite lateral duro
export const CELL = 0.5;          // tamaño de celda del mapa de alturas
export const WORLD = { x0: -72, x1: 72, z0: -44, z1: 44 }; // extensión del terreno
export const ARENA = { x: 67, z: 39.5 };              // muro exterior del estadio

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ruido de valor 2D determinista
function hash(ix, iz, seed) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function noise2(x, z, seed = 1) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed), c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
export function fbm(x, z, seed = 1, oct = 4) {
  let v = 0, amp = 0.5, f = 1, tot = 0;
  for (let i = 0; i < oct; i++) { v += noise2(x * f, z * f, seed + i * 17) * amp; tot += amp; amp *= 0.5; f *= 2.03; }
  return v / tot;
}

export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  // muestreo denso
  const dense = [];
  const SUB = 40;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < SUB; j++) {
      const t = j / SUB;
      dense.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  // rotar para que el origen sea el punto medio del primer tramo
  const rot = Math.floor(SUB / 2);
  const d2 = dense.slice(rot).concat(dense.slice(0, rot));
  // longitud de arco
  const cum = [0];
  for (let i = 0; i < d2.length; i++) {
    const a = d2[i], b = d2[(i + 1) % d2.length];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[d2.length];
  const N = Math.round(length / 0.75);
  const sx = new Float32Array(N), sz = new Float32Array(N), tx = new Float32Array(N), tz = new Float32Array(N), curv = new Float32Array(N);
  let k = 0;
  for (let i = 0; i < N; i++) {
    const target = (i / N) * length;
    while (cum[k + 1] < target) k++;
    const a = d2[k % d2.length], b = d2[(k + 1) % d2.length];
    const f = (target - cum[k]) / (cum[k + 1] - cum[k] || 1);
    sx[i] = a[0] + (b[0] - a[0]) * f; sz[i] = a[1] + (b[1] - a[1]) * f;
  }
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N;
    let dx = sx[b] - sx[a], dz = sz[b] - sz[a];
    const l = Math.hypot(dx, dz) || 1;
    tx[i] = dx / l; tz[i] = dz / l;
  }
  for (let i = 0; i < N; i++) {
    const a = (i - 3 + N) % N, b = (i + 3) % N;
    const cross = tx[a] * tz[b] - tz[a] * tx[b];
    const dot = tx[a] * tx[b] + tz[a] * tz[b];
    curv[i] = Math.atan2(cross, dot) / (6 * length / N); // rad por unidad
  }
  const track = { def, N, length, sx, sz, tx, tz, curv, step: length / N };
  track.profile = makeProfile(track);
  makeBridge(track);
  return track;
}

// Puente: un tramo de la pista va por encima del resto (cruce a dos niveles).
// El terreno solo guarda una altura por celda, así que la cubierta es una capa aparte (field.deck)
// y cada coche elige capa según su altura (heightAt(x, z, y)).
export const DECK_W = WALL + 0.3;   // semiancho de la cubierta (incluye la valla)
function makeBridge(track) {
  const feats = (track.def.features || []).filter((q) => q.type === 'bridge');
  track.bridge = null; track.isDeck = null; track.decks = []; track.open = null; track.gap = null;
  const { N, length: L } = track;
  track.gap = new Uint8Array(N);
  for (const [ga, gb] of (track.def.gaps || [])) for (let i = Math.floor(ga * N); i <= Math.ceil(gb * N); i++) track.gap[i % N] = 1;
  if (!feats.length) { track.level = () => 0; return; }
  const LIP_LEN = 4.5;
  track.decks = feats.map((f) => ({ f, ia: Math.floor(f.at * N), ib: Math.min(N - 1, Math.ceil(f.to * N)), H: f.h || 3.4, up: f.up === undefined ? 22 : f.up, down: f.down === undefined ? 22 : f.down, lip: f.lip || 0, open: !!f.open }));
  track.deckProfile = (t) => {
    for (const d of track.decks) {
      const f = d.f, ds = t * L - f.at * L, len = (f.to - f.at) * L;
      if (ds < -1e-6 || ds > len + 1e-6) continue;
      let h = d.H * (d.up > 0 ? smoothstep(0, d.up, ds) : 1) * (d.down > 0 ? 1 - smoothstep(len - d.down, len, ds) : 1);
      if (d.lip && ds > len - LIP_LEN) h += d.lip * (ds - (len - LIP_LEN)) / LIP_LEN;
      return h;
    }
    return 0;
  };
  track.isDeck = new Uint8Array(N); track.open = new Uint8Array(N);
  for (const d of track.decks) for (let i = d.ia; i <= d.ib; i++) { track.isDeck[i] = 1; if (d.open) track.open[i] = 1; }
  for (let i = 0; i < N; i++) if (track.gap[i]) track.open[i] = 1;
  // nivel de la pista en cada muestra: altura de la cubierta, 0 a ras de suelo, -1 en un hueco (no hay pista)
  track.level = (i) => (track.gap[i] ? -1 : track.isDeck[i] ? track.deckProfile(i / N) : 0);
  // tramos con "losa" (hay pista debajo): muestras cercanas a otra pista que no es su propio vecindario
  for (const d of track.decks) {
    const slab = new Uint8Array(N), { ia, ib } = d;
    for (let i = ia; i <= ib; i++) {
      let m = Infinity;
      for (let j = 0; j < N; j++) { if (j >= ia - 60 && j <= ib + 60) continue; const q = Math.hypot(track.sx[i] - track.sx[j], track.sz[i] - track.sz[j]); if (q < m) m = q; }
      if (m < HALF_W + 3.5) slab[i] = 1;
    }
    d.slab = new Uint8Array(N);
    for (let i = ia; i <= ib; i++) if (slab[i]) for (let o = -9; o <= 9; o++) { const k = i + o; if (k >= ia && k <= ib) d.slab[k] = 1; }
    // las piezas con salto o corte brusco también llevan losa en el borde
    if (d.lip || d.up === 0) for (let o = 0; o < 10; o++) { if (d.up === 0) d.slab[Math.min(N - 1, ia + o)] = 1; if (d.lip) d.slab[Math.max(0, ib - o)] = 1; }
  }
  track.bridge = track.decks[0];
}

// perfil de altura a lo largo de la pista (t en [0,1))
function makeProfile(track) {
  const feats = track.def.features || [];
  const L = track.length;
  return function (t) {
    let h = 0;
    const s = t * L;
    for (const f of feats) {
      if (f.type === 'bridge') continue;
      let ds = s - f.at * L;
      if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L;
      if (f.type === 'jump') {
        const len = f.len || 9, H = f.h || 1.5;
        if (ds > -len && ds <= 0) { const u = 1 + ds / len; h += H * u * u * (3 - 2 * u) * (0.6 + 0.4 * u); }
        else if (ds > 0 && ds < 1.6) { h += H * (1 - smoothstep(0, 1.6, ds)); }
      } else if (f.type === 'hill') {
        const len = f.len || 30, H = f.h || 2.5;
        if (Math.abs(ds) < len / 2) h += H * 0.5 * (1 + Math.cos(Math.PI * 2 * ds / len));
      } else if (f.type === 'whoops') {
        const len = f.len || 24, A = f.h || 0.4, wl = f.wl || 5.5;
        if (ds > 0 && ds < len) { const env = Math.min(1, ds / 3, (len - ds) / 3); h += A * env * (1 - Math.cos(Math.PI * 2 * ds / wl)); }
      } else if (f.type === 'plateau') {
        // tramo elevado: rampa de subida y, al final, cortado (salto al vacío) o rampa de bajada
        const len = (f.to - f.at) * L, H = f.h || 4, up = f.up || 16, down = f.drop ? 1.8 : (f.down || 16);
        if (ds > 0 && ds < len) h += H * smoothstep(0, up, ds) * (1 - smoothstep(len - down, len, ds));
      } else if (f.type === 'dip') {
        const len = f.len || 16, H = f.h || 1.0;
        if (Math.abs(ds) < len / 2) h -= H * 0.5 * (1 + Math.cos(Math.PI * 2 * ds / len));
      }
    }
    return h;
  };
}

// búsqueda de la muestra más cercana; hint = índice previo (búsqueda local) o -1 (global)
export function nearest(track, x, z, hint = -1, range = 25) {
  const { N, sx, sz } = track;
  let best = 0, bd = Infinity;
  if (hint < 0) {
    for (let i = 0; i < N; i++) { const dx = x - sx[i], dz = z - sz[i]; const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
  } else {
    for (let o = -range; o <= range; o++) {
      const i = ((hint + o) % N + N) % N;
      const dx = x - sx[i], dz = z - sz[i]; const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; }
    }
  }
  return best;
}

// posición relativa a la pista: índice, lateral con signo (derecha +), fracción continua
export function locate(track, x, z, hint = -1) {
  const i = nearest(track, x, z, hint);
  const dx = x - track.sx[i], dz = z - track.sz[i];
  const along = dx * track.tx[i] + dz * track.tz[i];
  const lat = dx * -track.tz[i] + dz * track.tx[i];
  return { i, lat, along };
}

// punto de la pista por fracción t y desplazamiento lateral
export function pointAt(track, t, lat = 0) {
  const f = ((t % 1) + 1) % 1 * track.N;
  const i = Math.floor(f) % track.N;
  return { x: track.sx[i] - track.tz[i] * lat, z: track.sz[i] + track.tx[i] * lat, tx: track.tx[i], tz: track.tz[i], i };
}

// Construye el mapa de alturas y el campo de distancias en una rejilla
export function buildField(track) {
  const def = track.def;
  const W = Math.round((WORLD.x1 - WORLD.x0) / CELL) + 1;
  const H = Math.round((WORLD.z1 - WORLD.z0) / CELL) + 1;
  const height = new Float32Array(W * H);
  const dist = new Float32Array(W * H);   // distancia lateral con signo
  const tpar = new Float32Array(W * H);   // fracción de pista
  const { N, sx, sz, tx, tz } = track;
  const amp = def.theme.hills ?? 2.5;
  const seed = def.seed || 7;
  // rejilla gruesa para acelerar la búsqueda de la muestra más cercana
  let prev = 0;
  for (let j = 0; j < H; j++) {
    const z = WORLD.z0 + j * CELL;
    for (let i = 0; i < W; i++) {
      const x = WORLD.x0 + i * CELL;
      // búsqueda: local desde la anterior, verificada con paso grueso global
      let best = prev, bd = Infinity;
      for (let k = 0; k < N; k += 4) { const dx = x - sx[k], dz = z - sz[k]; const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = k; } }
      for (let o = -4; o <= 4; o++) { const k = ((best + o) % N + N) % N; const dx = x - sx[k], dz = z - sz[k]; const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = k; } }
      prev = best;
      const dx = x - sx[best], dz = z - sz[best];
      const lat = dx * -tz[best] + dz * tx[best];
      const d = Math.sqrt(bd);
      const idx = j * W + i;
      dist[idx] = lat >= 0 ? d : -d;
      const along = dx * tx[best] + dz * tz[best];
      const t = ((best + along / track.step) / N + 1) % 1;
      tpar[idx] = t;
      const base = track.profile(t) * (1 - smoothstep(HALF_W + 0.6, HALF_W + 2.6, d));
      const berm = smoothstep(HALF_W - 0.8, HALF_W + 1.5, d) * 0.3;
      const far = smoothstep(HALF_W + 2, HALF_W + 9, d);
      const n1 = fbm(x * 0.07, z * 0.07, seed, 3);
      const n2 = fbm(x * 0.15, z * 0.15, seed + 50, 3);
      // montículos del interior, aplanados junto al muro del estadio
      const edge = 1 - smoothstep(ARENA.x - 7, ARENA.x - 1, Math.abs(x));
      const edgeZ = 1 - smoothstep(ARENA.z - 6, ARENA.z - 1, Math.abs(z));
      const mound = Math.max(0, n1 - 0.38) * amp * 2.2;
      const outer = far * (mound + n2 * 0.35) * edge * edgeZ;
      // micro-relieve dentro de la pista
      const micro = (fbm(x * 0.5, z * 0.5, seed + 9, 2) - 0.5) * 0.10 * (1 - smoothstep(HALF_W, HALF_W + 2, d));
      height[idx] = base + berm + outer + micro;
    }
  }
  // charcas: cubeta plana
  for (const p of (def.puddles || [])) {
    const c = pointAt(track, p.at, p.lat || 0);
    const r = p.r || 3.2;
    const hc = sampleField(height, { W, H }, c.x, c.z) - 0.25;
    const i0 = Math.floor((c.x - r * 1.3 - WORLD.x0) / CELL), i1 = Math.ceil((c.x + r * 1.3 - WORLD.x0) / CELL);
    const j0 = Math.floor((c.z - r * 1.3 - WORLD.z0) / CELL), j1 = Math.ceil((c.z + r * 1.3 - WORLD.z0) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = WORLD.x0 + i * CELL, z = WORLD.z0 + j * CELL;
      const k = 1 - smoothstep(r * 0.7, r * 1.25, Math.hypot(x - c.x, z - c.z));
      const o = j * W + i; height[o] += (hc - height[o]) * k;
    }
  }
  const decks = track.decks.length ? track.decks.map((d) => buildDeck(track, W, H, d)) : null;
  return { W, H, height, dist, tpar, decks };
}

// capa de la cubierta del puente: altura por celda, o -1000 si no hay cubierta
function buildDeck(track, W, H, piece) {
  const { sx, sz, tx, tz, N, step } = track; const { ia, ib } = piece;
  const deck = new Float32Array(W * H).fill(-1000);
  const bestD = new Float32Array(W * H).fill(1e9), bestK = new Int32Array(W * H).fill(-1);
  const R = DECK_W + 1.2;
  for (let k = ia; k <= ib; k++) {
    const i0 = Math.max(0, Math.floor((sx[k] - R - WORLD.x0) / CELL)), i1 = Math.min(W - 1, Math.ceil((sx[k] + R - WORLD.x0) / CELL));
    const j0 = Math.max(0, Math.floor((sz[k] - R - WORLD.z0) / CELL)), j1 = Math.min(H - 1, Math.ceil((sz[k] + R - WORLD.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = WORLD.x0 + i * CELL - sx[k], dz = WORLD.z0 + j * CELL - sz[k]; const d2 = dx * dx + dz * dz; const o = j * W + i;
      if (d2 < bestD[o]) { bestD[o] = d2; bestK[o] = k; }
    }
  }
  for (let o = 0; o < W * H; o++) {
    const k = bestK[o]; if (k < 0) continue;
    const x = WORLD.x0 + (o % W) * CELL, z = WORLD.z0 + Math.floor(o / W) * CELL;
    const dx = x - sx[k], dz = z - sz[k];
    const lat = dx * -tz[k] + dz * tx[k], along = dx * tx[k] + dz * tz[k];
    if (Math.abs(lat) > DECK_W) continue;
    if ((k === ia && along < -0.4) || (k === ib && along > 0.4)) continue;
    deck[o] = track.deckProfile((k + along / step) / N);
  }
  return deck;
}

// altura de la cubierta (media de las esquinas con cubierta) o -1000
export function sampleDeck(deck, field, x, z) {
  const fx = (x - WORLD.x0) / CELL, fz = (z - WORLD.z0) / CELL;
  let i = Math.floor(fx), j = Math.floor(fz);
  if (i < 0 || j < 0 || i > field.W - 2 || j > field.H - 2) return -1000;
  const u = fx - i, v = fz - j, o = j * field.W + i;
  const a = deck[o], b = deck[o + 1], c = deck[o + field.W], d = deck[o + field.W + 1];
  let sw = 0, sv = 0;
  if (a > -500) { const w = (1 - u) * (1 - v); sw += w; sv += w * a; }
  if (b > -500) { const w = u * (1 - v); sw += w; sv += w * b; }
  if (c > -500) { const w = (1 - u) * v; sw += w; sv += w * c; }
  if (d > -500) { const w = u * v; sw += w; sv += w * d; }
  return sw > 0.25 ? sv / sw : -1000;
}

export function sampleField(arr, field, x, z) {
  const fx = (x - WORLD.x0) / CELL, fz = (z - WORLD.z0) / CELL;
  let i = Math.floor(fx), j = Math.floor(fz);
  if (i < 0) i = 0; if (j < 0) j = 0; if (i > field.W - 2) i = field.W - 2; if (j > field.H - 2) j = field.H - 2;
  const u = Math.min(1, Math.max(0, fx - i)), v = Math.min(1, Math.max(0, fz - j));
  const o = j * field.W + i;
  const a = arr[o], b = arr[o + 1], c = arr[o + field.W], d = arr[o + field.W + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// validación: distancia mínima entre tramos no adyacentes
export function minSelfDistance(track) {
  const { N, sx, sz } = track;
  let min = Infinity;
  const gap = Math.round(40 / track.step);
  for (let i = 0; i < N; i += 2) for (let j = i + gap; j < N; j += 2) {
    if ((i + N - j) % N < gap) continue;
    const d = Math.hypot(sx[i] - sx[j], sz[i] - sz[j]);
    if (d < min) min = d;
  }
  return min;
}
