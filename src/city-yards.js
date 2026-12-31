// city-yards.js — os prédios de trabalho com pátio fechado: portão de entrada, portão de
// saída, duas faixas de carga na frente das docas e vagas de carro. Medidas em células a
// partir do centro da fileira da frente; o terreno vai de -1.5 a 0.55 no eixo z. As peças são
// escritas com a entrada à esquerda e espelhadas no fim: no jogo entra-se pela direita.
import * as THREE from 'three';
import { kit } from '../tempestade/src/models.js';

const WHITE = 0xffffff, DARK = 0x2a3340, GRAY = 0x8b929c, YEL = 0xf2c230, CREAM = 0xf3efe6, CONC = 0xb9b6ac;
/** @typedef {ReturnType<typeof kit>} Kit */
/** Espelha a peça de leste para oeste. @param {THREE.BufferGeometry} g */
export function mirror(g) {
  for (const key of ['position', 'normal']) { const a = g.attributes[key]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); }
  for (const a of Object.values(g.attributes)) { // inverte o lado de cada triângulo
    const v = /** @type {THREE.BufferAttribute} */ (a), n = v.itemSize, d = v.array;
    for (let i = 0; i + 2 < v.count; i += 3) for (let k = 0; k < n; k++) { const t = d[(i + 1) * n + k]; d[(i + 1) * n + k] = d[(i + 2) * n + k]; d[(i + 2) * n + k] = t; }
  }
  return g;
}
/** @param {Kit} K @param {Kit} G */
export const done = (K, G) => ({ body: mirror(K.geometry()), glass: mirror(G.geometry()) });
/** Letras de quadradinhos, 3 por 5. */
const LET = { M: ['10001', '11011', '10101', '10001', '10001'], E: ['111', '100', '110', '100', '111'], R: ['110', '101', '110', '101', '101'], C: ['111', '100', '100', '100', '111'], A: ['010', '101', '111', '101', '101'], D: ['110', '101', '101', '101', '110'], O: ['111', '101', '101', '101', '111'], S: ['111', '100', '111', '001', '111'], H: ['101', '101', '111', '101', '101'], P: ['111', '101', '111', '100', '100'], I: ['1', '1', '1', '1', '1'], N: ['1001', '1101', '1011', '1001', '1001'], G: ['111', '100', '101', '101', '111'], L: ['100', '100', '100', '100', '111'] };
/** Letreiro de frente para a rua (escrito ao contrário, porque a peça é espelhada). @param {Kit} K @param {string} text @param {number} color @param {number} x centro @param {number} y base @param {number} z @param {number} u lado do quadradinho */
function sign(K, text, color, x, y, z, u) {
  const cols = [...text].reduce((n, ch) => n + LET[/** @type {'M'} */ (ch)][0].length + 1, -1); let at = x + (cols * u) / 2;
  for (const ch of text) { const g = LET[/** @type {'M'} */ (ch)]; g.forEach((row, j) => [...row].forEach((c, i) => { if (c === '1') K.box(color, at - (i + 0.5) * u, y + (4.5 - j) * u, z, u * 1.02, u * 1.02, 0.02); })); at -= (g[0].length + 1) * u; }
}
/** Portões (centro) e largura livre. */
export const GATE = { in: -0.3, out: 1.1, w: 0.42 };
/** Vagas de carro e faixas de carga. */
const CARS = [-0.66, -0.9, -1.14, -1.38], LANES = [-0.5, -0.17];
const FRONT = -0.76, BACK = -1.44;

/** Seta pintada no chão: `a` = 0 para o leste, 90° para o sul. @param {Kit} K @param {number} x @param {number} z @param {number} a */
function arrow(K, x, z, a) {
  const c = Math.cos(a), s = Math.sin(a);
  for (const e of [-1, 1]) K.box(WHITE, x - s * e * 0.03, 0.0265, z + c * e * 0.03, 0.1, 0.004, 0.02, [0, -a + e * 0.65, 0]);
}
/** Piso, muro, portões e pintura. @param {Kit} K @param {{ cars?: boolean, trim: number }} o */
function yard(K, o) {
  K.box(0x7d6a55, 0, -0.012, -0.475, 3.06, 0.03, 2.07); K.box(0xcfccc2, 0, 0.008, -0.475, 3.06, 0.018, 2.07); K.box(0x6b737d, 0, 0.014, -0.475, 2.96, 0.02, 1.99);
  // muro baixo com pilares; abre nos dois portões
  const wall = (/** @type {number} */ x0, /** @type {number} */ z0, /** @type {number} */ x1, /** @type {number} */ z1) => {
    const w = Math.max(0.035, Math.abs(x1 - x0)), d = Math.max(0.035, Math.abs(z1 - z0)); if (Math.max(w, d) < 0.06) return;
    K.box(0x59616c, (x0 + x1) / 2, 0.065, (z0 + z1) / 2, w, 0.1, d); K.box(CREAM, (x0 + x1) / 2, 0.119, (z0 + z1) / 2, w + 0.012, 0.012, d + 0.012);
  };
  const g = GATE.w / 2; wall(-1.5, 0.53, GATE.in - g, 0.53); wall(GATE.in + g, 0.53, GATE.out - g, 0.53); wall(GATE.out + g, 0.53, 1.5, 0.53);
  for (const s of [-1.5, 1.5]) wall(s, -1.48, s, 0.53); wall(-1.5, -1.48, 1.5, -1.48);
  for (const [x, c] of [[GATE.in, 0x22a05a], [GATE.out, 0xd9483b]]) for (const s of [-1, 1]) { K.box(CREAM, x + s * (g + 0.02), 0.09, 0.53, 0.055, 0.17, 0.055); K.box(c, x + s * (g + 0.02), 0.185, 0.53, 0.06, 0.025, 0.06); }
  // faixas de carga e sentido
  for (const z of [-0.335, -0.02]) for (let i = 0; i < 8; i++) K.box(YEL, 0.02 + i * 0.145, 0.0255, z, 0.08, 0.004, 0.014);
  for (const z of LANES) arrow(K, 1.02, z, 0);
  arrow(K, GATE.in, 0.36, -Math.PI / 2); arrow(K, GATE.out, 0.36, Math.PI / 2);
  if (o.cars) for (let i = 0; i <= 4; i++) K.box(WHITE, CARS[0] + 0.12 - i * 0.24, 0.0255, -0.3, 0.012, 0.004, 0.42);
}
/** Porta de doca com batentes, plataforma e número. @param {Kit} K @param {number} x @param {number} color @param {boolean} [open] */
function dock(K, x, color, open = false) {
  K.box(DARK, x, 0.165, FRONT + 0.005, 0.27, 0.25, 0.02); K.box(open ? 0x3b3630 : 0xe6e9ec, x, 0.16, FRONT + 0.012, 0.22, 0.21, 0.016);
  if (!open) for (let i = 0; i < 4; i++) K.box(0xc3c9cf, x, 0.085 + i * 0.05, FRONT + 0.022, 0.22, 0.007, 0.004);
  K.box(color, x, 0.305, FRONT + 0.03, 0.3, 0.03, 0.08); K.box(CONC, x, 0.03, FRONT + 0.035, 0.27, 0.045, 0.06); for (const s of [-1, 1]) K.box(YEL, x + s * 0.12, 0.035, FRONT + 0.07, 0.025, 0.05, 0.014);
}
/** @param {Kit} K @param {number} x @param {number} z @param {number} n caixas @param {number} [y] */
function pallet(K, x, z, n, y = 0.022) {
  K.box(0x9a6a34, x, y + 0.012, z, 0.17, 0.02, 0.13);
  for (let i = 0; i < n; i++) K.box(i % 3 ? 0xdca35a : 0xe8b76c, x - 0.04 + (i % 2) * 0.08, y + 0.052 + Math.floor(i / 4) * 0.062, z - 0.03 + (Math.floor(i / 2) % 2) * 0.06, 0.072, 0.058, 0.055);
}
/** Porta-paletes azul. @param {Kit} K @param {number} x @param {number} z */
function rack(K, x, z) {
  for (const a of [-0.13, 0.13]) for (const b of [-0.05, 0.05]) K.box(0x2f6fd0, x + a, 0.17, z + b, 0.014, 0.3, 0.014);
  for (const y of [0.1, 0.2, 0.3]) { K.box(0xe98a2b, x, y, z, 0.27, 0.012, 0.11); for (const a of [-0.075, 0.0, 0.075]) K.box(a ? 0xdca35a : 0xe8b76c, x + a, y + 0.034, z, 0.062, 0.055, 0.08); }
}
/** @param {Kit} K @param {number} x @param {number} y @param {number} z @param {number} color @param {number} [l] */
function container(K, x, y, z, color, l = 0.44) {
  K.box(color, x, y + 0.075, z, l, 0.15, 0.15); const c = new THREE.Color(color).multiplyScalar(0.72).getHex();
  for (let i = 0; i < 7; i++) K.box(c, x - l / 2 + (l * (i + 0.5)) / 7, y + 0.075, z + 0.076, 0.014, 0.12, 0.004); K.box(c, x + l / 2, y + 0.075, z, 0.006, 0.13, 0.014);
}
/** Empilhadeira com uma caixa no garfo. @param {Kit} K @param {number} x @param {number} z @param {number} s 1 = para o leste */
function forklift(K, x, z, s) {
  K.box(0xf0a818, x, 0.065, z, 0.11, 0.055, 0.075); K.box(DARK, x - 0.045 * s, 0.1, z, 0.03, 0.03, 0.07); for (const a of [-0.03, 0.03]) K.box(DARK, x + 0.03 * s, 0.13, z + a, 0.008, 0.1, 0.008); K.box(DARK, x - 0.005 * s, 0.18, z, 0.08, 0.008, 0.075);
  for (const a of [-0.025, 0.025]) K.box(GRAY, x + 0.064 * s, 0.11, z + a, 0.01, 0.17, 0.01); K.box(0xdca35a, x + 0.11 * s, 0.09, z, 0.075, 0.07, 0.07); for (const a of [-0.035, 0.035]) for (const b of [-0.035, 0.035]) K.ball(0x20242a, x + a, 0.036, z + b, 0.018);
}
/** @param {Kit} K @param {number} x @param {number} z @param {number} vest */
function worker(K, x, z, vest) { K.box(0x2b4a7a, x, 0.047, z, 0.03, 0.05, 0.024); K.box(vest, x, 0.095, z, 0.036, 0.05, 0.028); K.ball(0xe0a880, x, 0.135, z, 0.017); K.ball(0xffd23a, x, 0.146, z, 0.017, 0.01, 0.017); }
/** Guarita junto da entrada. @param {Kit} K @param {Kit} G @param {number} color */
function guard(K, G, color) { K.box(CREAM, 0.03, 0.1, 0.4, 0.17, 0.16, 0.16); K.box(color, 0.03, 0.19, 0.4, 0.21, 0.025, 0.2); G.box(WHITE, 0.03, 0.115, 0.482, 0.12, 0.07, 0.004); G.box(WHITE, -0.057, 0.115, 0.4, 0.004, 0.07, 0.1); K.box(0xe5383b, -0.15, 0.11, 0.5, 0.2, 0.016, 0.014); K.box(WHITE, -0.15, 0.111, 0.5, 0.05, 0.018, 0.016); }
/** @param {Kit} K @param {number} x @param {number} z @param {number} [r] */
function bush(K, x, z, r = 0.06) { K.ball(0x4f9a48, x, r * 0.8, z, r); K.ball(0x62ae52, x + r * 0.7, r * 0.6, z + 0.01, r * 0.7); }
/** Telhado de duas águas com claraboias. @param {Kit} K @param {Kit} G @param {number} color @param {number} x0 @param {number} x1 @param {number} h @param {number} rise @param {number} [glass] */
function roof(K, G, color, x0, x1, h, rise, glass = 5) {
  const w = x1 - x0, d = FRONT - BACK, zc = (FRONT + BACK) / 2, s = new THREE.Shape(); s.moveTo(-d / 2 - 0.03, 0); s.lineTo(d / 2 + 0.03, 0); s.lineTo(0, rise); s.closePath();
  K.add(new THREE.ExtrudeGeometry(s, { depth: w + 0.04, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x0 - 0.02, h, zc), color);
  const a = Math.atan2(rise, d / 2 + 0.03); for (let i = 0; i < glass; i++) for (const e of [-1, 1]) G.box(WHITE, x0 + ((i + 0.5) / glass) * w, h + rise * 0.5 + 0.006, zc + e * (d / 4), (w / glass) * 0.55, 0.008, d * 0.3, [e * a, 0, 0]);
  for (let i = 0; i < glass - 1; i++) K.bar(0xc9ccd0, [x0 + ((i + 1) / glass) * w, h + rise - 0.01, zc], [x0 + ((i + 1) / glass) * w, h + rise + 0.045, zc], 0.018, 0.018, 7);
}
/** Paredes de um bloco no fundo do terreno. @param {Kit} K @param {number} color @param {number} x0 @param {number} x1 @param {number} h @param {number} [front] */
const block = (K, color, x0, x1, h, front = FRONT) => K.box(color, (x0 + x1) / 2, h / 2, (front + BACK) / 2, x1 - x0, h, front - BACK);

export function factory() {
  const K = kit(), G = kit(), OR = 0xf08a24; yard(K, { cars: true, trim: OR });
  // galpão principal: telhado plano, janelas azuis e chaminés
  block(K, CREAM, -1.46, -0.36, 0.6, -0.8); K.box(OR, -0.91, 0.585, -1.12, 1.12, 0.05, 0.66); K.box(0xdedad0, -0.91, 0.612, -1.12, 1.04, 0.012, 0.58);
  for (let i = 0; i < 4; i++) for (const y of [0.2, 0.42]) G.box(WHITE, -1.32 + i * 0.27, y, -0.797, 0.19, 0.12, 0.008); for (let i = 0; i < 2; i++) for (const y of [0.2, 0.42]) G.box(WHITE, -1.462, y, -1.28 + i * 0.3, 0.008, 0.12, 0.2);
  for (const [x, z] of [[-1.1, -1.0], [-0.8, -1.0], [-0.55, -1.22]]) K.box(0xc4c9ce, x, 0.65, z, 0.16, 0.07, 0.12);
  for (const [x, t] of [[-1.3, 1.12], [-1.05, 0.98]]) { K.bar(0xb5583a, [x, 0.6, -1.3], [x, t, -1.3], 0.07, 0.052, 12); K.bar(WHITE, [x, t - 0.13, -1.3], [x, t - 0.06, -1.3], 0.061, 0.058, 12); }
  // ala das docas com telhado em dente de serra
  block(K, CREAM, -0.36, 1.46, 0.38); K.box(OR, 0.55, 0.36, FRONT + 0.004, 1.82, 0.045, 0.012);
  for (let i = 0; i < 4; i++) { const w = 0.455, x = -0.36 + (i + 0.5) * w, s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, 0.19); s.closePath(); K.add(new THREE.ExtrudeGeometry(s, { depth: FRONT - BACK, bevelEnabled: false }).translate(x, 0.38, BACK), OR); G.box(WHITE, x + w / 2 + 0.003, 0.475, (FRONT + BACK) / 2, 0.006, 0.12, 0.56); }
  dock(K, -0.12, OR); dock(K, 0.34, OR, true); dock(K, 0.8, OR); dock(K, 1.24, OR, true);
  container(K, -1.2, 0.022, 0.4, 0xf2b61c); container(K, -1.2, 0.174, 0.4, 0xd8432f); container(K, -0.72, 0.022, 0.4, 0xf2b61c, 0.4);
  guard(K, G, OR); rack(K, 0.36, 0.41); pallet(K, 0.62, 0.41, 7); forklift(K, 0.62, 0.2, 1); worker(K, 0.3, 0.27, 0xf08a24); worker(K, 0.84, 0.26, 0x9ad02c); bush(K, 1.42, 0.44, 0.045);
  return done(K, G);
}
export function depot() {
  const K = kit(), G = kit(), B = 0x2563eb; yard(K, { trim: B });
  block(K, 0xe9eef4, -1.46, 0.98, 0.42); roof(K, G, 0x33445f, -1.46, 0.98, 0.42, 0.2, 7); K.box(B, -0.24, 0.385, FRONT + 0.006, 2.44, 0.06, 0.014);
  block(K, WHITE, 0.98, 1.46, 0.68); K.box(B, 1.22, 0.69, (FRONT + BACK) / 2, 0.52, 0.04, 0.72); for (const y of [0.14, 0.33, 0.52]) { G.box(WHITE, 1.22, y, FRONT + 0.004, 0.36, 0.11, 0.008); G.box(WHITE, 1.462, y, (FRONT + BACK) / 2, 0.008, 0.11, 0.5); }
  for (const [i, x] of [-1.2, -0.76, -0.32, 0.12, 0.56].entries()) dock(K, x, B, i % 2 === 1);
  // carretas estacionadas, contêineres e bomba
  for (const [x, c] of [[-1.32, 0xf4f6f8], [-1.05, 0x2563eb], [-0.78, 0xf4f6f8]]) { K.box(Number(c), x, 0.16, -0.28, 0.17, 0.2, 0.5); K.box(DARK, x, 0.045, -0.2, 0.12, 0.03, 0.3); K.box(YEL, x, 0.0255, 0.0, 0.2, 0.004, 0.014); }
  container(K, -1.22, 0.022, 0.4, 0x2fa56a); container(K, -0.76, 0.022, 0.4, 0xd8432f); container(K, -1.0, 0.174, 0.4, 0xf2b61c);
  guard(K, G, B); K.box(CONC, 0.5, 0.03, 0.4, 0.42, 0.02, 0.14); for (const x of [0.4, 0.6]) { K.box(0xe5383b, x, 0.11, 0.4, 0.07, 0.15, 0.06); K.box(WHITE, x, 0.145, 0.432, 0.045, 0.04, 0.004); } K.box(WHITE, 0.5, 0.32, 0.4, 0.5, 0.03, 0.19); K.box(B, 0.5, 0.32, 0.4, 0.51, 0.014, 0.2); for (const x of [0.3, 0.7]) K.bar(GRAY, [x, 0.02, 0.4], [x, 0.31, 0.4], 0.012, 0.012, 6);
  forklift(K, 0.2, 0.22, -1); worker(K, -0.05, 0.22, 0xf08a24);
  return done(K, G);
}
export function farm() {
  const K = kit(), G = kit(), R = 0xb8382e; yard(K, { trim: R });
  K.box(0x7fb25a, -0.98, 0.0245, 0.0, 0.98, 0.006, 1.0);
  for (let i = 0; i < 6; i++) { K.box(0x7a4f2c, -1.36 + i * 0.155, 0.035, -0.05, 0.12, 0.02, 0.88); K.box(i % 2 ? 0x6fae3a : 0x5b9a30, -1.36 + i * 0.155, 0.075, -0.05, 0.08, 0.07, 0.86); K.box(YEL, -1.36 + i * 0.155, 0.118, -0.05, 0.05, 0.022, 0.84); }
  // celeiro com mansarda
  block(K, R, -0.72, 0.22, 0.36); const s = new THREE.Shape(), d = FRONT - BACK; s.moveTo(-d / 2 - 0.05, 0); s.lineTo(-d / 4, 0.2); s.lineTo(0, 0.28); s.lineTo(d / 4, 0.2); s.lineTo(d / 2 + 0.05, 0); s.closePath(); K.add(new THREE.ExtrudeGeometry(s, { depth: 1.0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-0.75, 0.36, (FRONT + BACK) / 2), 0x6b4a3a);
  K.box(WHITE, -0.25, 0.15, FRONT + 0.006, 0.4, 0.3, 0.012); K.box(R, -0.25, 0.14, FRONT + 0.014, 0.34, 0.25, 0.01); for (const e of [-1, 1]) K.box(WHITE, -0.25, 0.14, FRONT + 0.021, 0.41, 0.018, 0.004, [0, 0, e * 0.63]);
  for (const x of [-1.28, -0.94]) { K.bar(0xd7dde2, [x, 0, -1.12], [x, 0.74, -1.12], 0.155, 0.155, 18); K.bar(0xaab4bc, [x, 0.74, -1.12], [x, 0.87, -1.12], 0.165, 0.03, 18); for (const y of [0.2, 0.4, 0.6]) K.bar(0xb9c2c9, [x, y, -1.12], [x, y + 0.012, -1.12], 0.16, 0.16, 18); }
  // galpão das docas
  block(K, 0xf0e4cc, 0.22, 1.46, 0.36); roof(K, G, 0x5b8f3a, 0.22, 1.46, 0.36, 0.15, 4); dock(K, 0.5, 0x5b8f3a, true); dock(K, 0.92, 0x5b8f3a); dock(K, 1.28, 0x5b8f3a, true);
  for (const [x, z, y] of [[0.2, 0.42, 0], [0.34, 0.42, 0], [0.27, 0.42, 0.1]]) K.add(new THREE.CylinderGeometry(0.055, 0.055, 0.11, 12).rotateX(Math.PI / 2).translate(x, 0.078 + y, z), 0xe5c04a);
  // tratorzinho
  K.box(0x3f9a3a, 0.62, 0.1, 0.4, 0.16, 0.07, 0.075); K.box(0x3f9a3a, 0.57, 0.2, 0.4, 0.09, 0.012, 0.09); for (const z of [0.365, 0.435]) K.box(DARK, 0.57, 0.16, z, 0.07, 0.07, 0.006); for (const z of [0.35, 0.45]) { K.add(new THREE.CylinderGeometry(0.055, 0.055, 0.025, 12).rotateX(Math.PI / 2).translate(0.56, 0.077, z), 0x20242a); K.add(new THREE.CylinderGeometry(0.032, 0.032, 0.022, 10).rotateX(Math.PI / 2).translate(0.68, 0.054, z), 0x20242a); }
  pallet(K, 0.05, 0.41, 4); worker(K, 0.4, 0.28, 0x3f9a3a); bush(K, 1.42, 0.44, 0.045);
  return done(K, G);
}
/** Palmeira. @param {Kit} K @param {number} x @param {number} z @param {number} [h] */
function palm(K, x, z, h = 0.34) {
  K.bar(0x9a7446, [x, 0.02, z], [x + 0.015, h, z], 0.017, 0.011, 6); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; K.box(i % 2 ? 0x4f9a48 : 0x3f8a42, x + 0.015 + Math.cos(a) * 0.062, h - 0.008, z + Math.sin(a) * 0.062, 0.14, 0.01, 0.036, [0, -a, -0.32]); }
}
/** Carrinho de compras. @param {Kit} K @param {number} x @param {number} z @param {number} [k] @param {number} [y] @param {number} [color] */
function cart(K, x, z, k = 1, y = 0.022, color = 0xb8c2cc) {
  K.box(color, x, y + 0.06 * k, z, 0.075 * k, 0.04 * k, 0.05 * k); K.box(color, x + 0.052 * k, y + 0.088 * k, z, 0.036 * k, 0.008 * k, 0.05 * k); K.box(color, x + 0.034 * k, y + 0.025 * k, z, 0.008 * k, 0.05 * k, 0.04 * k); K.box(color, x, y + 0.02 * k, z, 0.07 * k, 0.006 * k, 0.04 * k);
  for (const a of [-0.028, 0.03]) K.ball(DARK, x + a * k, y + 0.01 * k, z, 0.012 * k);
}
/** Banca de frutas inclinada. @param {Kit} K @param {number} x @param {number} z @param {number[]} colors */
function stall(K, x, z, colors) {
  K.box(0x9a6a34, x, 0.06, z, 0.09 * colors.length + 0.02, 0.075, 0.1); colors.forEach((c, i) => { const a = x + (i - (colors.length - 1) / 2) * 0.09; for (let j = 0; j < 6; j++) K.ball(c, a - 0.025 + (j % 3) * 0.025, 0.105 + (j < 3 ? 0.012 : 0), z - 0.022 + (j < 3 ? 0 : 0.042), 0.017); });
}
/** Supermercado: fachada larga com letreiro, vitrine com prateleiras, frutas e carrinhos; docas ao lado. */
export function market() {
  const K = kit(), G = kit(), B = 0x0284c7, RED = 0xe5383b, x0 = -1.46, x1 = 0.12, xc = (x0 + x1) / 2, w = x1 - x0, zm = (FRONT + BACK) / 2; yard(K, { cars: true, trim: B });
  block(K, 0xf6f8fa, x0, x1, 0.4, FRONT - 0.07); K.box(0xe4e8ec, xc, 0.404, zm - 0.03, w, 0.012, 0.6); for (const a of [-1.2, -0.75, -0.3]) K.box(GRAY, a, 0.45, -1.22, 0.24, 0.09, 0.18); for (const a of [-1.2, -0.75, -0.3]) K.bar(0x5a6470, [a, 0.495, -1.22], [a, 0.502, -1.22], 0.07, 0.07, 12);
  // vitrine: prateleiras cheias por trás do vidro
  K.box(0xffe9b8, xc, 0.14, FRONT - 0.066, w - 0.08, 0.25, 0.006); const P = [0xe5383b, 0xf5b82e, 0x2fa56a, 0x3b82f6, 0xf47bb0, 0xf08a24];
  for (let i = 0; i < 22; i++) for (const y of [0.075, 0.145, 0.215]) if (Math.abs(i - 10.5) > 3) K.box(P[(i * 5 + Math.round(y * 100)) % 6], x0 + 0.09 + i * 0.0668, y, FRONT - 0.052, 0.045, 0.045, 0.018);
  for (const y of [0.05, 0.12, 0.19]) K.box(0x8a6a48, xc, y, FRONT - 0.052, w - 0.1, 0.007, 0.026);
  for (const e of [-1, 1]) K.box(0x59616c, xc + e * 0.215, 0.15, FRONT - 0.02, 0.02, 0.28, 0.05); G.box(WHITE, xc - 0.1, 0.13, FRONT - 0.02, 0.19, 0.24, 0.008); G.box(WHITE, xc + 0.1, 0.13, FRONT - 0.02, 0.19, 0.24, 0.008); // portas de correr
  // testeira azul com o nome e pórtico vermelho na entrada
  K.box(B, xc, 0.385, FRONT - 0.03, w + 0.03, 0.17, 0.09); K.box(0xffd23a, xc, 0.292, FRONT - 0.026, w + 0.032, 0.018, 0.1); K.box(RED, xc, 0.42, FRONT - 0.005, 0.98, 0.25, 0.1); K.box(WHITE, xc, 0.42, FRONT + 0.046, 0.93, 0.2, 0.006); sign(K, 'MERCADO', RED, xc, 0.35, FRONT + 0.052, 0.028);
  // carrinho gigante em cima do letreiro
  cart(K, xc, FRONT - 0.03, 3.2, 0.54, 0xffc53d);
  for (let i = 0; i < 12; i++) { const a = x0 + (i + 0.5) * (w / 12); if (Math.abs(a - xc) > 0.24) K.box(i % 2 ? WHITE : RED, a, 0.262, FRONT + 0.05, w / 12, 0.014, 0.16, [0.38, 0, 0]); }
  stall(K, -1.24, FRONT + 0.075, [0xe5383b, 0xf08a24, 0x7cc142]); stall(K, -0.12, FRONT + 0.075, [0xf5d033, 0x8e4fb0, 0xe5383b]);
  // abrigo de carrinhos na frente das vagas
  K.box(CONC, -1.03, 0.026, 0.38, 0.7, 0.008, 0.14); for (let i = 0; i < 7; i++) cart(K, -1.3 + i * 0.085, 0.38, 1, 0.03); K.box(B, -1.03, 0.225, 0.38, 0.74, 0.016, 0.18); for (const a of [-1.37, -0.69]) K.bar(GRAY, [a, 0.02, 0.44], [a, 0.22, 0.44], 0.009, 0.009, 5);
  // armazém
  block(K, 0xeef0ef, x1, 1.46, 0.38); roof(K, G, 0x3a3f49, x1, 1.46, 0.38, 0.17, 4); K.box(B, 0.79, 0.35, FRONT + 0.006, 1.34, 0.05, 0.014); dock(K, 0.36, B, true); dock(K, 0.8, B); dock(K, 1.24, B, true);
  pallet(K, 0.12, 0.41, 6); pallet(K, 0.34, 0.41, 4); forklift(K, 0.62, 0.4, -1); worker(K, 0.44, 0.27, 0x0284c7);
  return done(K, G);
}
/** Shopping: átrio de vidro no meio, lojas coloridas em dois andares, cinema, fonte e palmeiras; docas ao lado. */
export function mall() {
  const K = kit(), G = kit(), P = 0x6366f1, PK = 0xf04c9a, x0 = -1.46, x1 = 0.34, zm = (FRONT + BACK) / 2, d = FRONT - BACK, xa = -0.56; yard(K, { cars: true, trim: P });
  for (const [a, b, h] of [[x0, xa - 0.2, 0.62], [xa + 0.2, x1, 0.62]]) {
    block(K, 0xf4f1fb, a, b, h, FRONT - 0.04); const c = (a + b) / 2, w = b - a; K.box(P, c, h + 0.005, zm - 0.02, w + 0.02, 0.05, d - 0.02); K.box(0xdcd7f0, c, h + 0.034, zm - 0.02, w - 0.06, 0.008, d - 0.1); K.box(GRAY, c, h + 0.08, -1.24, 0.24, 0.09, 0.2);
    // térreo: uma loja de cada cor, com toldo; em cima, varanda de vidro com cartazes
    const shops = [[0xf04c9a, 0xffd3e6], [0x14b8a6, 0xc8f3ec], [0xf59e0b, 0xffe6b0], [0x3b82f6, 0xcfe2ff]], n = 3, first = a < -1 ? 0 : 1;
    for (let i = 0; i < n; i++) {
      const x = a + (w * (i + 0.5)) / n, q = shops[(i + first * 2) % 4]; K.box(q[1], x, 0.13, FRONT - 0.034, w / n - 0.03, 0.22, 0.01); G.box(WHITE, x - 0.03, 0.115, FRONT - 0.024, w / n - 0.12, 0.17, 0.006); K.box(0x3a3550, x + w / n / 2 - 0.05, 0.1, FRONT - 0.024, 0.05, 0.16, 0.008);
      K.box(q[0], x, 0.245, FRONT + 0.01, w / n - 0.025, 0.02, 0.1, [0.3, 0, 0]); K.box(q[0], x, 0.285, FRONT - 0.03, w / n - 0.03, 0.05, 0.02); K.box(WHITE, x, 0.286, FRONT - 0.018, w / n - 0.12, 0.014, 0.006);
    }
    K.box(CREAM, c, 0.335, FRONT + 0.0, w, 0.022, 0.1); G.box(WHITE, c, 0.375, FRONT + 0.044, w - 0.02, 0.055, 0.006); G.box(WHITE, c, 0.455, FRONT - 0.036, w - 0.06, 0.18, 0.008);
  }
  // cartazes de promoção no segundo andar
  K.box(PK, -1.14, 0.47, FRONT - 0.026, 0.2, 0.17, 0.012); K.box(WHITE, -1.14, 0.49, FRONT - 0.018, 0.13, 0.03, 0.006); K.box(0xffd23a, -1.14, 0.44, FRONT - 0.018, 0.09, 0.03, 0.006);
  // cinema: letreiro com luzes
  K.box(0x2b2450, 0.0, 0.47, FRONT - 0.012, 0.44, 0.19, 0.04); sign(K, 'CINEMA', 0xffd23a, 0.0, 0.434, FRONT + 0.012, 0.0145); for (let i = 0; i < 11; i++) for (const y of [0.388, 0.552]) K.ball(0xfff0b0, -0.2 + i * 0.04, y, FRONT + 0.012, 0.008);
  // átrio de vidro com arco
  G.box(WHITE, xa, 0.36, zm + 0.03, 0.38, 0.72, d); G.add(new THREE.CylinderGeometry(0.19, 0.19, d, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(xa, 0.72, zm + 0.03), WHITE);
  for (const z of [FRONT + 0.032, zm, BACK + 0.05]) { K.add(new THREE.TorusGeometry(0.192, 0.012, 6, 18, Math.PI).translate(xa, 0.72, z), WHITE); for (const e of [-1, 1]) K.box(WHITE, xa + e * 0.192, 0.36, z, 0.024, 0.72, 0.024); }
  for (const y of [0.33, 0.52]) K.box(WHITE, xa, y, FRONT + 0.034, 0.38, 0.012, 0.012); K.box(WHITE, xa, 0.62, FRONT + 0.034, 0.012, 0.56, 0.012); K.box(PK, xa, 0.27, FRONT + 0.075, 0.44, 0.035, 0.12); K.box(0x3a3550, xa, 0.12, FRONT + 0.034, 0.26, 0.22, 0.008); G.box(WHITE, xa, 0.115, FRONT + 0.04, 0.22, 0.2, 0.006);
  // nome no telhado, com estrutura atrás
  K.box(0x3f3aa8, -0.56, 0.99, FRONT - 0.06, 1.3, 0.24, 0.04); for (const a of [-1.12, 0.0]) K.box(GRAY, a, 0.78, FRONT - 0.08, 0.025, 0.28, 0.025); sign(K, 'SHOPPING', WHITE, -0.56, 0.905, FRONT - 0.03, 0.034); K.box(PK, -0.56, 1.115, FRONT - 0.06, 1.32, 0.018, 0.05);
  // jardim da frente: palmeiras, fonte e bandeiras
  K.box(0x7fb25a, -1.0, 0.03, 0.4, 0.86, 0.02, 0.16); for (const a of [-1.36, -1.18, -0.82, -0.64]) palm(K, a, 0.4); K.bar(0xe9e4d8, [-1.0, 0.02, 0.4], [-1.0, 0.075, 0.4], 0.078, 0.078, 18); K.bar(0x6ec6e8, [-1.0, 0.07, 0.4], [-1.0, 0.079, 0.4], 0.064, 0.064, 18); K.bar(0xe9e4d8, [-1.0, 0.07, 0.4], [-1.0, 0.13, 0.4], 0.012, 0.03, 10); for (let i = 0; i < 6; i++) K.ball(0xbfe9f7, -1.0 + Math.cos(i) * 0.03, 0.15 - (i % 2) * 0.02, 0.4 + Math.sin(i) * 0.03, 0.012);
  for (const [i, a] of [0.28, 0.42, 0.56].entries()) { K.bar(0xc8ccd2, [a, 0.02, 0.43], [a, 0.42, 0.43], 0.006, 0.006, 5); K.box([PK, 0xffd23a, 0x14b8a6][i], a + 0.055, 0.375, 0.43, 0.1, 0.07, 0.005); }
  // docas
  block(K, 0xeef0ef, x1, 1.46, 0.42); roof(K, G, 0x4a4585, x1, 1.46, 0.42, 0.18, 4); K.box(P, 0.9, 0.39, FRONT + 0.006, 1.12, 0.055, 0.014); dock(K, 0.52, P, true); dock(K, 0.9, P); dock(K, 1.27, P, true); pallet(K, 0.74, 0.41, 6); worker(K, 0.62, 0.28, 0xf472b6);
  return done(K, G);
}
