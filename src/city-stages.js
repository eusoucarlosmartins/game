// city-stages.js — os primeiros estágios de cada prédio. O terreno já nasce inteiro, com portões e docas;
// a parte ainda sem construção fica gramada e marcada com estacas. O último estágio está em city-yards.js.
// Como lá, as peças são escritas com a entrada à esquerda e espelhadas no fim.
import * as THREE from 'three';
import { kit } from '../tempestade/src/models.js';
import { yard, dock, roof, block, sign, worker, pallet, bush, stall, done, FRONT } from './city-yards.js';
import * as C from './city-models.js';

/** @typedef {ReturnType<typeof kit>} Kit */
/** @typedef {'factory' | 'market' | 'mall' | 'farm' | 'depot'} Name */
const WHITE = 0xffffff, DARK = 0x2a3340, YEL = 0xf2c230, CREAM = 0xf3efe6, BACK = -1.44;
const LOOK = {
  factory: { trim: 0xf08a24, wall: CREAM, signs: ['OFICINA', ''], cars: true },
  market: { trim: 0x0284c7, wall: 0xf6f8fa, signs: ['MERCADINHO', 'MERCADO'], cars: true },
  mall: { trim: 0x6366f1, wall: 0xf4f1fb, signs: ['LOJA', 'GALERIA'], cars: true },
  farm: { trim: 0x5b8f3a, wall: 0xf0e4cc, signs: ['', ''], cars: false },
  depot: { trim: 0x2563eb, wall: 0xe9eef4, signs: ['', ''], cars: false },
};
/** Pedaço do terreno à espera da obra: grama, estacas e fita. @param {Kit} K @param {number} x0 @param {number} x1 @param {number} [z0] @param {number} [z1] */
function plot(K, x0, x1, z0 = BACK, z1 = FRONT) {
  if (x1 - x0 < 0.08) return;
  K.box(0x86b85c, (x0 + x1) / 2, 0.026, (z0 + z1) / 2, x1 - x0, 0.012, z1 - z0);
  const p = [[x0 + 0.04, z0 + 0.05], [x1 - 0.04, z0 + 0.05], [x1 - 0.04, z1 - 0.04], [x0 + 0.04, z1 - 0.04]];
  for (const [x, z] of p) { K.box(0xb98a54, x, 0.08, z, 0.018, 0.12, 0.018); K.box(0xe5383b, x, 0.145, z, 0.02, 0.02, 0.02); }
  for (let i = 0; i < 4; i++) { const [ax, az] = p[i], [bx, bz] = p[(i + 1) % 4], n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 0.07)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; K.box(k % 2 ? WHITE : 0xe5383b, ax + (bx - ax) * t, 0.11, az + (bz - az) * t, Math.max(0.006, Math.abs(bx - ax) / n), 0.014, Math.max(0.006, Math.abs(bz - az) / n)); } }
}
/** Chaminé de tijolo. @param {Kit} K @param {number} x @param {number} z @param {number} y0 @param {number} y1 */
function stack(K, x, z, y0, y1) { K.bar(0xb5583a, [x, y0, z], [x, y1, z], 0.062, 0.048, 12); K.bar(WHITE, [x, y1 - 0.11, z], [x, y1 - 0.05, z], 0.055, 0.053, 12); }
/** Telhado em dente de serra. @param {Kit} K @param {Kit} G @param {number} c @param {number} x0 @param {number} x1 @param {number} h @param {number} z0 @param {number} z1 @param {number} n */
function saw(K, G, c, x0, x1, h, z0, z1, n) {
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * w, s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, 0.15); s.closePath(); K.add(new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false }).translate(x, h, z0), c); G.box(WHITE, x + w / 2 + 0.003, h + 0.075, (z0 + z1) / 2, 0.006, 0.09, (z1 - z0) * 0.8); }
}
/** Celeiro vermelho. @param {Kit} K @param {number} x0 @param {number} x1 @param {number} h @param {number} z0 @param {number} z1 */
function barn(K, x0, x1, h, z0, z1) {
  const d = z1 - z0, zc = (z0 + z1) / 2, xc = (x0 + x1) / 2, s = new THREE.Shape(); K.box(0xb8382e, xc, h / 2, zc, x1 - x0, h, d);
  s.moveTo(-d / 2 - 0.04, 0); s.lineTo(-d / 4, h * 0.5); s.lineTo(0, h * 0.7); s.lineTo(d / 4, h * 0.5); s.lineTo(d / 2 + 0.04, 0); s.closePath();
  K.add(new THREE.ExtrudeGeometry(s, { depth: x1 - x0 + 0.06, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x0 - 0.03, h, zc), 0x6b4a3a);
  const w = Math.min(0.36, (x1 - x0) * 0.6); K.box(WHITE, xc, h * 0.4, z1 + 0.005, w, h * 0.8, 0.012); K.box(0xb8382e, xc, h * 0.38, z1 + 0.012, w - 0.05, h * 0.68, 0.01); for (const e of [-1, 1]) K.box(WHITE, xc, h * 0.38, z1 + 0.019, w, 0.016, 0.004, [0, 0, e * 0.6]);
}
/** Fachada do prédio principal. @param {Kit} K @param {Kit} G @param {Name} name @param {0 | 1} st @param {number} x0 @param {number} x1 @param {number} z0 fundo @param {number} z1 frente @param {number} h */
function front(K, G, name, st, x0, x1, z0, z1, h) {
  const L = LOOK[name], w = x1 - x0, xc = (x0 + x1) / 2, zc = (z0 + z1) / 2, d = z1 - z0, text = L.signs[st];
  if (name === 'farm') { barn(K, x0, x1, h, z0, z1); return; }
  K.box(L.wall, xc, h / 2, zc, w, h, d); K.box(L.trim, xc, h - 0.015, zc, w + 0.03, 0.05, d + 0.03);
  if (name === 'factory') { saw(K, G, L.trim, x0, x1, h, z0, z1, st ? 4 : 3); K.box(DARK, xc + w * 0.28, 0.11, z1 + 0.004, 0.2, 0.2, 0.01); for (let i = 0; i < (st ? 3 : 2); i++) G.box(WHITE, x0 + 0.13 + i * 0.2, 0.17, z1 + 0.006, 0.13, 0.1, 0.008); }
  else if (name === 'depot') { K.box(0x9aa6b4, xc - w * 0.16, 0.12, z1 + 0.005, w * 0.5, 0.23, 0.012); for (let i = 0; i < 4; i++) K.box(0x7b8794, xc - w * 0.16, 0.045 + i * 0.05, z1 + 0.012, w * 0.5, 0.008, 0.006); G.box(WHITE, x1 - w * 0.16, 0.16, z1 + 0.006, w * 0.2, 0.12, 0.008); }
  else {
    const n = name === 'mall' && st ? 4 : 1, hues = [0xf04c9a, 0x14b8a6, 0xf59e0b, 0x3b82f6];
    for (let i = 0; i < n; i++) { // vitrines e toldos: uma loja, ou quatro lado a lado na galeria
      const a = x0 + (w * (i + 0.5)) / n, q = w / n; G.box(WHITE, a - q * 0.1, 0.115, z1 + 0.006, q * 0.62, 0.16, 0.01); K.box(0x6b4a3a, a + q * 0.34, 0.1, z1 + 0.006, Math.min(0.1, q * 0.22), 0.18, 0.012);
      const m = n > 1 ? 3 : Math.round(q / 0.11); for (let k = 0; k < m; k++) K.box(k % 2 ? WHITE : name === 'mall' ? hues[i] : 0xe5383b, a - q / 2 + ((k + 0.5) * q) / m, 0.225, z1 + 0.05, q / m, 0.014, 0.13, [0.38, 0, 0]);
    }
    if (name === 'market') stall(K, x0 + 0.17, z1 + 0.085, [0xe5383b, 0xf08a24, 0x7cc142]);
  }
  if (text) { const u = Math.min(0.026, (w - 0.1) / (text.length * 4.1)), hh = u * 5 + 0.05, y = h - 0.01; K.box(name === 'market' ? 0xe5383b : L.trim, xc, y + hh / 2, z1 + 0.0, Math.min(w, u * text.length * 4.1 + 0.08), hh, 0.03); sign(K, text, WHITE, xc, y + 0.025, z1 + 0.018, u); }
}
/** Terreno grande, estágio 1 ou 2. @param {Name} name @param {0 | 1} st */
export function early(name, st) {
  const K = kit(), G = kit(), L = LOOK[name], small = !st; yard(K, { cars: L.cars, trim: L.trim });
  const x0 = small ? -1.2 : -1.42, x1 = small ? -0.42 : -0.18, z0 = small ? -1.26 : BACK, h = small ? 0.27 : 0.37, d0 = small ? 0.26 : 0.12, d1 = small ? 0.8 : 1.06;
  front(K, G, name, st, x0, x1, z0, FRONT - 0.02, h);
  // galpão das docas: uma no começo, duas depois
  block(K, L.wall, d0, d1, small ? 0.31 : 0.36, FRONT); K.box(L.trim, (d0 + d1) / 2, 0.325, FRONT + 0.004, d1 - d0, 0.035, 0.01);
  if (small) K.box(L.trim, (d0 + d1) / 2, 0.325, (FRONT + BACK) / 2, d1 - d0 + 0.05, 0.03, FRONT - BACK + 0.06); else roof(K, G, name === 'depot' ? 0x33445f : name === 'farm' ? 0x5b8f3a : 0x4a5160, d0, d1, 0.36, 0.14, 3);
  dock(K, 0.5, L.trim, true); if (st) dock(K, 0.86, L.trim);
  plot(K, d1 + 0.05, 1.44); plot(K, x1 + 0.05, d0 - 0.05); if (small) plot(K, -1.45, x0 - 0.04);
  if (name === 'factory') { stack(K, -1.3, -1.3, small ? 0 : 0.37, small ? 0.62 : 0.84); }
  if (name === 'farm') { // a lavoura cresce junto
    const n = small ? 3 : 5; K.box(0x7fb25a, -0.98, 0.0245, 0, 0.98, 0.006, 1);
    for (let i = 0; i < n; i++) { const x = -1.36 + i * 0.155; K.box(0x7a4f2c, x, 0.035, -0.05, 0.12, 0.02, 0.88); K.box(i % 2 ? 0x6fae3a : 0x5b9a30, x, 0.075, -0.05, 0.08, 0.07, 0.86); K.box(YEL, x, 0.118, -0.05, 0.05, 0.022, 0.84); }
    if (st) { K.bar(0xd7dde2, [-0.02, 0, -1.12], [-0.02, 0.6, -1.12], 0.1, 0.1, 16); K.bar(0xaab4bc, [-0.02, 0.6, -1.12], [-0.02, 0.7, -1.12], 0.108, 0.02, 16); }
  }
  if (name === 'depot') for (const x of small ? [-1.32] : [-1.32, -1.05]) { K.box(0xf4f6f8, x, 0.16, -0.28, 0.17, 0.2, 0.5); K.box(DARK, x, 0.045, -0.2, 0.12, 0.03, 0.3); }
  bush(K, -1.38, 0.42, 0.05); bush(K, -0.5, 0.42, 0.045); if (st) { bush(K, -0.95, 0.42, 0.05); pallet(K, 0.4, 0.41, 5); } worker(K, 0.62, 0.41, L.trim);
  return done(K, G);
}
/** Terreno compacto: 0 = começo, 2 = com o andar de cima. O estágio do meio é o de city-models.js. @param {Name} name @param {0 | 2} st */
export function tight(name, st) {
  if (st === 2) { // mais um andar em cima do prédio que já existe
    const g = C[name](), K = kit(), G = kit(), L = LOOK[name], y = name === 'mall' ? 0.6 : name === 'farm' ? 0.3 : 0.42;
    if (name === 'farm') { K.bar(0xd7dde2, [-0.02, 0, -0.33], [-0.02, 0.62, -0.33], 0.12, 0.12, 16); K.bar(0xaab4bc, [-0.02, 0.62, -0.33], [-0.02, 0.73, -0.33], 0.13, 0.03, 16); } else {
      const a = name === 'factory' ? -0.92 : -1.42, b = name === 'factory' ? -0.02 : -0.02, c = name === 'mall' ? [[a, -0.94], [-0.5, b]] : [[a, b]];
      for (const [p, q] of c) { K.box(L.wall, (p + q) / 2, y + 0.11, -0.4, q - p, 0.22, 0.28); K.box(L.trim, (p + q) / 2, y + 0.23, -0.4, q - p + 0.03, 0.035, 0.31); const n = Math.max(2, Math.round((q - p) / 0.22)); for (let i = 0; i < n; i++) G.box(WHITE, p + ((i + 0.5) * (q - p)) / n, y + 0.12, -0.256, ((q - p) / n) * 0.7, 0.1, 0.008); }
    }
    return { more: done(K, G), ...g };
  }
  const K = kit(), G = kit(), L = LOOK[name]; C.yard(K, L.cars); C.canopy(K, L.trim);
  front(K, G, name, 0, -1.2, -0.42, -0.53, -0.13, 0.27); plot(K, -1.46, -1.24, -0.54, -0.12); plot(K, -0.37, 0.02, -0.54, -0.12);
  if (name === 'factory') stack(K, -1.3, -0.45, 0, 0.62);
  if (name === 'farm') { K.box(0x8a5a34, -0.86, 0.03, 0.17, 1.3, 0.03, 0.4); for (let i = 0; i < 3; i++) { K.box(0x6fae3a, -1.44 + i * 0.23, 0.075, 0.17, 0.1, 0.07, 0.36); K.box(YEL, -1.44 + i * 0.23, 0.118, 0.17, 0.06, 0.02, 0.34); } }
  return done(K, G);
}
