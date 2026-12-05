// Definición de temas y circuitos.

export const THEMES = {
  desierto: { name: 'Estadio Arizona', sky: [0x4f9fe6, 0xcfe6f7], ground: [0x9a6238, 0x7e4c2a, 0xb07848], track: [0xb8824e, 0x9c6a3c],
    sun: 0xfff1d6, sunDir: [-0.45, 1, 0.45], sunI: 3.2, amb: [0xcfe2ff, 0x8a5c38, 1.0], water: 0x2a6fd8, dust: 0xc9a074, hills: 2.4, plant: 'cactus' },
  bosque: { name: 'Arena del Pinar', sky: [0x5aa0e0, 0xd4e8f0], ground: [0x6a4a2c, 0x543820, 0x7c5a36], track: [0x8a6640, 0x705030],
    sun: 0xfff6e0, sunDir: [0.5, 1, 0.4], sunI: 3.0, amb: [0xc4e0ff, 0x5a4428, 1.0], water: 0x2f66c4, dust: 0x9a7a55, hills: 2.8, plant: 'pine' },
  nieve: { name: 'Copa de Invierno', sky: [0x8fb8e6, 0xeaf2fa], ground: [0xe6edf4, 0xd2dde8, 0xf8fbff], track: [0x8f7458, 0x765c44],
    sun: 0xffffff, sunDir: [-0.55, 0.9, 0.45], sunI: 2.7, amb: [0xdcebff, 0x9aa8b8, 1.15], water: 0x6fb4e8, dust: 0xf2f6fa, hills: 2.6, plant: 'pine', grip: 0.84 },
  canon: { name: 'Arcilla Roja', sky: [0x4a94e0, 0xf6dcc0], ground: [0x9c4424, 0x80341a, 0xb4582f], track: [0xc47a4c, 0xa8623a],
    sun: 0xffe9c8, sunDir: [0.4, 0.9, 0.5], sunI: 3.2, amb: [0xc8dcff, 0x8a4022, 0.95], water: 0x2a6fd8, dust: 0xd08a5c, hills: 3.0, plant: 'cactus' },
  playa: { name: 'Estadio de la Bahía', sky: [0x3fa8f0, 0xcdefff], ground: [0xd9c08a, 0xc8ac74, 0xe8d4a4], track: [0xb89460, 0x9e7c4c],
    sun: 0xfffbe8, sunDir: [-0.3, 1, 0.5], sunI: 3.3, amb: [0xcfeaff, 0xbfa870, 1.05], water: 0x18a8d0, dust: 0xeedfb5, hills: 2.0, plant: 'palm' },
  volcan: { name: 'Noche de Focos', night: true, sky: [0x05060f, 0x1a2140], ground: [0x7a5030, 0x624024, 0x8c6040], track: [0xa87848, 0x8c6238],
    sun: 0xdfe8ff, sunDir: [0.35, 1, 0.3], sunI: 2.3, amb: [0x6a7cc0, 0x3a2a20, 0.55], water: 0x2458c0, dust: 0xb09070, hills: 2.6, plant: 'cactus' },
  atardecer: { name: 'Ocaso', sky: [0x3b4f9a, 0xffa860], ground: [0x8c5a30, 0x744824, 0xa06c3c], track: [0xb07a48, 0x946238],
    sun: 0xffa860, sunDir: [-0.85, 0.5, 0.3], sunI: 3.3, amb: [0x90a8ff, 0x7a5030, 0.85], water: 0x3060c8, dust: 0xd8a070, hills: 2.6, plant: 'palm' },
  pantano: { name: 'Foso del Caimán', sky: [0x7a9aa8, 0xd0dcc8], ground: [0x4c3a26, 0x3c2d1c, 0x5c4830], track: [0x6e5438, 0x58422c],
    sun: 0xf4f0d8, sunDir: [0.3, 1, 0.45], sunI: 2.5, amb: [0xc8dcd0, 0x4a3c2a, 1.1], water: 0x3a7a8a, dust: 0x7a6a50, hills: 2.2, plant: 'pine', grip: 0.92 },
};

// Puntos [x,z] en sentido de marcha. El primer tramo (P0→P1) es la recta de salida.
export const TRACKS = [
  {
    id: 'dunas', name: 'Óvalo de las Dunas', theme: 'desierto', seed: 3,
    points: [[-30, 24], [30, 24], [50, 14], [52, -8], [40, -24], [10, -26], [-20, -18], [-42, -26], [-54, -10], [-50, 14]],
    features: [{ type: 'jump', at: 0.22, h: 1.3 }, { type: 'whoops', at: 0.46, len: 22 }, { type: 'hill', at: 0.74, len: 26, h: 2.2 }],
    puddles: [{ at: 0.6, lat: -1.5 }],
  },
  {
    id: 'pinar', name: 'Pinar Embarrado', theme: 'bosque', seed: 11,
    points: [[-36, 26], [20, 26], [46, 20], [54, 4], [46, -14], [30, -24], [14, -16], [8, 0], [-6, 5], [-16, -8], [-26, -24], [-44, -25], [-54, -10], [-52, 14]],
    features: [{ type: 'jump', at: 0.12, h: 1.4 }, { type: 'dip', at: 0.36, len: 14, h: 1.0 }, { type: 'whoops', at: 0.58, len: 26 }, { type: 'jump', at: 0.86, h: 1.2 }],
    puddles: [{ at: 0.3, lat: 1.5 }, { at: 0.7, lat: -2 }, { at: 0.47, lat: 0 }],
  },
  {
    id: 'ventisca', name: 'Paso de la Ventisca', theme: 'nieve', seed: 21,
    points: [[-40, 26], [36, 26], [52, 16], [53, -6], [44, -22], [28, -27], [14, -18], [12, -2], [0, 8], [-12, -2], [-14, -18], [-28, -27], [-44, -22], [-53, -6], [-53, 14]],
    features: [{ type: 'hill', at: 0.08, len: 24, h: 2.0 }, { type: 'jump', at: 0.3, h: 1.3 }, { type: 'whoops', at: 0.64, len: 20 }, { type: 'jump', at: 0.93, h: 1.1 }],
    puddles: [],
  },
  {
    id: 'canon', name: 'Garganta Roja', theme: 'canon', seed: 31,
    points: [[-44, 25], [0, 26], [38, 23], [54, 8], [50, -12], [34, -25], [14, -22], [4, -8], [-12, -2], [-30, -10], [-34, -24], [-48, -24], [-56, -8], [-55, 10]],
    features: [{ type: 'jump', at: 0.1, h: 1.6, len: 10 }, { type: 'hill', at: 0.33, len: 22, h: 2.4 }, { type: 'dip', at: 0.55, len: 16, h: 1.2 }, { type: 'whoops', at: 0.78, len: 18 }],
    puddles: [{ at: 0.44, lat: 0 }],
  },
  {
    id: 'bahia', name: 'Bahía Coral', theme: 'playa', seed: 41,
    points: [[-40, 27], [40, 27], [55, 14], [55, -14], [42, -27], [-40, -27], [-54, -18], [-40, -9], [-2, -9], [8, 0], [-2, 9], [-40, 9], [-54, 18]],
    features: [{ type: 'whoops', at: 0.05, len: 24 }, { type: 'jump', at: 0.27, h: 1.4 }, { type: 'jump', at: 0.52, h: 1.2 }, { type: 'hill', at: 0.7, len: 22, h: 2.0 }],
    puddles: [{ at: 0.4, lat: 2 }, { at: 0.62, lat: -2 }, { at: 0.86, lat: 0 }],
  },
  {
    id: 'caldera', name: 'Caldera Negra', theme: 'volcan', seed: 51,
    points: [[-36, 27], [36, 27], [54, 14], [52, -8], [38, -24], [20, -10], [2, -24], [-16, -10], [-34, -24], [-50, -18], [-54, 0], [-50, 18]],
    features: [{ type: 'jump', at: 0.07, h: 1.7, len: 10 }, { type: 'dip', at: 0.3, len: 14, h: 1.0 }, { type: 'hill', at: 0.5, len: 24, h: 2.6 }, { type: 'jump', at: 0.68, h: 1.3 }, { type: 'whoops', at: 0.86, len: 18 }],
    puddles: [],
  },
  {
    id: 'sabana', name: 'Ocaso en la Sabana', theme: 'atardecer', seed: 61,
    points: [[-48, 25], [-10, 27], [10, 10], [30, 27], [50, 22], [56, 0], [44, -22], [22, -26], [6, -10], [-12, -27], [-34, -24], [-50, -26], [-57, -2]],
    features: [{ type: 'jump', at: 0.05, h: 1.3 }, { type: 'whoops', at: 0.2, len: 20 }, { type: 'jump', at: 0.42, h: 1.6, len: 10 }, { type: 'hill', at: 0.62, len: 22, h: 2.0 }, { type: 'jump', at: 0.84, h: 1.2 }],
    puddles: [{ at: 0.3, lat: 0 }, { at: 0.75, lat: 1.5 }],
  },
  {
    id: 'cienaga', name: 'Ciénaga del Caimán', theme: 'pantano', seed: 71,
    points: [[-40, 27], [40, 27], [55, 14], [53, -12], [40, -27], [22, -20], [18, -2], [4, 8], [-10, -2], [-14, -20], [-30, -27], [-46, -18], [-40, 0], [-54, 10], [-54, 22]],
    features: [{ type: 'whoops', at: 0.1, len: 22 }, { type: 'dip', at: 0.27, len: 16, h: 1.1 }, { type: 'jump', at: 0.45, h: 1.4 }, { type: 'jump', at: 0.7, h: 1.3 }, { type: 'dip', at: 0.9, len: 14, h: 0.9 }],
    puddles: [{ at: 0.2, lat: -2 }, { at: 0.35, lat: 2 }, { at: 0.55, lat: 0 }, { at: 0.63, lat: -2 }, { at: 0.8, lat: 1 }],
  },
  {
    id: 'rusa', name: 'Montaña Rusa', theme: 'canon', seed: 83, flags: [0.34, 0.6],
    points: [[-40, 27], [40, 27], [56, 12], [50, -12], [34, -26], [8, -24], [-2, -6], [-22, 0], [-30, -20], [-46, -26], [-57, -8], [-55, 14]],
    features: [{ type: 'plateau', at: 0.1, to: 0.3, h: 4.6, up: 20, drop: true }, { type: 'hill', at: 0.42, len: 34, h: 4.2 }, { type: 'jump', at: 0.56, h: 1.5 }, { type: 'jump', at: 0.6, h: 1.5 },
      { type: 'dip', at: 0.7, len: 22, h: 2.2 }, { type: 'plateau', at: 0.78, to: 0.9, h: 3.2, up: 12, down: 12 }, { type: 'whoops', at: 0.93, len: 14 }],
    puddles: [{ at: 0.335, lat: 0, r: 3.6 }],
  },
  {
    id: 'ocho', name: 'El Ocho del Puente', theme: 'bosque', seed: 97, flags: [0.3, 0.55, 0.8],
    points: [[52, 12], [52, -12], [44, -25], [26, -28], [12, -14], [0, 0], [-12, 14], [-26, 28], [-44, 25], [-52, 12], [-52, -12], [-44, -25], [-26, -28], [-12, -14], [0, 0.4], [12, 14], [26, 28], [44, 25]],
    features: [{ type: 'jump', at: 0.1, h: 1.4 }, { type: 'dip', at: 0.36, len: 14, h: 1.0 }, { type: 'whoops', at: 0.46, len: 24 }, { type: 'hill', at: 0.54, len: 22, h: 2.2 },
      { type: 'bridge', at: 0.64, to: 0.86, h: 3.4, up: 24, down: 24 }, { type: 'jump', at: 0.9, h: 1.3 }],
    puddles: [{ at: 0.18, lat: 1.5 }, { at: 0.42, lat: -1.5 }],
  },
  {
    id: 'torre', name: 'Torre del Vértigo', theme: 'atardecer', seed: 131, flags: [0.3, 0.55, 0.8],
    points: [[52,12],[52,-12],[44,-25],[26,-28],[12,-14],[0,0],[-12,14],[-24,22],[-36,20],[-42,8],[-42,-8],[-36,-20],[-24,-22],[-12,-14],[0,0.4],[12,14],[26,28],[44,25]],
    gaps: [[0.7118, 0.7315]],
    features: [
      { type: 'plateau', at: 0.02, to: 0.14, h: 2.4, up: 14, down: 14 },
      { type: 'jump', at: 0.17, h: 1.5 },
      { type: 'jump', at: 0.37, h: 1.4 },
      { type: 'whoops', at: 0.42, len: 20 },
      { type: 'hill', at: 0.50, len: 20, h: 2 },
      { type: 'bridge', at: 0.5665, to: 0.7118, h: 5.6, up: 30, down: 0, lip: 2.4, open: true },
      { type: 'bridge', at: 0.7315, to: 0.8916, h: 4.6, up: 0, down: 26, open: true },
      { type: 'jump', at: 0.905, h: 1.6 },
    ],
    puddles: [{ at: 0.2, lat: 1.5 }, { at: 0.45, lat: -1.5 }],
  },
];

for (const t of TRACKS) t.theme = { key: t.theme, ...THEMES[t.theme] };
