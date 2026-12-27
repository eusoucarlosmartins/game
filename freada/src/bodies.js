// bodies.js — os carros em 3D: carroceria arredondada calculada a partir de
// poucas medidas de cada modelo (inspirada no tipo do carro, sem marcas), com
// vidros, faróis, para-lamas e rodas de raios.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Medidas em metros, x para a frente. rear/front: ponta traseira e dianteira;
 * tl: altura e largura da lanterna; roof: altura do teto; belt: linha da cintura; nose: altura do bico; cabin: base
 * do vidro traseiro, começo e fim do teto, base do para-brisa; bar: lanterna de ponta a ponta.
 * @typedef {{ rear: number, front: number, w: number, roof: number, belt: number, nose: number, tail: number,
 *   cabin: [number, number, number, number], low: number, r: number, spokes: number, flare: number,
 *   lamp: 'fino' | 'alto' | 'redondo', tl: [number, number], bar?: boolean, clad?: boolean, race?: boolean, wing?: number, dark?: boolean }} Body
 */
/** @type {Record<string, Body>} */
export const BODIES = {
  kwid: { rear: -1.86, front: 1.86, w: 0.84, roof: 1.56, belt: 1.0, nose: 0.86, tail: 0.98, cabin: [-1.8, -1.45, 0.2, 0.92], low: 0.27, r: 0.34, spokes: 5, flare: 0.03, tl: [0.2, 0.3], lamp: 'fino', clad: true },
  mobi: { rear: -1.8, front: 1.82, w: 0.83, roof: 1.54, belt: 1.0, nose: 0.88, tail: 0.98, cabin: [-1.77, -1.55, 0.18, 0.88], low: 0.24, r: 0.33, spokes: 6, flare: 0.02, tl: [0.36, 0.2], lamp: 'alto' },
  gol: { rear: -1.94, front: 1.96, w: 0.86, roof: 1.49, belt: 0.95, nose: 0.79, tail: 0.94, cabin: [-1.88, -1.42, 0.16, 0.98], low: 0.22, r: 0.33, spokes: 7, flare: 0.02, tl: [0.25, 0.32], lamp: 'alto' },
  onix: { rear: -2.02, front: 2.06, w: 0.88, roof: 1.47, belt: 0.95, nose: 0.76, tail: 0.95, cabin: [-1.95, -1.35, 0.14, 1.05], low: 0.21, r: 0.335, spokes: 5, flare: 0.025, tl: [0.17, 0.42], lamp: 'fino' },
  polo: { rear: -1.99, front: 2.04, w: 0.89, roof: 1.46, belt: 0.94, nose: 0.78, tail: 0.94, cabin: [-1.92, -1.45, 0.16, 1.02], low: 0.2, r: 0.34, spokes: 10, flare: 0.025, tl: [0.17, 0.4], lamp: 'fino', bar: true },
  sandero: { rear: -2.0, front: 2.02, w: 0.89, roof: 1.48, belt: 0.95, nose: 0.8, tail: 0.95, cabin: [-1.93, -1.5, 0.16, 1.0], low: 0.18, r: 0.35, spokes: 10, flare: 0.04, tl: [0.24, 0.3], lamp: 'alto', dark: true, wing: 0 },
  rally2: { rear: -2.0, front: 2.04, w: 0.92, roof: 1.4, belt: 0.93, nose: 0.76, tail: 0.94, cabin: [-1.93, -1.45, 0.12, 1.0], low: 0.2, r: 0.35, spokes: 8, flare: 0.09, tl: [0.15, 0.42], lamp: 'fino', race: true, wing: 0.42 },
  stock: { rear: -2.24, front: 2.24, w: 0.95, roof: 1.28, belt: 0.84, nose: 0.62, tail: 0.88, cabin: [-1.62, -0.85, 0.02, 0.95], low: 0.11, r: 0.34, spokes: 5, flare: 0.05, tl: [0.1, 0.4], lamp: 'fino', race: true, bar: true, wing: 0.42 },
  cup: { rear: -2.12, front: 2.14, w: 0.94, roof: 1.25, belt: 0.8, nose: 0.6, tail: 0.82, cabin: [-1.98, -0.42, 0.02, 0.92], low: 0.1, r: 0.34, spokes: 10, flare: 0.06, tl: [0.08, 0.36], lamp: 'redondo', race: true, bar: true, wing: 0.5 },
};
/** @param {string} id */
export const bodyOf = (id) => (Object.hasOwn(BODIES, id) ? BODIES[id] : BODIES.gol);
export const AXLE = 1.3, TRACK = 0.8; // eixos em ±1,3 m; meio da roda a 0,8 m do centro

const smooth = (/** @type {number} */ t) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** curva suave que passa por pontos [x, y] @param {number[][]} p @param {number} x */
function along(p, x) {
  if (x <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * smooth((x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]));
  return p[p.length - 1][1];
}

/** Malha a partir de uma grade de pontos. @param {number[][][]} rows @param {boolean} [flip] */
function grid(rows, flip = false) {
  const n = rows[0].length, pos = rows.flat(2), idx = [];
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < n; j++) {
    const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
    if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const range = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
/** @param {number} x @param {number} y @param {number} z @param {number} w @param {number} h @param {number} d */
function box(x, y, z, w, h, d) { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z); g.deleteAttribute('uv'); return g; }
/** bloco de cantos redondos (pow menor = mais quadrado) @param {number} x @param {number} y @param {number} z @param {number} w @param {number} h @param {number} d @param {number} [pow] */
function pebble(x, y, z, w, h, d, pow = 0.4) {
  const g = new THREE.SphereGeometry(1, 12, 8), p = g.attributes.position;
  g.deleteAttribute('uv');
  const f = (/** @type {number} */ v) => (Math.sign(v) * Math.abs(v) ** pow) / 2;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)) * w, f(p.getY(i)) * h, f(p.getZ(i)) * d);
  g.computeVertexNormals();
  return g.translate(x, y, z);
}
/** @param {THREE.BufferGeometry[]} list */
const merge = (list) => mergeGeometries(list);

/**
 * Peças de um modelo, juntas por material.
 * @param {Body} b
 */
export function buildBody(b) {
  const [x0, x1, x2, x3] = b.cabin, mid = 0.5 * (x3 + b.front);
  const archR = b.r + (b.race ? 0.045 : 0.065), wheelY = b.r, H0 = b.race ? 0.11 : 0.17; // H0: altura do ombro arredondado
  // ---- casco ----
  const end = (/** @type {number} */ x) => Math.max(0, (x - (b.front - 0.42)) / 0.42, (b.rear + 0.26 - x) / 0.26) ** 2.4; // arredonda as pontas
  const topAt = (/** @type {number} */ x) => along([[b.rear, b.tail - 0.02], [x0, b.belt], [x3 - 0.1, b.belt], [mid, (b.belt + b.nose) / 2 + 0.05], [b.front, b.nose]], x) - end(x) * 0.07;
  const near = (/** @type {number} */ x) => Math.min(Math.abs(x - AXLE), Math.abs(x + AXLE));
  const wide = (/** @type {number} */ x) => b.w * (1 - end(x) * (x > 0 ? 0.13 : 0.07)) + b.flare * smooth(1.5 - near(x) / 0.42);
  const lowAt = (/** @type {number} */ x) => { const d = near(x); return Math.max(b.low + end(x) * 0.08, d < archR ? wheelY + Math.sqrt(archR * archR - d * d) : 0); };
  /** para-lama mais alto que o capô nos carros baixos */
  const rise = (/** @type {number} */ x) => Math.max(0, wheelY + archR + H0 + 0.03 - topAt(x)) * smooth(1.75 - near(x) / 0.36);
  /** altura da lataria num ponto do capô @param {number} x @param {number} z */
  const deck = (x, z) => { const w = wide(x), h = H0; return topAt(x) + rise(x) * smooth((Math.abs(z) / w - 0.42) / 0.38) - h + h * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(z) / w), 3.2)), 1 / 3.2) + 0.02 * (1 - (z / w) ** 2); };
  const xs = [...range(b.rear, b.front, 52), ...[-AXLE - archR, -AXLE + archR, AXLE - archR, AXLE + archR].flatMap((x) => [x - 0.004, x + 0.004])].filter((x) => x >= b.rear && x <= b.front).sort((p, q) => p - q);
  const ring = (/** @type {number} */ x) => {
    const w = wide(x), sh = topAt(x) + rise(x) - H0, low = Math.min(lowAt(x), sh - 0.02), half = [];
    // de baixo para cima: soleira para dentro, vinco na porta, ombro arredondado
    for (const t of [0, 0.12, 0.3, 0.5, 0.68, 0.84, 1]) {
      const y = low + (sh - low) * t, k = Math.max(0, Math.min(1, (y - b.low) / (sh - b.low)));
      half.push([y, w * (0.93 + 0.07 * smooth(k * 1.7)) - 0.018 * smooth((k - 0.62) * 6) * (1 - smooth((k - 0.8) * 5))]);
    }
    for (const t of [0.72, 0.86, 0.94, 0.985].reverse()) half.push([deck(x, w * t), w * t]);
    for (const t of [0.5, 0.25]) half.push([deck(x, w * t), w * t]);
    return [...half.map(([y, z]) => [x, y, z]), [x, deck(x, 0), 0], ...half.slice().reverse().map(([y, z]) => [x, y, -z])];
  };
  const rows = xs.map(ring), paint = [grid(rows)], dark = [], glass = [], light = [], red = [], metal = [], stripe = [];
  const cap = (/** @type {number[][]} */ open, /** @type {boolean} */ front) => {
    const [px, py, pz] = open[0], r = [[px, py - 0.015, 0], [px, py - 0.012, pz * 0.6], ...open, [px, py - 0.012, -pz * 0.6], [px, py - 0.015, 0]]; // fecha por baixo
    const c = [r[0][0] + (front ? 0.05 : -0.03), (r[0][1] + r[(r.length - 1) / 2][1]) / 2, 0];
    return grid([r, r.map((p) => [p[0] + (c[0] - p[0]) * 0.8, c[1] + (p[1] - c[1]) * 0.86, p[2] * 0.9]), r.map((p) => [c[0], c[1] + (p[1] - c[1]) * 0.05, p[2] * 0.05])], !front);
  };
  paint.push(cap(rows[rows.length - 1], true), cap(rows[0], false));
  // assoalho e caixas de roda
  dark.push(box((b.rear + b.front) / 2, b.low + 0.08, 0, b.front - b.rear - 0.3, 0.12, 1.24), box((b.rear + 0.3 + x3) / 2, (b.low + b.belt) / 2, 0, x3 - b.rear - 0.3, b.belt - b.low - 0.2, 1.1), box((x3 + b.front) / 2 - 0.15, (b.low + b.nose) / 2 - 0.03, 0, b.front - x3 - 0.3, b.nose - b.low - 0.2, 1.1));
  const strip = (/** @type {number} */ a, /** @type {number} */ c, /** @type {(x: number) => number} */ lo, /** @type {(x: number) => number} */ hi, /** @type {(x: number) => number} */ z, n = 14) =>
    [1, -1].map((s) => grid(range(a, c, n).map((x) => [[x, lo(x), s * z(x)], [x, hi(x), s * z(x)]]), s < 0));
  // saias laterais e arcos (plástico escuro no aventureiro)
  dark.push(...strip(-AXLE + archR, AXLE - archR, () => b.low - 0.015, () => b.low + (b.clad ? 0.16 : 0.07), (x) => wide(x) * 0.985 + (b.clad ? 0.012 : 0)));
  if (b.clad || b.race) for (const ax of [-AXLE, AXLE]) for (const s of [1, -1]) {
    const arch = range(0.05, Math.PI - 0.05, 16).map((t) => [archR - 0.005, archR + 0.055].map((r) => { const x = ax + Math.cos(t) * r; return [x, wheelY + Math.sin(t) * r, s * (wide(x) + 0.012)]; }));
    (b.clad ? dark : paint).push(grid(arch, s > 0));
  }
  // ---- cabine ----
  const base = b.belt - 0.05, N = 3.6;
  const roofAt = (/** @type {number} */ x) => { // pontas quase retas, teto levemente abaulado
    const t = x < x1 ? (x - x0) / (x1 - x0) : x > x2 ? (x3 - x) / (x3 - x2) : 1, k = Math.max(0, Math.min(1, t));
    const soft = k < 0.8 ? k * 1.08 : 0.864 + 0.136 * Math.sin(((k - 0.8) / 0.2) * Math.PI / 2);
    return base + (b.roof - base) * (soft - 0.02 * ((x - (x1 + x2) / 2) / (x2 - x1)) ** 2 * (k >= 1 ? 1 : 0));
  };
  const cabW = (/** @type {number} */ x) => b.w * (0.955 - 0.05 * smooth((x - x2) / (x3 - x2)) - 0.05 * smooth((x1 - x) / (x1 - x0 + 0.01)));
  const tumble = (/** @type {number} */ y) => 1 - 0.2 * ((y - base) / (b.roof - base));
  const sideZ = (/** @type {number} */ x, /** @type {number} */ y) => { const f = Math.min(1, (y - base) / Math.max(0.01, roofAt(x) - base)); return cabW(x) * tumble(y) * Math.pow(Math.max(0, 1 - Math.pow(f, N * 1.6)), 1 / N); };
  const cxs = [...range(x0, x1, 14), ...range(x1, x2, 8).slice(1), ...range(x2, x3, 14).slice(1)];
  const shell = cxs.map((x) => {
    const H = Math.max(0.012, roofAt(x) - base), half = [];
    for (const f of [0, 0.25, 0.5, 0.7, 0.82, 0.9, 0.95, 0.98, 0.995]) half.push([base + H * f, sideZ(x, base + H * f)]);
    const last = half[half.length - 1][1];
    for (const t of [0.75, 0.4]) half.push([base + H * (0.995 + 0.02 * (1 - t)), last * t]);
    return [...half.map(([y, z]) => [x, y, z]), [x, base + H * 1.018, 0], ...half.slice().reverse().map(([y, z]) => [x, y, -z])];
  });
  paint.push(grid(shell));
  const OUT = 0.016;
  const pillar = (x1 + x2) / 2 + 0.12;
  const pane = (/** @type {number} */ a, /** @type {number} */ c) => {
    for (const s of [1, -1]) glass.push(grid(range(a, c, 14).map((x) => range(0, 1, 5).map((t) => { const y = base + 0.085 + Math.max(0.004, (roofAt(x) - base) * 0.86 - 0.085) * t; return [x, y, s * (sideZ(x, y) + OUT)]; })), s < 0));
  };
  const reach = (/** @type {number} */ a, /** @type {number} */ c, /** @type {number} */ h) => { for (let i = 0; i <= 40; i++) { const x = a + ((c - a) * i) / 40; if (roofAt(x) - base > h) return x; } return c; };
  if (!b.race) for (const s of [1, -1]) dark.push(grid([pillar - 0.05, pillar + 0.05].map((x) => range(0, 1, 5).map((t) => { const y = base + 0.085 + ((roofAt(x) - base) * 0.86 - 0.085) * t; return [x, y, s * (sideZ(x, y) + OUT * 0.9)]; })), s < 0)); // coluna preta
  pane(reach(x0, x1, 0.27) + 0.07, pillar - 0.03); pane(pillar + 0.03, reach(x3, x2, 0.15) - 0.05);
  const topZ = (/** @type {number} */ x, /** @type {number} */ k) => { const y = base + (roofAt(x) - base) * 0.96; return sideZ(x, y) * k; };
  const screen = (/** @type {number} */ a, /** @type {number} */ c, /** @type {number} */ sx, /** @type {number} */ k) => glass.push(grid(range(a, c, 10).map((x) => range(1, -1, 8).map((t) => [x + sx * OUT, base + (roofAt(x) - base) * (1.01 - 0.02 * t * t) + OUT, topZ(x, t * k)]))));
  screen(x2 - 0.02, x3 - 0.05, 1, 0.9);
  const hatch = x1 - x0;
  screen(x0 + hatch * 0.24, x1 - 0.02 - hatch * 0.08, -1, 0.86);
  if (b.dark) dark.push(grid(range(x1 + 0.05, x2 - 0.05, 8).map((x) => range(1, -1, 8).map((t) => [x, base + (roofAt(x) - base) * (1.018 - 0.022 * t * t) + 0.006, topZ(x, t * 0.98)]))));
  // ---- frente ----
  const fx = (/** @type {number} */ z) => b.front + 0.05 - 0.1 * Math.abs(z / b.w) ** 2.5;
  const face = (/** @type {number} */ z0, /** @type {number} */ z1, /** @type {number} */ y0, /** @type {number} */ y1, out = 0.02, n = 8) => grid(range(z1, z0, n).map((z) => [[fx(z) + out, y0, z], [fx(z) + out - 0.012, y1, z]]));
  const hz = b.w * 0.7, hy = b.nose - 0.12, lowY = b.low + 0.09;
  if (b.lamp !== 'redondo') dark.push(face(-hz + 0.14, hz - 0.14, hy - 0.045, hy + 0.045, 0.012)); // grade entre os faróis
  dark.push(face(-0.52, 0.52, lowY, lowY + (b.race ? 0.17 : 0.15), 0.014)); // entrada de ar
  metal.push(box(b.front + 0.062, lowY + 0.21, 0, 0.012, b.race ? 0.012 : 0.09, 0.36));
  for (const s of [1, -1]) {
    dark.push(pebble(b.front - 0.06, lowY + 0.08, s * b.w * 0.76, 0.16, 0.13, 0.2)); // nicho do farol de neblina
    if (b.lamp === 'redondo') {
      dark.push(pebble(b.front - 0.17, hy + 0.05, s * (hz - 0.02), 0.3, 0.27, 0.3, 0.9));
      light.push(pebble(b.front - 0.135, hy + 0.055, s * (hz - 0.02), 0.27, 0.23, 0.24, 0.95));
    } else {
      const h = b.lamp === 'alto' ? 0.15 : 0.095;
      dark.push(pebble(b.front - 0.15, hy + 0.03, s * (hz + 0.005), 0.36, h + 0.02, 0.37, 0.6));
      light.push(pebble(b.front - 0.145, hy + 0.03, s * (hz + 0.005), 0.375, h - 0.012, 0.33, 0.6));
    }
  }
  // ---- traseira ----
  const bx = b.rear, [th, tw] = b.tl, ty = b.tail - 0.13 - th / 2, tz = b.w * 0.96 - tw / 2;
  for (const s of [1, -1]) {
    dark.push(pebble(bx + 0.05, ty, s * tz, 0.21, th + 0.03, tw + 0.03));
    red.push(pebble(bx + 0.04, ty, s * tz, 0.215, th, tw));
    metal.push(pebble(bx + 0.036, ty - th * 0.22, s * (tz - tw * 0.12), 0.216, Math.min(0.05, th * 0.25), tw * 0.5)); // ré
  }
  if (b.bar) red.push(box(bx - 0.045, ty + 0.01, 0, 0.03, 0.03, tz * 1.8));
  if (!b.race) { // difusor de plástico, tampa e luz de freio no alto
    dark.push(pebble(bx + 0.04, b.low + 0.13, 0, 0.22, 0.17, b.w * 1.72, 0.3), box(bx - 0.032, b.low + 0.36, 0, 0.012, 0.012, b.w * 1.3), box(bx - 0.05, ty + 0.06, 0, 0.03, 0.025, 0.22));
    red.push(box(x1 - 0.165, b.roof - 0.045, 0, 0.012, 0.02, 0.3));
    const w0 = x0 + (x1 - x0) * 0.24, tilt = Math.atan2(b.roof - base, x1 - x0), arm = box(0.12, 0, 0, 0.3, 0.018, 0.02);
    dark.push(arm.rotateZ(tilt).translate(w0 - 0.02, roofAt(w0) + 0.02, 0));
  } else dark.push(pebble(bx + 0.05, b.low + 0.09, 0, 0.3, 0.16, b.w * 1.5, 0.3), ...[-0.45, -0.15, 0.15, 0.45].map((z) => box(bx - 0.06, b.low + 0.06, z, 0.2, 0.14, 0.015)));
  metal.push(box(bx - 0.042, b.race ? ty - 0.17 : ty - 0.05, 0, 0.02, 0.1, 0.36)); // placa
  for (const z of b.race ? [-0.16, 0.16] : [0.5]) { const g = new THREE.CylinderGeometry(0.04, 0.04, 0.14, 12).rotateZ(Math.PI / 2).translate(bx - 0.04, b.low + 0.07, z); g.deleteAttribute('uv'); metal.push(g); }
  // retrovisores, maçanetas, frestas das portas
  for (const s of [1, -1]) {
    paint.push(pebble(x3 - 0.3, b.belt + 0.07, s * (b.w + 0.09), 0.13, 0.14, 0.21, 0.6));
    dark.push(box(x3 - 0.3, b.belt + 0.02, s * (b.w - 0.01), 0.05, 0.03, 0.14));
    for (const x of b.race ? [pillar] : [pillar, x3 - 0.22, Math.max(-AXLE + archR + 0.1, x1 + 0.35)]) dark.push(grid(range(b.low + 0.12, b.belt - 0.16, 4).map((y) => { const k = (y - b.low) / (b.belt - 0.17 - b.low), z = s * (wide(x) * (0.93 + 0.07 * smooth(k * 1.7)) + 0.004); return [[x - 0.006, y, z], [x + 0.006, y, z]]; }), s > 0));
    if (!b.race) dark.push(box(pillar - 0.12, b.belt - 0.13, s * (b.w + 0.004), 0.15, 0.025, 0.02));
  }
  // aerofólio: nos hatches, uma aba no teto; nos de corrida, asa
  if (b.wing !== undefined) {
    if (b.wing > 0) {
      const top = (b.rear < -2.05 ? b.tail : b.roof - 0.16) + b.wing * 0.75, wx = b.rear + 0.12;
      dark.push(box(wx, top, 0, 0.36, 0.035, b.w * 1.86), box(wx - 0.16, top + 0.04, 0, 0.05, 0.05, b.w * 1.86));
      for (const s of [1, -1]) dark.push(box(wx - 0.02, top - 0.03, s * b.w * 0.93, 0.42, 0.17, 0.025), box(wx + 0.12, (top + b.tail) / 2, s * 0.45, 0.07, top - b.tail + 0.12, 0.035));
      dark.push(box(b.front - 0.06, b.low - 0.005, 0, 0.3, 0.025, b.w * 1.86)); // lâmina na frente
    } else dark.push(box(x1 - 0.12, b.roof - 0.03, 0, 0.26, 0.035, b.w * 1.32));
  } else paint.push(box(x1 - 0.06, b.roof - 0.045, 0, 0.2, 0.03, b.w * 1.24));
  if (b.race) for (const z of [-0.2, 0.2]) {
    stripe.push(grid(range(x3 + 0.02, b.front - 0.12, 12).map((x) => [z + 0.09, z - 0.09].map((q) => [x, deck(x, q) + 0.008, q]))));
    stripe.push(grid(range(x1 + 0.02, x2 - 0.04, 8).map((x) => [z + 0.09, z - 0.09].map((q) => [x, base + (roofAt(x) - base) * 1.018 + 0.008, q]))));
  }
  const all = { paint, dark, glass, light, red, metal, stripe };
  return /** @type {Record<keyof typeof all, THREE.BufferGeometry | null>} */ (Object.fromEntries(Object.entries(all).map(([k, l]) => [k, l.length ? merge(l) : null])));
}

/** Roda: pneu com ombro redondo, aro, raios, disco e pinça. Eixo em z, lado de fora = +z. @param {Body} b */
export function buildWheel(b) {
  const r = b.r, h = 0.115, rim = r * (b.race ? 0.76 : 0.69), V = (/** @type {number} */ x, /** @type {number} */ y) => new THREE.Vector2(x, y);
  const turn = (/** @type {THREE.Vector2[]} */ p, n = 28) => { /** @type {THREE.BufferGeometry} */ const g = new THREE.LatheGeometry(p, n).rotateX(Math.PI / 2); g.deleteAttribute('uv'); return g; };
  const tyre = turn([V(rim - 0.01, -h), V(r - 0.05, -h - 0.008), V(r - 0.012, -h + 0.025), V(r, -h + 0.05), V(r, h - 0.05), V(r - 0.012, h - 0.025), V(r - 0.05, h + 0.008), V(rim - 0.01, h)]);
  /** @type {THREE.BufferGeometry[]} */
  const parts = [turn([V(rim - 0.025, -h + 0.02), V(rim - 0.025, h - 0.03), V(rim - 0.012, h + 0.004), V(rim + 0.008, h + 0.002)])];
  const double = b.spokes === 10, n = double ? 5 : b.spokes;
  for (let i = 0; i < n; i++) for (const o of double ? [-0.16, 0.16] : [0]) {
    const len = rim - 0.03, g = new THREE.BoxGeometry(len, double ? 0.026 : 0.36 / n, 0.03); g.deleteAttribute('uv');
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const t = p.getX(k) / len + 0.5; p.setY(k, p.getY(k) * (1.25 - 0.5 * t)); p.setZ(k, p.getZ(k) + h - 0.045 + 0.03 * t * t); } // afina e côncavo
    parts.push(g.translate(len / 2 + 0.01, 0, 0).rotateZ((i / n) * Math.PI * 2 + o));
  }
  const cap = new THREE.CylinderGeometry(0.045, 0.055, 0.03, 12).rotateX(Math.PI / 2).translate(0, 0, h - 0.025); cap.deleteAttribute('uv'); parts.push(cap);
  const disc = new THREE.CylinderGeometry(rim * 0.78, rim * 0.78, 0.02, 24).rotateX(Math.PI / 2).translate(0, 0, 0.02); disc.deleteAttribute('uv');
  const caliper = new THREE.BoxGeometry(0.08, 0.16, 0.06).translate(rim * 0.62, 0.02, 0.03); caliper.deleteAttribute('uv');
  const blur = new THREE.RingGeometry(0.05, rim - 0.02, 24, 1).translate(0, 0, h - 0.006);
  return { tyre: merge([tyre]), rim: merge(parts), disc, caliper, blur };
}

/**
 * Carro pronto para a cena. `body` inclina sozinho; as rodas ficam no chão.
 * @param {string} id @param {number} color @param {{ ghost?: boolean, shiny?: boolean }} [opt]
 */
export function buildCar(id, color, { ghost = false, shiny = true } = {}) {
  const b = bodyOf(id), g = new THREE.Group(), body = new THREE.Group(), geo = buildBody(b);
  g.add(body);
  const fade = ghost ? { transparent: true, opacity: 0.3, depthWrite: false } : {};
  const std = (/** @type {THREE.MeshStandardMaterialParameters} */ o) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o, ...fade });
  const paint = shiny && !ghost ? new THREE.MeshPhysicalMaterial({ color, metalness: 0.25, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }) : std({ color, metalness: 0.3, roughness: 0.32 });
  const pale = [0xf8fafc, 0xe5e7eb].includes(color);
  /** @type {Record<string, THREE.Material>} */
  const mats = {
    paint, dark: std({ color: 0x14161b, roughness: 0.62 }), glass: std({ color: 0x0a0f18, metalness: 0.7, roughness: 0.08 }),
    light: ghost ? std({ color: 0xffffff }) : new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d0, emissiveIntensity: 1.1, roughness: 0.1 }),
    red: ghost ? std({ color: 0xff3b2f }) : new THREE.MeshStandardMaterial({ color: 0x8a0f0a, emissive: 0xff2a18, emissiveIntensity: 0.9, roughness: 0.2 }),
    metal: std({ color: 0xc9ced8, metalness: 0.7, roughness: 0.35 }), stripe: std({ color: pale ? 0x9be01a : 0xf8fafc, roughness: 0.4 }),
  };
  for (const [k, geom] of Object.entries(geo)) if (geom) body.add(new THREE.Mesh(geom, mats[k]));
  const w = buildWheel(b), rubber = std({ color: 0x101114, roughness: 0.9 }), alloy = std({ color: b.race ? 0x2b2f38 : b.dark ? 0x565c68 : 0xbfc5cf, metalness: 0.75, roughness: 0.3 }), steel = std({ color: 0x6d727c, metalness: 0.8, roughness: 0.4 }), brake = std({ color: b.race || b.dark ? 0xd4281c : 0x3a3f49, roughness: 0.5 });
  const haze = new THREE.MeshStandardMaterial({ color: alloy.color, metalness: 0.6, roughness: 0.45, transparent: true, opacity: 0, depthWrite: false });
  /** @type {{ hub: THREE.Group, spin: THREE.Group, front: boolean, dir: number }[]} */
  const wheels = [];
  for (const x of [-AXLE, AXLE]) for (const s of [1, -1]) {
    const hub = new THREE.Group(), spin = new THREE.Group(), side = new THREE.Group();
    hub.position.set(x, b.r, s * (TRACK + (b.race ? 0.03 : 0)));
    side.rotation.y = s > 0 ? 0 : Math.PI; // a face bonita sempre para fora
    spin.add(new THREE.Mesh(w.tyre, rubber), new THREE.Mesh(w.rim, alloy));
    side.add(spin, new THREE.Mesh(w.disc, steel), new THREE.Mesh(w.caliper, brake), new THREE.Mesh(w.blur, haze));
    hub.add(side); g.add(hub);
    wheels.push({ hub, spin, front: x > 0, dir: s });
  }
  g.traverse((m) => { if (/** @type {any} */ (m).isMesh && [paint, mats.glass, rubber].includes(/** @type {any} */ (m).material) && !ghost) m.castShadow = true; });
  let turned = 0;
  return {
    group: g, body, spec: b, red: /** @type {THREE.MeshStandardMaterial} */ (mats.red),
    /** Gira as rodas pela distância andada e esterça as da frente. @param {number} dist @param {number} steer */
    roll(dist, steer) {
      const a = Math.max(-3, Math.min(3, dist / b.r));
      turned = (turned + a) % (Math.PI * 2);
      for (const h of wheels) { h.spin.rotation.z = -turned * h.dir; if (h.front) h.hub.rotation.y = steer; }
      // rápido demais para ver os raios: vira um disco borrado
      haze.opacity += (0.7 * smooth((Math.abs(a) - 0.25) / 0.7) - haze.opacity) * 0.2;
    },
  };
}
