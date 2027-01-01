// city-models.js — as peças 3D da cidade. Medidas em células: 1 = uma célula do mapa.
// Cada prédio tem duas partes: o corpo e as janelas (que acendem de noite).
import * as THREE from 'three';
import { kit } from '../tempestade/src/models.js';
import { SPOTS, RIG } from './lots.js';
import { done } from './city-yards.js';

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

/** Casa por nível: 1 térrea, 2 sobrado, 3 prédio baixo, 4 torre. @param {number} tier @param {number[]} [roof] */
export function home(tier, roof = [0xc4553a, 0xa03f33, 0xb9553f]) {
  const K = kit(), G = kit();
  K.box(0x8fb56a, 0, 0.012, 0, 0.84, 0.024, 0.84); // gramado
  if (tier <= 2) {
    const h = tier === 1 ? 0.24 : 0.4, w = tier === 1 ? 0.54 : 0.58, d = 0.44;
    K.box(WALL, 0, h / 2, -0.04, w, h, d);
    gable(K, roof[tier - 1], 0, h, -0.04, w + 0.08, 0.16, d + 0.06);
    K.box(0xe9dcc6, w * 0.28, h + 0.14, -0.14, 0.07, 0.16, 0.07);
    K.box(DOOR, -0.02, 0.08, d / 2 - 0.035, 0.1, 0.16, 0.02);
    K.box(0xd8cdb8, -0.02, 0.026, 0.31, 0.1, 0.012, 0.22);
    K.ball(0x4f9a48, 0.31, 0.07, 0.3, 0.08); K.ball(0x5fae52, -0.32, 0.06, 0.28, 0.07);
    G.box(WHITE, -0.17, 0.12, d / 2 - 0.038, 0.09, 0.08, 0.02); G.box(WHITE, 0.15, 0.12, d / 2 - 0.038, 0.12, 0.08, 0.02);
    G.box(WHITE, w / 2, 0.12, -0.04, 0.02, 0.08, 0.12); G.box(WHITE, -w / 2, 0.12, -0.04, 0.02, 0.08, 0.12);
    if (tier === 2) { windows(G, w, d, 0.28, 3, 2, 0.08, -0.04); K.box(WHITE, 0, 0.205, d / 2 - 0.02, w * 0.9, 0.014, 0.07); }
  } else {
    const t4 = tier === 4, w = t4 ? 0.6 : 0.64, d = t4 ? 0.52 : 0.56, h = t4 ? 0.8 : 0.56, n = t4 ? 5 : 3;
    K.box(t4 ? 0xe9f1ee : 0xf0dfc4, 0, h / 2, -0.04, w, h, d);
    K.box(roof[t4 ? 1 : 2], 0, h + 0.015, -0.04, w + 0.05, 0.035, d + 0.05);
    K.box(t4 ? 0x7d3a30 : 0x99452f, 0, 0.05, -0.04, w + 0.03, 0.1, d + 0.03);
    for (let i = 0; i < n; i++) windows(G, w, d, 0.17 + (i * (h - 0.22)) / Math.max(1, n - 1) * 0.98, 4, 3, 0.085, -0.04);
    K.box(GRAY, 0.14, h + 0.07, -0.12, 0.14, 0.09, 0.12); K.box(DOOR, 0, 0.06, d / 2 - 0.02, 0.12, 0.12, 0.02);
    if (t4) { K.box(0x7cb860, -0.12, h + 0.045, 0.02, 0.24, 0.03, 0.26); K.ball(0x4f9a48, -0.14, h + 0.09, 0.02, 0.06); K.bar(0xe5484d, [0.22, h, 0.12], [0.22, h + 0.2, 0.12], 0.008, 0.008, 5); }
    K.ball(0x4f9a48, 0.35, 0.07, 0.34, 0.07); K.ball(0x5fae52, -0.35, 0.07, 0.34, 0.07);
  }
  return { body: K.geometry(), glass: G.geometry() };
}

// Fábrica e comércio: prédio ao fundo, pátio na frente. Escritos com as vagas à esquerda e espelhados no fim: no jogo a saída é à esquerda (lots.js).
export const CX = -0.72, BW = 1.52, BD = 0.44, BZ = -0.33, FRONT = BZ + BD / 2;
/** Pátio de asfalto com vagas, plataforma e as duas faixas de carga, com setas de sentido único. @param {Kit} K */
export function yard(K, cars = true) {
  K.box(0xbdb9ae, 0, 0.008, 0, 3.08, 0.016, 1.14); K.box(0x59616c, 0, 0.014, 0.02, 2.98, 0.02, 1.09);
  K.box(0xc9c5ba, CX, 0.024, FRONT + 0.02, BW, 0.02, 0.05); // calçada na porta
  if (cars) for (let i = 0; i <= SPOTS.length; i++) K.box(WHITE, SPOTS[0].x + 0.14 - i * 0.28, 0.025, 0.11, 0.014, 0.004, 0.4);
  for (const z of [-0.295, 0.33]) K.box(0xf2c230, 0.86, 0.025, z, 1.24, 0.004, 0.016);
  for (let i = 0; i < 6; i++) K.box(0xf2c230, 0.36 + i * 0.2, 0.025, 0.018, 0.1, 0.004, 0.014); // entre as faixas
  for (const [x, z] of [[1.42, -0.14], [1.42, 0.175], [0.42, 0.175]]) for (const e of [-1, 1]) K.box(WHITE, x, 0.0255, z + e * 0.027, 0.09, 0.004, 0.018, [0, e * 0.65, 0]);
  for (const e of [-1, 1]) { K.box(WHITE, e * 0.027, 0.0255, 0.47, 0.018, 0.004, 0.09, [0, e * 0.65, 0]); K.box(WHITE, 1.14 + e * 0.027, 0.0255, 0.43, 0.018, 0.004, 0.09, [0, -e * 0.65, 0]); } // setas de entrada e de saída
  K.box(0xb9b4a6, 0, -0.1, 0, 3.08, 0.2, 1.14);
  for (const [a, b] of [[-1.5, -0.27], [0.27, 0.73], [1.46, 1.5]]) { K.box(0x59616c, (a + b) / 2, 0.06, 0.545, b - a, 0.09, 0.035); K.box(0xf3efe6, (a + b) / 2, 0.109, 0.545, b - a + 0.012, 0.012, 0.047); } // muro baixo da frente
  for (const [x, c] of [[-0.27, 0x22a05a], [0.27, 0x22a05a], [0.73, 0xd9483b], [1.46, 0xd9483b]]) { K.box(0xf3efe6, x, 0.09, 0.545, 0.055, 0.17, 0.055); K.box(c, x, 0.185, 0.545, 0.06, 0.025, 0.06); } // portões: verde entra, vermelho sai
  K.box(0xa9a59a, 0.85, 0.06, -0.44, 1.26, 0.12, 0.2); // plataforma na altura da carroceria
  for (const x of [0.26, 0.85, 1.44]) K.bar(GRAY, [x, 0.02, -0.49], [x, 0.42, -0.49], 0.014, 0.014, 5);
}
/** Cobertura da plataforma. @param {Kit} K @param {number} color */
export const canopy = (K, color) => K.box(color, 0.85, 0.43, -0.4, 1.28, 0.03, 0.26);
export function factory() {
  const K = kit(), G = kit(), h = 0.42; yard(K);
  K.box(0xd9b98a, CX, h / 2, BZ, BW, h, BD); K.box(0xf59e0b, CX, h - 0.04, BZ, BW + 0.02, 0.08, BD + 0.02); K.box(0x9a6a34, CX, 0.05, BZ, BW + 0.02, 0.07, BD + 0.02);
  canopy(K, 0xf59e0b);
  for (let i = 0; i < 5; i++) { // telhado em dente de serra, com vidro no lado de pé
    const x = CX - BW / 2 + (i + 0.5) * (BW / 5), s = new THREE.Shape(); s.moveTo(-BW / 10, 0); s.lineTo(BW / 10, 0); s.lineTo(BW / 10, 0.16); s.closePath();
    K.add(new THREE.ExtrudeGeometry(s, { depth: BD, bevelEnabled: false }).translate(x, h, BZ - BD / 2), 0xc96f22);
    G.box(WHITE, x + BW / 10 + 0.002, h + 0.08, BZ, 0.012, 0.1, BD * 0.82);
  }
  for (const [x, t] of [[-1.3, 0.96], [-1.04, 0.82]]) { K.bar(0xb5583a, [x, 0.3, BZ - 0.12], [x, t, BZ - 0.12], 0.075, 0.055, 10); K.bar(0xf2efe8, [x, t - 0.12, BZ - 0.12], [x, t - 0.05, BZ - 0.12], 0.064, 0.062, 10); }
  K.box(DARK, -0.1, 0.13, FRONT, 0.3, 0.24, 0.02); K.box(DOOR, -0.36, 0.1, FRONT, 0.12, 0.18, 0.02);
  for (let i = 0; i < 4; i++) G.box(WHITE, -1.36 + i * 0.24, 0.24, FRONT, 0.16, 0.1, 0.02);
  return done(K, G);
}
/** Fazenda: celeiro vermelho, silo e lavoura na frente. */
export function farm() {
  const K = kit(), G = kit(), h = 0.32; yard(K, false);
  K.box(0x8a5a34, -0.86, 0.03, 0.1, 1.3, 0.03, 0.52);
  for (let i = 0; i < 6; i++) { K.box(0x6fae3a, -1.44 + i * 0.23, 0.075, 0.1, 0.1, 0.07, 0.48); K.box(0xf2c230, -1.44 + i * 0.23, 0.118, 0.1, 0.06, 0.02, 0.46); }
  K.box(0xb8382e, -0.38, h / 2, BZ, 1.0, h, BD);
  const roof = new THREE.Shape(); roof.moveTo(-BD / 2 - 0.05, 0); roof.lineTo(-BD / 4, 0.17); roof.lineTo(0, 0.24); roof.lineTo(BD / 4, 0.17); roof.lineTo(BD / 2 + 0.05, 0); roof.closePath();
  K.add(new THREE.ExtrudeGeometry(roof, { depth: 1.08, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-0.92, h, BZ), 0x6b4a3a);
  K.box(WHITE, -0.38, 0.13, FRONT + 0.004, 0.34, 0.26, 0.012); K.box(0xb8382e, -0.38, 0.13, FRONT + 0.012, 0.28, 0.21, 0.01);
  K.bar(0xd7dde2, [-1.13, 0, BZ], [-1.13, 0.56, BZ], 0.17, 0.17, 16); K.bar(0xaab4bc, [-1.13, 0.56, BZ], [-1.13, 0.68, BZ], 0.18, 0.03, 16);
  G.box(WHITE, -0.02, 0.2, FRONT, 0.12, 0.1, 0.02);
  return done(K, G);
}
/** Transportadora: galpão azul com dois portões de carga. */
export function depot() {
  const K = kit(), G = kit(), h = 0.4; yard(K, false);
  K.box(0xe9eef4, CX, h / 2, BZ, BW, h, BD); K.box(0x2563eb, CX, h - 0.05, BZ, BW + 0.02, 0.1, BD + 0.02); K.box(0x1e3a8a, CX, h + 0.02, BZ, BW + 0.05, 0.04, BD + 0.05);
  canopy(K, 0x2563eb);
  for (const x of [-1.2, -0.66]) { K.box(0x9aa6b4, x, 0.13, FRONT + 0.006, 0.42, 0.25, 0.014); for (let i = 0; i < 4; i++) K.box(0x7b8794, x, 0.05 + i * 0.055, FRONT + 0.016, 0.42, 0.008, 0.006); }
  G.box(WHITE, -0.14, 0.15, FRONT, 0.34, 0.16, 0.02);
  K.box(0xffc53d, CX, h + 0.13, BZ + 0.12, 0.42, 0.12, 0.05); K.box(0x2563eb, CX + 0.27, h + 0.11, BZ + 0.12, 0.1, 0.09, 0.05); // caminhãozinho no letreiro
  for (const x of [-0.12, 0.12, 0.27]) K.ball(DARK, CX + x, h + 0.06, BZ + 0.12, 0.03);
  K.box(0xe5383b, -1.3, 0.09, 0.14, 0.09, 0.14, 0.09); K.box(DARK, -1.3, 0.17, 0.14, 0.1, 0.02, 0.1); // bomba de combustível
  return done(K, G);
}

export function market() {
  const K = kit(), G = kit(), h = 0.38; yard(K);
  K.box(0xf3f6f8, CX, h / 2, BZ, BW, h, BD); K.box(0x0284c7, CX, h, BZ, BW + 0.05, 0.09, BD + 0.05); K.box(0x7dd3fc, CX, h + 0.05, BZ, BW - 0.1, 0.012, BD - 0.1);
  canopy(K, 0x0284c7);
  for (let i = 0; i < 9; i++) K.box(i % 2 ? WHITE : 0xe5383b, CX - BW / 2 + (i + 0.5) * (BW / 9), 0.28, FRONT + 0.05, BW / 9, 0.022, 0.14, [0.4, 0, 0]);
  G.box(WHITE, CX, 0.13, FRONT, BW * 0.92, 0.2, 0.02); K.box(0x0369a1, CX, 0.13, FRONT + 0.012, 0.03, 0.22, 0.01);
  K.box(GRAY, -0.12, h + 0.11, BZ - 0.08, 0.26, 0.12, 0.2); K.box(GRAY, -1.1, h + 0.09, BZ - 0.08, 0.18, 0.08, 0.18);
  K.box(0xffc53d, CX, h + 0.16, BZ + 0.18, 0.34, 0.14, 0.05); K.ball(DARK, CX - 0.1, h + 0.07, BZ + 0.18, 0.03); K.ball(DARK, CX + 0.1, h + 0.07, BZ + 0.18, 0.03); // carrinho no letreiro
  return done(K, G);
}

export function mall() {
  const K = kit(), G = kit(), h = 0.54; yard(K);
  for (const s of [-1, 1]) { const x = CX + s * 0.38, t = h - (s > 0 ? 0.06 : 0); K.box(0xe8e9fb, x, t / 2, BZ, 0.76, t, BD); K.box(s > 0 ? 0x4f52d8 : 0x6366f1, x, t, BZ, 0.8, 0.08, BD + 0.04); G.box(WHITE, x, 0.13, FRONT, 0.68, 0.17, 0.02); K.box(0xf472b6, x, 0.29, FRONT + 0.02, 0.52, 0.09, 0.03); K.box(GRAY, x, t + 0.09, BZ - 0.1, 0.26, 0.1, 0.22); }
  G.box(WHITE, CX, 0.29, BZ + 0.03, 0.34, 0.58, BD); G.add(new THREE.CylinderGeometry(0.18, 0.18, BD, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(CX, 0.58, BZ + 0.03), WHITE);
  canopy(K, 0x6366f1);
  return done(K, G);
}

const wheel = (/** @type {Kit} */ KK, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r) => KK.add(new THREE.CylinderGeometry(r, r, 0.035, 9).rotateX(Math.PI / 2).translate(x, r, z), 0x20242a);
/** Carro olhando para +x; o branco recebe a cor de cada um. */
export function car() {
  const K = kit();
  K.box(WHITE, 0, 0.072, 0, 0.36, 0.07, 0.19); K.box(WHITE, -0.02, 0.142, 0, 0.17, 0.02, 0.15);
  K.add(new THREE.CylinderGeometry(0.1, 0.14, 0.055, 4, 1).rotateY(Math.PI / 4).scale(1.12, 1, 0.86).translate(-0.02, 0.127, 0), 0x18222e);
  for (const x of [-0.11, 0.11]) for (const z of [-0.085, 0.085]) wheel(K, x, z, 0.036);
  for (const z of [-0.065, 0.065]) { K.box(0xfff4c8, 0.181, 0.082, z, 0.006, 0.022, 0.04); K.box(0xb01820, -0.181, 0.082, z, 0.006, 0.022, 0.04); }
  return K.geometry().scale(1.06, 1, 0.83);
}
/** Caminhão de carroceria aberta: as caixas em cima são a carga de verdade. */
/** @param {number} [cab] cor da cabine */
export function truck(cab = 0xea580c) {
  const K = kit();
  K.box(cab, 0.24, 0.13, 0, 0.17, 0.18, 0.22); K.box(0x18222e, 0.322, 0.165, 0, 0.012, 0.075, 0.18); K.box(0x3a4048, -0.04, 0.05, 0, 0.62, 0.03, 0.16);
  K.box(0xb9854e, -0.1, 0.085, 0, 0.46, 0.035, 0.235); for (const z of [-0.114, 0.114]) K.box(0xf4f6f8, -0.1, 0.125, z, 0.46, 0.05, 0.012); K.box(0xf4f6f8, 0.13, 0.16, 0, 0.012, 0.13, 0.235);
  for (const x of [-0.24, -0.13, 0.22]) for (const z of [-0.1, 0.1]) wheel(K, x, z, 0.045);
  for (const z of [-0.08, 0.08]) K.box(0xfff4c8, 0.327, 0.085, z, 0.006, 0.025, 0.04);
  return K.geometry();
}
/** Carreta: cavalo (origem no meio dele) e baú (origem no pino de engate, que fica RIG.pin atrás). */
export function tractor() {
  const K = kit();
  K.box(0x3a4048, 0, 0.055, 0, 0.29, 0.03, 0.15); K.box(0xea580c, 0.075, 0.15, 0, 0.14, 0.2, 0.225); K.box(0xea580c, 0.055, 0.262, 0, 0.1, 0.035, 0.2, [0, 0, 0.18]);
  K.box(0x18222e, 0.143, 0.185, 0, 0.012, 0.08, 0.19); for (const z of [-0.114, 0.114]) K.box(0x18222e, 0.095, 0.185, z, 0.06, 0.06, 0.006); K.box(0xd9dde2, 0.148, 0.08, 0, 0.012, 0.045, 0.21);
  for (const z of [-0.095, 0.095]) { K.bar(0xc8ccd2, [-0.008, 0.1, z], [-0.008, 0.31, z], 0.009, 0.009, 6); K.box(0xfff4c8, 0.155, 0.085, z * 0.85, 0.006, 0.025, 0.04); }
  for (const x of [0.09, -0.04, -0.12]) for (const z of [-0.1, 0.1]) wheel(K, x, z, 0.045);
  return K.geometry();
}
export function trailer() {
  const K = kit(), a = -RIG.rear, b = 0.06, m = (a + b) / 2, w = b - a;
  K.box(0xf4f6f8, m, 0.215, 0, w, 0.225, 0.24); K.box(0xea580c, m, 0.135, 0, w + 0.004, 0.035, 0.244); K.box(0xdfe4ea, m, 0.329, 0, w - 0.03, 0.006, 0.22); K.box(0x3a4048, m, 0.09, 0, w * 0.96, 0.03, 0.12);
  for (let i = 1; i < 6; i++) for (const z of [-0.121, 0.121]) K.box(0xd3d9e0, a + (w * i) / 6, 0.24, z, 0.008, 0.16, 0.004);
  K.box(0xc4cbd3, a - 0.002, 0.22, 0, 0.006, 0.2, 0.012); for (const z of [-0.09, 0.09]) K.box(0xb01820, a - 0.002, 0.095, z, 0.008, 0.02, 0.05);
  for (const x of [-0.5, -0.6, -0.7]) for (const z of [-0.1, 0.1]) wheel(K, x, z, 0.045); for (const z of [-0.08, 0.08]) K.box(0x5a6470, -0.24, 0.045, z, 0.02, 0.09, 0.02);
  return K.geometry();
}
export function bus() {
  const K = kit();
  K.box(WHITE, 0, 0.085, 0, 0.88, 0.09, 0.23); K.box(0x1a2430, 0, 0.165, 0, 0.87, 0.075, 0.22); K.box(WHITE, 0, 0.217, 0, 0.88, 0.034, 0.23); for (const x of [-0.24, 0.12]) K.box(0xe8ecef, x, 0.242, 0, 0.2, 0.025, 0.12);
  for (let i = 0; i < 6; i++) for (const z of [-0.112, 0.112]) K.box(WHITE, -0.36 + i * 0.145, 0.165, z, 0.014, 0.075, 0.008);
  for (const x of [-0.27, 0.3]) for (const z of [-0.1, 0.1]) wheel(K, x, z, 0.047); for (const x of [0.37, 0]) K.box(0x9fb6c4, x, 0.125, 0.113, 0.07, 0.15, 0.008);
  for (const z of [-0.08, 0.08]) { K.box(0xfff4c8, 0.441, 0.075, z, 0.006, 0.025, 0.04); K.box(0xb01820, -0.441, 0.08, z, 0.006, 0.025, 0.035); }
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
export function person() { const K = kit(); K.add(new THREE.CylinderGeometry(0.03, 0.045, 0.13, 7).translate(0, 0.065, 0), WHITE); K.add(new THREE.IcosahedronGeometry(0.04, 1).translate(0, 0.165, 0), 0xe0a880); return K.geometry().scale(0.8, 0.8, 0.8); }
export function crate() { const K = kit(); K.box(0xdca35a, 0, 0.075, 0, 0.17, 0.15, 0.17); K.box(0xa06a2c, 0, 0.075, 0, 0.176, 0.03, 0.176); K.box(0xf3d9a8, 0, 0.151, 0, 0.05, 0.004, 0.172); return K.geometry(); }
export function stop() {
  const K = kit();
  K.box(0xd6dade, 0, 0.012, 0, 0.42, 0.024, 0.2); for (const x of [-0.18, 0.18]) K.bar(0x5a6470, [x, 0, -0.07], [x, 0.26, -0.07], 0.011, 0.011, 5);
  K.box(0x10b981, 0, 0.27, -0.02, 0.44, 0.022, 0.22); K.box(0xbfe6f2, 0, 0.14, -0.08, 0.36, 0.16, 0.01); K.box(0x8a5a34, 0, 0.07, -0.02, 0.28, 0.018, 0.07);
  K.bar(0x5a6470, [0.27, 0, 0.04], [0.27, 0.42, 0.04], 0.012, 0.012, 5); K.add(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 16).rotateX(Math.PI / 2 - 0.5).translate(0.27, 0.45, 0.05), 0x10b981); K.box(WHITE, 0.27, 0.456, 0.064, 0.08, 0.05, 0.01, [-0.5, 0, 0]);
  return K.geometry();
}
/** Quatro postes, um por entrada do cruzamento. As lâmpadas são desenhadas à parte. */
export const LAMPS = [[-0.39, -0.39, 'NS'], [0.39, 0.39, 'NS'], [-0.39, 0.39, 'EW'], [0.39, -0.39, 'EW']];
export function signal() { const K = kit(); for (const [x, z] of /** @type {[number, number][]} */ (LAMPS)) { K.bar(0x2a3340, [x, 0, z], [x, 0.36, z], 0.014, 0.012, 5); K.box(0x1a2028, x, 0.4, z, 0.1, 0.15, 0.08); } return K.geometry(); }
export function lamppost() { const K = kit(); K.bar(0x4a5460, [0, 0, 0], [0, 0.42, 0], 0.012, 0.009, 5); K.bar(0x4a5460, [0, 0.42, 0], [0, 0.45, -0.14], 0.008, 0.008, 5); K.box(0xfff2cc, 0, 0.44, -0.15, 0.04, 0.014, 0.07); return K.geometry(); }
export function island() { const K = kit(); K.lathe(0xd9d4c6, [[0.22, 0], [0.22, 0.05], [0.19, 0.055]], 22); K.lathe(0x7cb35c, [[0.19, 0.05], [0.1, 0.075], [0, 0.08]], 18); K.bar(0x7a5638, [0, 0.05, 0], [0, 0.2, 0], 0.018, 0.014, 5); K.ball(0x4f9a48, 0, 0.27, 0, 0.12); K.ball(0xf04468, 0.11, 0.09, 0.06, 0.025); K.ball(0xf8c820, -0.09, 0.09, 0.09, 0.025); return K.geometry(); }
export function barrier() { const K = kit(); for (const x of [-0.24, 0.24]) K.box(0x5a6470, x, 0.06, 0, 0.03, 0.12, 0.1); for (let i = 0; i < 6; i++) K.box(i % 2 ? WHITE : 0xe5383b, -0.24 + i * 0.096, 0.14, 0, 0.096, 0.07, 0.025); return K.geometry(); }
