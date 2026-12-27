// city-models.js — as peças 3D da cidade. Medidas em células: 1 = uma célula do mapa.
// Cada prédio tem duas partes: o corpo e as janelas (que acendem de noite).
import * as THREE from 'three';
import { kit } from '../tempestade/src/models.js';
import { SPOTS, DOCKS } from './lots.js';

const WALL = 0xf6ead2, DOOR = 0x4a3a30, GRAY = 0x8b929c, DARK = 0x2a3340, WHITE = 0xffffff;
/** @typedef {ReturnType<typeof kit>} Kit */
/** Telhado de duas águas. @param {Kit} K @param {number} color @param {number} x @param {number} y @param {number} z @param {number} w @param {number} h @param {number} d */
function gable(K, color, x, y, z, w, h, d) {
  const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
  K.add(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x - w / 2, y, z), color);
}
/** Fileira de janelas na frente e nos lados. @param {ReturnType<typeof kit>} G @param {number} w @param {number} d @param {number} y @param {number} n @param {number} m @param {number} s tamanho @param {number} z0 */
function windows(G, w, d, y, n, m, s, z0) {
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * w * 0.92; G.box(WHITE, x, y, z0 + d / 2, s, s * 1.15, 0.02); G.box(WHITE, x, y, z0 - d / 2, s, s * 1.15, 0.02); }
  for (let i = 0; i < m; i++) { const z = z0 + ((i + 0.5) / m - 0.5) * d * 0.9; G.box(WHITE, w / 2, y, z, 0.02, s * 1.15, s); G.box(WHITE, -w / 2, y, z, 0.02, s * 1.15, s); }
}

/** Casa por nível: 1 térrea, 2 sobrado, 3 prédio baixo, 4 torre. @param {number} tier */
export function home(tier) {
  const K = kit(), G = kit();
  K.box(0x8fb56a, 0, 0.012, 0, 0.84, 0.024, 0.84); // gramado
  if (tier <= 2) {
    const h = tier === 1 ? 0.24 : 0.4, w = tier === 1 ? 0.54 : 0.58, d = 0.44;
    K.box(WALL, 0, h / 2, -0.04, w, h, d);
    gable(K, tier === 1 ? 0x2fae7a : 0x15805a, 0, h, -0.04, w + 0.08, 0.16, d + 0.06);
    K.box(0xb3553c, w * 0.28, h + 0.14, -0.14, 0.07, 0.16, 0.07);
    K.box(DOOR, -0.02, 0.08, d / 2 - 0.035, 0.1, 0.16, 0.02);
    K.box(0xd8cdb8, -0.02, 0.026, 0.31, 0.1, 0.012, 0.22);
    K.ball(0x4f9a48, 0.31, 0.07, 0.3, 0.08); K.ball(0x5fae52, -0.32, 0.06, 0.28, 0.07);
    G.box(WHITE, -0.17, 0.12, d / 2 - 0.038, 0.09, 0.08, 0.02); G.box(WHITE, 0.15, 0.12, d / 2 - 0.038, 0.12, 0.08, 0.02);
    G.box(WHITE, w / 2, 0.12, -0.04, 0.02, 0.08, 0.12); G.box(WHITE, -w / 2, 0.12, -0.04, 0.02, 0.08, 0.12);
    if (tier === 2) { windows(G, w, d, 0.28, 3, 2, 0.08, -0.04); K.box(WHITE, 0, 0.205, d / 2 - 0.02, w * 0.9, 0.014, 0.07); }
  } else {
    const t4 = tier === 4, w = t4 ? 0.6 : 0.64, d = t4 ? 0.52 : 0.56, h = t4 ? 0.8 : 0.56, n = t4 ? 5 : 3;
    K.box(t4 ? 0xe9f1ee : 0xf0dfc4, 0, h / 2, -0.04, w, h, d);
    K.box(t4 ? 0x0f9f74 : 0x1f9d70, 0, h + 0.015, -0.04, w + 0.05, 0.035, d + 0.05);
    K.box(t4 ? 0x0c7f5e : 0x178a60, 0, 0.05, -0.04, w + 0.03, 0.1, d + 0.03);
    for (let i = 0; i < n; i++) windows(G, w, d, 0.17 + (i * (h - 0.22)) / Math.max(1, n - 1) * 0.98, 4, 3, 0.085, -0.04);
    K.box(GRAY, 0.14, h + 0.07, -0.12, 0.14, 0.09, 0.12); K.box(DOOR, 0, 0.06, d / 2 - 0.02, 0.12, 0.12, 0.02);
    if (t4) { K.box(0x3fbf8e, -0.12, h + 0.045, 0.02, 0.24, 0.03, 0.26); K.ball(0x4f9a48, -0.14, h + 0.09, 0.02, 0.06); K.bar(0xe5484d, [0.22, h, 0.12], [0.22, h + 0.2, 0.12], 0.008, 0.008, 5); }
    K.ball(0x4f9a48, 0.35, 0.07, 0.34, 0.07); K.ball(0x5fae52, -0.35, 0.07, 0.34, 0.07);
  }
  return { body: K.geometry(), glass: G.geometry() };
}

// Fábrica e comércio: prédio ao fundo, pátio na frente, vagas à esquerda e doca à direita (lots.js).
const CX = -0.46, BW = 1.96, BD = 0.6, BZ = -0.35, FRONT = BZ + BD / 2;
/** Pátio de asfalto com vagas, faixa amarela da doca e plataforma. @param {Kit} K @param {number} docks */
function yard(K, docks) {
  K.box(0xbdb9ae, 0, 0.008, 0.01, 3.08, 0.016, 1.4); K.box(0x59616c, 0, 0.014, 0.03, 2.98, 0.02, 1.32);
  K.box(0xc9c5ba, CX, 0.024, FRONT + 0.05, BW, 0.02, 0.12); // calçada na porta
  for (let i = 0; i <= SPOTS.length; i++) K.box(WHITE, SPOTS[0].x + 0.14 - i * 0.28, 0.025, 0.29, 0.014, 0.004, 0.4);
  for (let i = 0; i < docks; i++) { const x = DOCKS[i].x; for (const s of [-0.17, 0.17]) K.box(0xf2c230, x + s, 0.025, 0.08, 0.016, 0.004, 0.76); K.box(DARK, x, 0.07, -0.315, 0.26, 0.05, 0.02); }
  K.box(0xa9a59a, 1.04, 0.06, -0.5, 0.86, 0.12, 0.34); // plataforma na altura da carroceria
  for (const x of [0.66, 1.42]) K.bar(GRAY, [x, 0.1, -0.38], [x, 0.42, -0.38], 0.014, 0.014, 5);
}
export function factory() {
  const K = kit(), G = kit(), h = 0.42; yard(K, 1);
  K.box(0xd9b98a, CX, h / 2, BZ, BW, h, BD); K.box(0xf59e0b, CX, h - 0.04, BZ, BW + 0.02, 0.08, BD + 0.02); K.box(0x9a6a34, CX, 0.05, BZ, BW + 0.02, 0.07, BD + 0.02);
  K.box(0xf59e0b, 1.04, 0.43, -0.46, 0.88, 0.03, 0.42);
  for (let i = 0; i < 5; i++) { // telhado em dente de serra, com vidro no lado de pé
    const x = CX - BW / 2 + (i + 0.5) * (BW / 5), s = new THREE.Shape(); s.moveTo(-BW / 10, 0); s.lineTo(BW / 10, 0); s.lineTo(BW / 10, 0.16); s.closePath();
    K.add(new THREE.ExtrudeGeometry(s, { depth: BD, bevelEnabled: false }).translate(x, h, BZ - BD / 2), 0xc96f22);
    G.box(WHITE, x + BW / 10 + 0.002, h + 0.08, BZ, 0.012, 0.1, BD * 0.82);
  }
  for (const [x, t] of [[-1.3, 0.96], [-1.04, 0.82]]) { K.bar(0xb5583a, [x, 0.3, BZ - 0.18], [x, t, BZ - 0.18], 0.075, 0.055, 10); K.bar(0xf2efe8, [x, t - 0.12, BZ - 0.18], [x, t - 0.05, BZ - 0.18], 0.064, 0.062, 10); }
  K.box(DARK, 0.26, 0.13, FRONT, 0.3, 0.24, 0.02); K.box(DOOR, -0.28, 0.1, FRONT, 0.12, 0.18, 0.02);
  for (let i = 0; i < 4; i++) G.box(WHITE, -1.3 + i * 0.26, 0.24, FRONT, 0.16, 0.1, 0.02);
  return { body: K.geometry(), glass: G.geometry() };
}

export function market() {
  const K = kit(), G = kit(), h = 0.38; yard(K, 2);
  K.box(0xf3f6f8, CX, h / 2, BZ, BW, h, BD); K.box(0x0284c7, CX, h, BZ, BW + 0.05, 0.09, BD + 0.05); K.box(0x7dd3fc, CX, h + 0.05, BZ, BW - 0.1, 0.012, BD - 0.1);
  K.box(0x0284c7, 1.04, 0.43, -0.46, 0.88, 0.03, 0.42);
  for (let i = 0; i < 9; i++) K.box(i % 2 ? WHITE : 0xe5383b, CX - BW / 2 + (i + 0.5) * (BW / 9), 0.28, FRONT + 0.06, BW / 9, 0.022, 0.16, [0.4, 0, 0]);
  G.box(WHITE, CX, 0.13, FRONT, BW * 0.92, 0.2, 0.02); K.box(0x0369a1, CX, 0.13, FRONT + 0.012, 0.03, 0.22, 0.01);
  K.box(GRAY, 0.2, h + 0.11, BZ - 0.08, 0.26, 0.12, 0.2); K.box(GRAY, -1.1, h + 0.09, BZ - 0.08, 0.18, 0.08, 0.18);
  K.box(0xffc53d, CX, h + 0.16, BZ + 0.18, 0.34, 0.14, 0.05); K.ball(DARK, CX - 0.1, h + 0.07, BZ + 0.18, 0.03); K.ball(DARK, CX + 0.1, h + 0.07, BZ + 0.18, 0.03); // carrinho no letreiro
  return { body: K.geometry(), glass: G.geometry() };
}

export function mall() {
  const K = kit(), G = kit(), h = 0.54; yard(K, 2);
  for (const s of [-1, 1]) { const x = CX + s * 0.58, t = h - (s > 0 ? 0.06 : 0); K.box(0xe8e9fb, x, t / 2, BZ, 0.82, t, BD); K.box(s > 0 ? 0x4f52d8 : 0x6366f1, x, t, BZ, 0.86, 0.08, BD + 0.04); G.box(WHITE, x, 0.13, FRONT, 0.68, 0.17, 0.02); K.box(0xf472b6, x, 0.29, FRONT + 0.02, 0.52, 0.09, 0.03); K.box(GRAY, x, t + 0.09, BZ - 0.1, 0.26, 0.1, 0.22); }
  G.box(WHITE, CX, 0.29, BZ + 0.03, 0.34, 0.58, BD); G.add(new THREE.CylinderGeometry(0.18, 0.18, BD, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(CX, 0.58, BZ + 0.03), WHITE);
  K.box(0x6366f1, 1.04, 0.43, -0.46, 0.88, 0.03, 0.42);
  return { body: K.geometry(), glass: G.geometry() };
}

const wheel = (/** @type {Kit} */ KK, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r) => KK.add(new THREE.CylinderGeometry(r, r, 0.035, 9).rotateX(Math.PI / 2).translate(x, r, z), 0x20242a);
/** Carro olhando para +x; o branco recebe a cor de cada um. */
export function car() {
  const K = kit();
  K.box(WHITE, 0, 0.072, 0, 0.36, 0.07, 0.19); K.box(WHITE, -0.02, 0.142, 0, 0.17, 0.02, 0.15);
  K.add(new THREE.CylinderGeometry(0.1, 0.14, 0.055, 4, 1).rotateY(Math.PI / 4).scale(1.12, 1, 0.86).translate(-0.02, 0.127, 0), 0x18222e);
  for (const x of [-0.11, 0.11]) for (const z of [-0.085, 0.085]) wheel(K, x, z, 0.036);
  for (const z of [-0.065, 0.065]) { K.box(0xfff4c8, 0.181, 0.082, z, 0.006, 0.022, 0.04); K.box(0xb01820, -0.181, 0.082, z, 0.006, 0.022, 0.04); }
  return K.geometry();
}
/** Caminhão de carroceria aberta: as caixas em cima são a carga de verdade. */
export function truck() {
  const K = kit();
  K.box(0xea580c, 0.24, 0.13, 0, 0.17, 0.18, 0.22); K.box(0x18222e, 0.322, 0.165, 0, 0.012, 0.075, 0.18); K.box(0x3a4048, -0.04, 0.05, 0, 0.62, 0.03, 0.16);
  K.box(0xb9854e, -0.1, 0.085, 0, 0.46, 0.035, 0.235); for (const z of [-0.114, 0.114]) K.box(0xf4f6f8, -0.1, 0.125, z, 0.46, 0.05, 0.012); K.box(0xf4f6f8, 0.13, 0.16, 0, 0.012, 0.13, 0.235);
  for (const x of [-0.24, -0.13, 0.22]) for (const z of [-0.1, 0.1]) wheel(K, x, z, 0.045);
  for (const z of [-0.08, 0.08]) K.box(0xfff4c8, 0.327, 0.085, z, 0.006, 0.025, 0.04);
  return K.geometry();
}
export function bus() {
  const K = kit();
  K.box(WHITE, 0, 0.085, 0, 0.64, 0.09, 0.235); K.box(0x1a2430, 0, 0.165, 0, 0.63, 0.075, 0.225); K.box(WHITE, 0, 0.215, 0, 0.64, 0.03, 0.235); K.box(0xe8ecef, -0.08, 0.24, 0, 0.2, 0.025, 0.12);
  for (const x of [-0.2, 0, 0.2]) for (const z of [-0.114, 0.114]) K.box(WHITE, x - 0.09, 0.165, z, 0.014, 0.075, 0.008);
  for (const x of [-0.2, 0.2]) for (const z of [-0.105, 0.105]) wheel(K, x, z, 0.045);
  for (const z of [-0.08, 0.08]) K.box(0xfff4c8, 0.321, 0.075, z, 0.006, 0.025, 0.04);
  return K.geometry();
}

/** Árvores: 0 copa redonda, 1 pinheiro. @param {number} kind */
export function tree(kind) {
  const K = kit(), ico = (/** @type {number} */ r, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ c) => K.add(new THREE.IcosahedronGeometry(r, r > 0.4 ? 1 : 0).scale(1, 0.88, 1).translate(x, y, z), c);
  K.bar(0x7a5638, [0, 0, 0], [0, 0.5, 0], 0.09, 0.06, 5);
  if (kind) for (const [y, r] of [[0.3, 0.52], [0.72, 0.4], [1.1, 0.26]]) K.add(new THREE.ConeGeometry(r, 0.62, 8).translate(0, y + 0.31, 0), y > 1 ? 0x5a9a58 : 0x47854c);
  else { ico(0.46, 0, 0.85, 0, 0x6fae4e); ico(0.32, 0.27, 0.68, 0.14, 0x62a046); ico(0.3, -0.24, 0.7, -0.12, 0x7dbb58); }
  return K.geometry();
}
export function person() { const K = kit(); K.add(new THREE.CylinderGeometry(0.03, 0.045, 0.13, 7).translate(0, 0.065, 0), WHITE); K.add(new THREE.IcosahedronGeometry(0.04, 1).translate(0, 0.165, 0), 0xe0a880); return K.geometry(); }
export function crate() { const K = kit(); K.box(0xdca35a, 0, 0.075, 0, 0.17, 0.15, 0.17); K.box(0xa06a2c, 0, 0.075, 0, 0.176, 0.03, 0.176); K.box(0xf3d9a8, 0, 0.151, 0, 0.05, 0.004, 0.172); return K.geometry(); }
export function stop() {
  const K = kit();
  K.box(0xd6dade, 0, 0.012, 0, 0.42, 0.024, 0.2); for (const x of [-0.18, 0.18]) K.bar(0x5a6470, [x, 0, -0.07], [x, 0.26, -0.07], 0.011, 0.011, 5);
  K.box(0x10b981, 0, 0.27, -0.02, 0.44, 0.022, 0.22); K.box(0xbfe6f2, 0, 0.14, -0.08, 0.36, 0.16, 0.01); K.box(0x8a5a34, 0, 0.07, -0.02, 0.28, 0.018, 0.07);
  K.bar(0x5a6470, [0.27, 0, 0.04], [0.27, 0.42, 0.04], 0.012, 0.012, 5); K.add(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 16).rotateX(Math.PI / 2 - 0.5).translate(0.27, 0.45, 0.05), 0x10b981); K.box(WHITE, 0.27, 0.456, 0.064, 0.08, 0.05, 0.01, [-0.5, 0, 0]);
  return K.geometry();
}
/** Quatro postes, um por entrada do cruzamento. As lâmpadas são desenhadas à parte. */
export const LAMPS = [[-0.33, -0.33, 'NS'], [0.33, 0.33, 'NS'], [-0.33, 0.33, 'EW'], [0.33, -0.33, 'EW']];
export function signal() { const K = kit(); for (const [x, z] of /** @type {[number, number][]} */ (LAMPS)) { K.bar(0x2a3340, [x, 0, z], [x, 0.36, z], 0.014, 0.012, 5); K.box(0x1a2028, x, 0.4, z, 0.1, 0.15, 0.08); } return K.geometry(); }
export function lamppost() { const K = kit(); K.bar(0x4a5460, [0, 0, 0], [0, 0.42, 0], 0.012, 0.009, 5); K.bar(0x4a5460, [0, 0.42, 0], [0, 0.45, -0.14], 0.008, 0.008, 5); K.box(0xfff2cc, 0, 0.44, -0.15, 0.04, 0.014, 0.07); return K.geometry(); }
export function island() { const K = kit(); K.lathe(0xd9d4c6, [[0.22, 0], [0.22, 0.05], [0.19, 0.055]], 22); K.lathe(0x7cb35c, [[0.19, 0.05], [0.1, 0.075], [0, 0.08]], 18); K.bar(0x7a5638, [0, 0.05, 0], [0, 0.2, 0], 0.018, 0.014, 5); K.ball(0x4f9a48, 0, 0.27, 0, 0.12); K.ball(0xf04468, 0.11, 0.09, 0.06, 0.025); K.ball(0xf8c820, -0.09, 0.09, 0.09, 0.025); return K.geometry(); }
export function barrier() { const K = kit(); for (const x of [-0.2, 0.2]) K.box(0x5a6470, x, 0.06, 0, 0.03, 0.12, 0.1); for (let i = 0; i < 6; i++) K.box(i % 2 ? WHITE : 0xe5383b, -0.2 + i * 0.08, 0.14, 0, 0.08, 0.07, 0.025); return K.geometry(); }
