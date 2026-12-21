// track.js — geometria da pista: curva suave fechada pela linha do meio,
// distância até a borda, piso em cada ponto e quanto já se andou na volta.
import { SURFACES } from './tracks.js';

/** Curva Catmull-Rom fechada pelos pontos de controle. @param {[number, number][]} pts @param {number} perSeg */
function spline(pts, perSeg) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg, t2 = t * t, t3 = t2 * t;
      const f = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c, /** @type {number} */ d) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  return out;
}

/** @param {import('./tracks.js').TrackDef} def */
export function buildTrack(def) {
  const pts = spline(def.points, Math.max(5, Math.min(24, Math.round(260 / def.points.length))));
  /** distância acumulada até cada ponto */
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = cum[pts.length];
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const pad = def.width + 6;
  return {
    def, pts, cum, length, half: def.width / 2,
    bounds: { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad },
    /** direção da largada */
    startDir: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x),
  };
}
/** @typedef {ReturnType<typeof buildTrack>} Track */

/**
 * Ponto da linha do meio mais perto: distância até ele e posição ao longo da
 * volta (0 até o comprimento total).
 * @param {Track} T @param {number} x @param {number} y
 */
export function nearest(T, x, y) {
  let best = Infinity, bs = 0, bi = 0;
  const n = T.pts.length;
  for (let i = 0; i < n; i++) {
    const a = T.pts[i], b = T.pts[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2));
    const px = a.x + dx * t, py = a.y + dy * t;
    const d = (x - px) ** 2 + (y - py) ** 2;
    if (d < best) { best = d; bi = i; bs = T.cum[i] + Math.sqrt(l2) * t; }
  }
  return { dist: Math.sqrt(best), s: bs, i: bi };
}

/** Está dentro da pista (com a tampinha inteira ou quase)? @param {Track} T @param {number} x @param {number} y @param {number} [r] */
export const onTrack = (T, x, y, r = 0) => nearest(T, x, y).dist <= T.half - r * 0.3;

/** A posição s (na volta) está no trecho de from a to (frações; pode dar a volta)? @param {Track} T @param {number} s @param {{from:number,to:number}} r */
export function inRange(T, s, r) {
  const f = (((s / T.length) % 1) + 1) % 1;
  return r.from <= r.to ? f >= r.from && f < r.to : f >= r.from || f < r.to;
}

/**
 * Piso no ponto: poças primeiro, depois trechos de outro piso, depois o da pista.
 * @param {Track} T @param {number} x @param {number} y @param {number} [s] posição na volta (se já souber)
 */
export function surfaceAt(T, x, y, s) {
  for (const p of T.def.patches || []) if (Math.hypot(p.x - x, p.y - y) < p.r) return SURFACES[p.surface];
  if (T.def.segments && T.def.segments.length) {
    const ss = s ?? nearest(T, x, y).s;
    for (const g of T.def.segments) if (inRange(T, ss, g)) return SURFACES[g.surface];
  }
  return SURFACES[T.def.surface];
}

/** Inclinação no ponto (0 = plano). @param {Track} T @param {number} s */
export function gradeAt(T, s) {
  for (const g of T.def.slopes || []) if (inRange(T, s, g)) return g.grade;
  return 0;
}

/**
 * Ponto mais perto, procurando primeiro perto do último ponto conhecido
 * (bem mais rápido); se ficar longe, procura na pista toda.
 * @param {Track} T @param {number} x @param {number} y @param {number} hint
 */
export function nearestNear(T, x, y, hint) {
  const n = T.pts.length;
  let best = Infinity, bs = 0, bi = hint;
  for (let k = -24; k <= 24; k++) {
    const i = (((hint + k) % n) + n) % n;
    const a = T.pts[i], b = T.pts[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2));
    const d = (x - a.x - dx * t) ** 2 + (y - a.y - dy * t) ** 2;
    if (d < best) { best = d; bi = i; bs = T.cum[i] + Math.sqrt(l2) * t; }
  }
  if (Math.sqrt(best) > T.half * 2.5) return nearest(T, x, y);
  return { dist: Math.sqrt(best), s: bs, i: bi };
}

/** Ponto da linha do meio a uma distância s da largada (dá a volta). @param {Track} T @param {number} s */
export function pointAt(T, s) {
  const L = T.length;
  s = ((s % L) + L) % L;
  let lo = 0, hi = T.pts.length;
  while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (T.cum[mid] <= s) lo = mid; else hi = mid; }
  const a = T.pts[lo], b = T.pts[(lo + 1) % T.pts.length];
  const seg = T.cum[lo + 1] - T.cum[lo] || 1;
  const t = (s - T.cum[lo]) / seg;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) };
}

/** Diferença de posição na volta, tratando a passagem pela largada. @param {Track} T @param {number} s0 @param {number} s1 */
export function deltaS(T, s0, s1) {
  let d = s1 - s0;
  if (d < -T.length / 2) d += T.length;
  if (d > T.length / 2) d -= T.length;
  return d;
}
