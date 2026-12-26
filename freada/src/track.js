// track.js — transforma o traçado real do circuito em metros e acha as curvas:
// onde começa, o ponto mais fechado (tangência) e onde acaba.
import { F1_SHAPES } from '../../tampinha/src/f1-shapes.js';

/** @type {{ id: string, name: string, shape: string, km: number }[]} */
export const CIRCUITS = [
  { id: 'interlagos', name: '🇧🇷 Interrios', shape: 'br-1940', km: 4.309 },
  { id: 'monza', name: '🇮🇹 Monzinha', shape: 'it-1922', km: 5.793 },
  { id: 'silverstone', name: '🇬🇧 Pedraprata', shape: 'gb-1948', km: 5.891 },
  { id: 'spielberg', name: '🇦🇹 Spielberra', shape: 'at-1969', km: 4.318 },
  { id: 'suzuka', name: '🇯🇵 Suzuqui', shape: 'jp-1962', km: 5.807 },
];

export const STEP = 3; // metros entre pontos
/** a linha de corrida abre a curva: raio um pouco maior que o do meio da pista */
const LINE = 1.3;

/** @param {[number, number][]} pts */
function spline(pts) {
  /** @type {{x:number,y:number}[]} */
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < 10; k++) {
      const t = k / 10, t2 = t * t, t3 = t2 * t;
      const f = (/** @type {number} */ j) =>
        0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      out.push({ x: f(0), y: f(1) });
    }
  }
  return out;
}

/** @typedef {{ start: number, apex: number, end: number, radius: number, side: number }} Corner */

/**
 * @param {string} id
 * @param {number} [part] 0 = largada oficial; 1 a 3 = começa em outra reta da
 * pista (a maior de cada terço), para os trechos curtos não serem sempre iguais
 * @returns {ReturnType<typeof buildFrom>}
 */
export function buildCircuit(id, part = 0) {
  const T = buildFrom(id, 0);
  if (!part) return T;
  const third = T.length / 3;
  let best = 0, gap = -1;
  T.corners.forEach((c, i) => {
    if (Math.min(2, Math.floor(c.end / third)) !== part - 1) return;
    const next = T.corners[i + 1];
    const g = (next ? next.start : T.length + T.corners[0].start) - c.end;
    if (g > gap) { gap = g; best = c.end; }
  });
  // anda um pouco mais se a largada ainda pegar o rabo da curva
  let out = T;
  for (let k = 6; k <= 60; k += 6) {
    out = buildFrom(id, (Math.round(best / STEP) + k) % T.n);
    if (out.corners[0].start > 60) break;
  }
  return out;
}

/** @param {string} id @param {number} shift quantos pontos a largada anda para a frente */
function buildFrom(id, shift) {
  const def = CIRCUITS.find((c) => c.id === id) || CIRCUITS[0];
  const raw = spline(F1_SHAPES[def.shape]);
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = def.km * 1000, scale = length / cum[raw.length];
  const n = Math.round(length / STEP);
  /** @type {{x:number,y:number}[]} */
  const pts = [];
  for (let i = 0, j = 0; i < n; i++) {
    const s = (i / n) * cum[raw.length];
    while (cum[j + 1] < s) j++;
    const a = raw[j], b = raw[(j + 1) % raw.length], t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    pts.push({ x: (a.x + (b.x - a.x) * t) * scale, y: (a.y + (b.y - a.y) * t) * scale });
  }
  const at = (/** @type {number} */ i) => pts[((i % n) + n) % n];
  // o traçado vem de poucos pontos e sai com "quinas": média com os vizinhos arredonda
  for (let pass = 0; pass < 3; pass++) {
    const old = pts.map((p) => ({ ...p }));
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, sum = 0;
      for (let k = -6; k <= 6; k++) {
        const q = old[(i + k + n) % n], w = 7 - Math.abs(k);
        x += q.x * w; y += q.y * w; sum += w;
      }
      pts[i] = { x: x / sum, y: y / sum };
    }
  }
  pts.push(...pts.splice(0, shift));
  const dir = (/** @type {number} */ i) => Math.atan2(at(i + 1).y - at(i - 1).y, at(i + 1).x - at(i - 1).x);
  const heading = pts.map((_, i) => dir(i));
  const W = 7; // pontos para cada lado (~20 m) ao medir a curvatura
  const radius = pts.map((_, i) => {
    let d = dir(i + W) - dir(i - W);
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return { r: Math.abs(d) < 1e-4 ? 1e5 : ((2 * W * STEP) / Math.abs(d)) * LINE, side: Math.sign(d) };
  });

  // curvas: trechos com raio pequeno
  /** @type {Corner[]} */
  const corners = [];
  for (let i = 0; i < n; i++) {
    if (radius[i].r > 190) continue;
    let j = i, apex = i;
    while (j + 1 < n && radius[j + 1].r <= 190 && radius[j + 1].side === radius[i].side) {
      j++;
      if (radius[j].r < radius[apex].r) apex = j;
    }
    const r = radius[apex].r;
    let a = apex, b = apex;
    while (a > i && radius[a - 1].r < r * 1.45) a--;
    while (b < j && radius[b + 1].r < r * 1.45) b++;
    const c = { start: a * STEP, apex: apex * STEP, end: (b + 4) * STEP, radius: r, side: radius[apex].side };
    const prev = corners[corners.length - 1];
    // curvas coladas viram uma só (ex.: chicane): vale a mais fechada
    if (prev && c.start - prev.end < 45) {
      prev.end = c.end;
      if (c.radius < prev.radius) { prev.radius = c.radius; prev.apex = c.apex; prev.side = c.side; }
    } else if (j - i >= 3) corners.push(c);
    i = j;
  }

  /** posição e direção em uma distância s */
  const pose = (/** @type {number} */ s) => {
    const f = ((s % length) + length) % length / (length / n);
    const i = Math.floor(f), t = f - i, a = at(i), b = at(i + 1);
    // a direção gira aos poucos entre um ponto e outro, sem degraus
    const h = heading[((i % n) + n) % n], d = heading[(((i + 1) % n) + n) % n] - h;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: h + Math.atan2(Math.sin(d), Math.cos(d)) * t };
  };
  return { def, pts, n, length, corners, pose };
}
/** @typedef {ReturnType<typeof buildCircuit>} Circuit */

/** Uma reta (para a arrancada), no mesmo formato de um circuito. @param {number} length @returns {Circuit} */
export function buildStrip(length) {
  return {
    def: { id: 'reta', name: 'Reta', shape: '', km: length / 1000 },
    pts: [{ x: 0, y: 0 }, { x: length, y: 0 }], n: 2, length, corners: [],
    pose: (s) => ({ x: s, y: 0, a: 0 }),
  };
}
