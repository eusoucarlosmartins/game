// world.js — o percurso, sem tela nenhuma. Tudo é medido ao longo da estrada:
// s = metros desde a largada, off = metros para a direita do meio. Um percurso
// é só uma receita (`Course`); `loadCourse` troca o mundo inteiro.
export const STEP = 2;
export const SEA = -2.4;

/** @typedef {{ x: number, z: number, a: number }} Pose */
/** @typedef {'areia' | 'sal' | 'molhado' | 'concreto' | 'madeira' | 'agua'} Floor */
/** @typedef {'dunas' | 'salina' | 'cais' | 'patio' | 'quebramar' | 'ponte' | 'farol'} Place */
/** @typedef {{ to: number, kind: Place, name: string, half: number, wave?: number }} Zone */
/** @typedef {{ s: number, off: number }} Spot */
/** @typedef {{ id: string, name: string, emoji: string, from: Spot, to: Spot, place: string, soft?: number, heavy?: boolean }} Job */
/** @typedef {{ s: number, len: number, off: number, w: number, h: number, deck?: number }} Ramp */
/** @typedef {{ s0: number, s1: number, plank: number, off: number }} Gap */
/** @typedef {[Kind, number, number, number?, Move?]} Put */
/** @typedef {{ amp: number, w: number, ph: number }} Move vai e vem atravessando a pista */
/** @typedef {{ bends: [number, number][], zones: Zone[], ramps: Ramp[], gaps: Gap[], jobs: Job[], put: Put[], cranes: number[], pieces?: [number, number][], look?: string, wind?: number }} Course */

/** O que cada tipo de trecho tem: piso, se é aberto (sem mureta) e se é mar dos dois lados. @type {Record<Place, { floor: Floor, open: boolean, sea: boolean }>} */
export const PLACE = {
  dunas: { floor: 'areia', open: true, sea: false }, salina: { floor: 'sal', open: true, sea: false },
  cais: { floor: 'molhado', open: false, sea: false }, patio: { floor: 'concreto', open: false, sea: false },
  quebramar: { floor: 'molhado', open: false, sea: true }, ponte: { floor: 'madeira', open: false, sea: true }, farol: { floor: 'concreto', open: false, sea: true },
};

/** @type {Pose[]} */ export let PTS = [];
export let LENGTH = 0;
/** @type {Zone[]} */ export let ZONES = [];
/** Rampas: sobem h metros em len e acabam no ar. deck: continuam planas mais um tanto. @type {Ramp[]} */ export let RAMPS = [];
/** Buracos. A tábua do lado dá para passar devagar, sem pular. @type {Gap[]} */ export let GAPS = [];
/** Entregas: pega a carga em `from`, entrega em `to`. A última é a do farol. @type {Job[]} */ export let JOBS = [];
/** @type {Thing[]} */ export let THINGS = [];
/** Peças douradas para a oficina. @type {{ id: number, s: number, off: number, x: number, y: number, z: number }[]} */ export let PIECES = [];
/** @type {Course} */ export let COURSE;
export let WIND = 0;
/** quanto de duna, salina, farol e mar há em cada ponto @type {Record<'dune' | 'salt' | 'rise' | 'left' | 'right', Float32Array>} */
let MIX;
const mix = (/** @type {Float32Array} */ a, /** @type {number} */ s) => { const k = Math.max(0, Math.min(a.length - 1.001, s / STEP)), i = Math.floor(k); return a[i] + (a[i + 1] - a[i]) * (k - i); };

/** Ponto da estrada. @param {number} s @returns {Pose} */
export function pose(s) {
  const k = Math.max(0, Math.min(LENGTH - 0.001, s)) / STEP, i = Math.floor(k), t = k - i, p = PTS[i], q = PTS[i + 1], over = s - Math.max(0, Math.min(LENGTH, s));
  const a = p.a + (q.a - p.a) * t;
  return { x: p.x + (q.x - p.x) * t + Math.cos(a) * over, z: p.z + (q.z - p.z) * t + Math.sin(a) * over, a };
}
/** @param {number} s @param {number} off */
export function at(s, off) { const p = pose(s); return { x: p.x - Math.sin(p.a) * off, z: p.z + Math.cos(p.a) * off, a: p.a }; }

/** Onde um ponto do mundo cai na estrada. @param {number} x @param {number} z @param {number} hint s de antes */
export function locate(x, z, hint) {
  const c = Math.round(hint / STEP), from = Math.max(0, c - 14), to = Math.min(PTS.length - 1, c + 14);
  let best = from, d = Infinity;
  for (let i = from; i <= to; i++) { const e = (PTS[i].x - x) ** 2 + (PTS[i].z - z) ** 2; if (e < d) { d = e; best = i; } }
  const p = PTS[best], dx = x - p.x, dz = z - p.z;
  let s = best * STEP + dx * Math.cos(p.a) + dz * Math.sin(p.a), off = -dx * Math.sin(p.a) + dz * Math.cos(p.a);
  // entre um ponto e outro a direção muda: refina, para ser o inverso exato de `at` mesmo longe do meio
  for (let i = 0; i < 2; i++) { const q = pose(s), ex = x - q.x, ez = z - q.z; s += ex * Math.cos(q.a) + ez * Math.sin(q.a); off = -ex * Math.sin(q.a) + ez * Math.cos(q.a); }
  return { s, off };
}

/** suave de 0 a 1 @param {number} t */
export const smooth = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/** @param {number} s */
export const zoneAt = (s) => ZONES.find((z) => s < z.to) || ZONES[ZONES.length - 1];
/** Trecho aberto, sem mureta? @param {number} s */
export const isOpen = (s) => PLACE[zoneAt(s).kind].open;
/** Quanto dá para sair da trilha (m). Vai fechando antes da mureta, para ninguém ser puxado de repente. @param {number} s */
export function verge(s) {
  const i = ZONES.indexOf(zoneAt(s)), z = ZONES[i], n = ZONES[i + 1], p = ZONES[i - 1];
  if (!PLACE[z.kind].open) return 0;
  return 13 * smooth(Math.min(n && !PLACE[n.kind].open ? z.to - 10 - s : 99, p && !PLACE[p.kind].open ? s - p.to - 10 : 99) / 80);
}
/** Meia largura, com passagem suave entre os trechos. @param {number} s */
export function half(s) {
  const i = ZONES.indexOf(zoneAt(s)), z = ZONES[i], n = ZONES[i + 1];
  return n ? z.half + (n.half - z.half) * smooth((s - z.to + 24) / 24) : z.half;
}

export const PLANK = 1.25;

/** Altura da estrada sem rampas. @param {number} s @param {number} off */
export function road(s, off) {
  const dune = mix(MIX.dune, s), salt = mix(MIX.salt, s);
  let y = 4.5 * mix(MIX.rise, s) + 5 * dune;
  if (dune > 0) {
    y += dune * smooth((s - 30) / 70) * (zoneAt(s).wave || 1) * (1.9 * Math.sin(s / 14) + 0.45 * Math.sin(s / 5.6 + off / 6) + 0.5 * Math.sin(off / 7 + s / 40));
    const out = Math.abs(off) - 12;
    if (out > 0) y += dune * out * out * 0.035;
  }
  if (salt > 0) { const out = Math.abs(off) - 16; if (out > 0) y += salt * out * out * 0.02; }
  return y;
}
/** Quanto o terreno já virou mar, à esquerda e à direita (0 a 1). @param {number} s */
export const coast = (s) => ({ left: mix(MIX.left, s), right: mix(MIX.right, s) });
/** Chão que o triciclo sente. @param {number} s @param {number} off @returns {{ y: number, floor: Floor }} */
export function ground(s, off) {
  for (const g of GAPS) if (s > g.s0 && s < g.s1) return Math.abs(off - g.plank) < PLANK ? { y: road(s, off), floor: 'madeira' } : { y: -12, floor: 'agua' };
  const y = road(s, off);
  for (const r of RAMPS) {
    const t = s - r.s;
    if (t > 0 && t <= r.len + (r.deck || 0) && Math.abs(off - r.off) <= r.w) return { y: y + r.h * Math.min(1, t / r.len), floor: 'madeira' };
  }
  return { y, floor: PLACE[zoneAt(s).kind].floor };
}

export const RING = 6; // raio (m) para pegar ou entregar

/**
 * @typedef {'caixa' | 'barril' | 'container' | 'poste' | 'guindaste' | 'pedra' | 'cone' | 'mato' | 'rolo'} Kind
 * @typedef {{ id: number, kind: Kind, s: number, off: number, x: number, z: number, y: number, a: number, hl: number, hw: number, h: number, hard: boolean, seed: number, base: number, move?: Move }} Thing
 */
/** meio comprimento, meia largura, altura e se é duro (não quebra) @type {Record<Kind, [number, number, number, boolean]>} */
const SHAPE = {
  caixa: [0.55, 0.55, 1.1, false], barril: [0.4, 0.4, 1.1, false], cone: [0.25, 0.25, 0.7, false], mato: [0.6, 0.6, 1.2, false], rolo: [0.55, 0.42, 0.85, false],
  container: [3.05, 1.22, 2.6, true], poste: [0.2, 0.2, 9, true], guindaste: [0.9, 0.9, 30, true], pedra: [1.1, 1.1, 1.5, true],
};
/** Põe um obstáculo que se mexe no lugar em que ele está agora. @param {Thing} o @param {number} time */
export function drift(o, time) {
  if (!o.move) return;
  o.off = o.base + Math.sin(time * o.move.w + o.move.ph) * o.move.amp;
  const p = at(o.s, o.off); o.x = p.x; o.z = p.z; o.y = ground(o.s, o.off).y;
}

/** Troca o percurso. @param {Course} c */
export function loadCourse(c) {
  COURSE = c; ZONES = c.zones; RAMPS = c.ramps; GAPS = c.gaps; JOBS = c.jobs; WIND = c.wind || 0;
  PTS = [];
  let x = 0, z = 0, a = 0;
  for (const [len, deg] of c.bends) {
    const n = Math.round(len / STEP), turn = (deg * Math.PI / 180) / n;
    for (let i = 0; i < n; i++) { PTS.push({ x, z, a }); a += turn / 2; x += Math.cos(a) * STEP; z += Math.sin(a) * STEP; a += turn / 2; }
  }
  PTS.push({ x, z, a });
  LENGTH = (PTS.length - 1) * STEP;

  const n = PTS.length, arr = () => new Float32Array(n);
  MIX = { dune: arr(), salt: arr(), rise: arr(), left: arr(), right: arr() };
  ZONES.forEach((q, k) => {
    const from = k ? ZONES[k - 1].to : 0, prev = ZONES[k - 1], next = ZONES[k + 1], P = PLACE[q.kind], up = (/** @type {number} */ s, /** @type {number} */ w) => (k ? smooth((s - from) / w) : 1), down = (/** @type {number} */ s, /** @type {number} */ w) => (next ? smooth((q.to - s) / w) : 1);
    const walled = (/** @type {Zone | undefined} */ o) => o && !PLACE[o.kind].open, wet = (/** @type {Zone | undefined} */ o) => o && PLACE[o.kind].sea;
    for (let i = 0; i < n; i++) {
      const s = i * STEP, keep = (/** @type {Float32Array} */ m, /** @type {number} */ v) => { m[i] = Math.max(m[i], v); };
      if (q.kind === 'dunas' && s >= from && s < q.to) MIX.dune[i] = up(s, 150) * down(s, 150);
      if (q.kind === 'salina' && s >= from && s < q.to) MIX.salt[i] = up(s, 40) * down(s, 40);
      if (q.kind === 'farol') keep(MIX.rise, smooth((s - from - 30) / 110));
      if (!P.open) keep(MIX.right, (walled(prev) ? (s >= from ? 1 : 0) : smooth((s - from + 60) / 45)) * (!next || walled(next) ? (s < q.to || !next ? 1 : 0) : smooth((q.to + 60 - s) / 45)));
      if (P.sea) keep(MIX.left, (wet(prev) ? (s >= from ? 1 : 0) : smooth((s - from - 10) / 50)) * (!next || wet(next) ? (s < q.to || !next ? 1 : 0) : smooth((q.to - 10 - s) / 50)));
    }
  });

  THINGS = [];
  /** @param {Kind} kind @param {number} s @param {number} off @param {number} [deg] @param {Move} [move] */
  const add = (kind, s, off, deg = 0, move) => {
    const [hl, hw, h, hard] = SHAPE[kind], p = at(s, off);
    THINGS.push({ id: 0, kind, s, off, x: p.x, z: p.z, y: ground(s, off).y, a: p.a + deg * Math.PI / 180, hl, hw, h, hard, seed: (Math.sin(s * 12.9 + off * 78.2) * 43758.5) % 1, base: off, ...(move ? { move } : {}) });
  };
  for (const [k, s, off, deg, move] of c.put) add(k, s, off, deg, move);
  ZONES.forEach((q, k) => { if (q.kind === 'cais' || q.kind === 'quebramar' || q.kind === 'ponte') for (let s = (k ? ZONES[k - 1].to : 0) + 24; s < q.to - 4; s += 42) if (!GAPS.some((g) => s > g.s0 - 1 && s < g.s1 + 1)) add('poste', s, -half(s) - 0.12); });
  for (const s of c.cranes) for (const d of [-7, 7]) { add('guindaste', s + d, half(s) - 0.7); add('guindaste', s + d, -half(s) - 6); }
  THINGS.sort((p, q) => p.s - q.s).forEach((t, i) => { t.id = i; });
  PIECES = (c.pieces || []).map(([s, off]) => ({ s, off, ...at(s, off), y: ground(s, off).y })).sort((p, q) => p.s - q.s).map(({ s, off, x: px, y, z: pz }, id) => ({ id, s, off, x: px, y, z: pz }));
}

/** Itens de uma lista em ordem de s, perto de um ponto. @template {{ s: number }} T @param {T[]} list @param {number} s @param {number} back @param {number} ahead */
export function around(list, s, back, ahead) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].s < s - back) lo = m + 1; else hi = m; }
  const out = [];
  for (; lo < list.length && list[lo].s <= s + ahead; lo++) out.push(list[lo]);
  return out;
}
/** Obstáculos perto. @param {number} s @param {number} back @param {number} ahead */
export const near = (s, back, ahead) => around(THINGS, s, back, ahead);

/** A corrida clássica, a primeira do jogo. @type {Course} */
export const CLASSIC = {
  bends: [
    [120, 0], [130, 60], [60, 0], [150, -95], [50, 0], [110, 45], // dunas
    [200, 0], [90, -35], [180, 0], [80, 35], [130, 0], // cais
    [80, 50], [90, 0], [100, -70], [60, 20], // pátio
    [160, 0], [140, -30], [160, 25], [90, 0], // quebra-mar
    [120, -40], [70, 0], // farol
  ],
  zones: [
    { to: 600, kind: 'dunas', name: 'Dunas do Sal', half: 14 }, { to: 1300, kind: 'cais', name: 'Cais Velho', half: 9 },
    { to: 1630, kind: 'patio', name: 'Pátio dos Contêineres', half: 13 }, { to: 2180, kind: 'quebramar', name: 'Quebra-mar', half: 6.5 }, { to: 1e9, kind: 'farol', name: 'Farol', half: 11 },
  ],
  ramps: [
    { s: 330, len: 11, off: 0, w: 4, h: 1.7 }, { s: 836, len: 12, off: -4.6, w: 2.6, h: 2.3, deck: 74 }, { s: 1160, len: 10, off: 3, w: 3, h: 1.6 },
    { s: 1505, len: 10, off: -2, w: 3.4, h: 1.7 }, { s: 1780, len: 10, off: 1.4, w: 4.6, h: 1.7 }, { s: 1972, len: 12, off: 1.4, w: 4.6, h: 2.2 },
  ],
  gaps: [{ s0: 1790, s1: 1802, plank: -4.8, off: 1.4 }, { s0: 1984, s1: 1999, plank: -4.8, off: 1.4 }],
  jobs: [
    { id: 'agua', name: 'Água', emoji: '💧', from: { s: 90, off: 0 }, to: { s: 560, off: -5 }, place: 'posto da entrada' },
    { id: 'remedio', name: 'Remédios', emoji: '💊', from: { s: 730, off: 3 }, to: { s: 1265, off: -3 }, place: 'enfermaria do cais' },
    { id: 'lampada', name: 'Lâmpada do farol', emoji: '💡', from: { s: 1420, off: 0 }, to: { s: 2348, off: 0 }, place: 'farol' },
  ],
  cranes: [820, 1010, 1200],
  put: [
  ['pedra', 205, -9], ['pedra', 262, 8], ['pedra', 300, -11], ['pedra', 418, 6], ['pedra', 455, -7], ['barril', 336, 5.6], ['barril', 338, -5.8], ['caixa', 512, 5], ['caixa', 514, 6.4], ['barril', 540, 8],
  // cais: pilhas para desviar
  ['caixa', 680, -3], ['caixa', 681.5, -4.4], ['barril', 690, 5], ['cone', 716, -2], ['container', 790, 5.4, 4], ['barril', 799, 2.6],
  ['caixa', 862, 1.2], ['caixa', 863, 2.6], ['caixa', 861, 5.2], ['barril', 884, 0.6], ['barril', 885, 4], ['container', 905, 5.8, -5], ['caixa', 928, -4],
  ['container', 990, -5.6, 3], ['barril', 998, -2.6], ['caixa', 1040, 4], ['caixa', 1041, 5.3], ['caixa', 1040.6, 2.6], ['container', 1090, -4.4, -4], ['barril', 1130, 6], ['barril', 1190, -5], ['cone', 1215, 1], ['cone', 1220, 3],
  // pátio: corredores entre contêineres
  ['container', 1345, -6.5, 8], ['container', 1352, 6.8, -6], ['container', 1385, 1, 86], ['caixa', 1392, 7], ['caixa', 1393, -6], ['container', 1452, -8, 0], ['container', 1452, 8.4, 0], ['container', 1484, 6.6, 12], ['barril', 1500, 4],
  ['container', 1521, -2, 90], ['container', 1548, 7, 4], ['container', 1560, -7.6, -8], ['caixa', 1584, 0], ['caixa', 1585.2, 1.4], ['barril', 1600, -5],
  // quebra-mar: poucos, porque é estreito
  ['cone', 1770, -1.6], ['cone', 1770, -3.2], ['caixa', 1690, 2.6], ['caixa', 1712, -3], ['barril', 1735, 1], ['caixa', 1850, 3], ['barril', 1876, -3], ['caixa', 1905, 0], ['barril', 1932, 3.6], ['cone', 1962, -1.6], ['cone', 1962, -3.2],
  ['caixa', 2048, -2.6], ['barril', 2074, 2.6], ['caixa', 2110, 0], ['barril', 2145, -3],
],
};
loadCourse(CLASSIC);
