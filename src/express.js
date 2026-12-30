// express.js — o traçado da via expressa: reta ou com curvas, passando por até três pontos
// que o jogador arrasta. Tudo que anda, desenha ou desvia dela usa esta mesma linha.

/** @typedef {import('./state.js').Motorway} Motorway */
/** @typedef {{ x: number, y: number }} Pt */
/** @typedef {{ pts: Pt[], cum: number[], len: number }} Curve */
export const MAX_BENDS = 3;
/** Altura do tabuleiro. */
export const EXPRESS = 0.92;
/** Altura da via expressa a `d` células do começo de um trecho de tamanho `len`; `ends` é o que ela anda no chão em cada ponta. @param {number} d @param {number} len @param {[number, number]} [ends] */
export const expressY = (d, len, [s0, s1] = [0, 0]) => { const k = Math.max(0, Math.min(1, (Math.min(d - s0, len - s1 - d) - 0.45) / Math.min(2.4, (len - s0 - s1 - 0.9) / 2.2))); return k * k * (3 - 2 * k) * EXPRESS; };

/** Curva suave que passa pelos pontos (Catmull-Rom centrípeta, que não faz laço). @param {Pt[]} P @returns {Curve} */
export function smooth(P) {
  /** @type {Pt[]} */ let pts = P;
  if (P.length > 2) {
    const ext = [{ x: 2 * P[0].x - P[1].x, y: 2 * P[0].y - P[1].y }, ...P, { x: 2 * P[P.length - 1].x - P[P.length - 2].x, y: 2 * P[P.length - 1].y - P[P.length - 2].y }];
    pts = [P[0]];
    for (let i = 1; i < ext.length - 2; i++) {
      const [a, b, c, d] = ext.slice(i - 1, i + 3), gap = (/** @type {Pt} */ p, /** @type {Pt} */ q) => Math.max(0.1, Math.sqrt(Math.hypot(q.x - p.x, q.y - p.y)));
      const t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d), n = Math.max(4, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) * 6));
      const mix = (/** @type {Pt} */ p, /** @type {Pt} */ q, /** @type {number} */ u, /** @type {number} */ v, /** @type {number} */ t) => ({ x: (p.x * (v - t) + q.x * (t - u)) / (v - u), y: (p.y * (v - t) + q.y * (t - u)) / (v - u) });
      for (let j = 1; j <= n; j++) {
        const t = t1 + ((t2 - t1) * j) / n, A = mix(a, b, 0, t1, t), B = mix(b, c, t1, t2, t), C = mix(c, d, t2, t3, t);
        pts.push(mix(mix(A, B, 0, t2, t), mix(B, C, t1, t3, t), t1, t2, t));
      }
    }
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, cum, len: cum[cum.length - 1] || 1 };
}

/** @type {WeakMap<Motorway, { via: Pt[] | undefined, c: Curve }>} */ const cache = new WeakMap();
/** Pontos por onde a via passa, no centro das células das pontas. @param {{ a: Pt, b: Pt, via?: Pt[] }} m */
export const knots = (m) => [{ x: m.a.x + 0.5, y: m.a.y + 0.5 }, ...(m.via || []), { x: m.b.x + 0.5, y: m.b.y + 0.5 }];
/** @param {Motorway} m @returns {Curve} */
export function curveOf(m) {
  const had = cache.get(m);
  if (had && had.via === m.via) return had.c;
  const c = smooth(knots(m));
  cache.set(m, { via: m.via, c });
  return c;
}
/** Ponto e direção a `d` células do começo. @param {Curve} c @param {number} d */
export function along(c, d) {
  let lo = 0, hi = c.pts.length - 2;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c.cum[m] <= d) lo = m; else hi = m - 1; }
  const p = c.pts[lo], q = c.pts[lo + 1], l = c.cum[lo + 1] - c.cum[lo] || 1, t = (d - c.cum[lo]) / l, ux = (q.x - p.x) / l, uy = (q.y - p.y) / l;
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, ux, uy };
}
/** Lugar da curva mais perto de um ponto, olhando só de `from` até `to`. @param {Curve} c @param {number} x @param {number} y @param {number} [from] @param {number} [to] */
export function nearest(c, x, y, from = 0, to = c.len) {
  let dist = Infinity, d = from;
  for (let i = 0; i < c.pts.length - 1; i++) {
    if (c.cum[i + 1] < from || c.cum[i] > to) continue;
    const p = c.pts[i], q = c.pts[i + 1], dx = q.x - p.x, dy = q.y - p.y, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1))), h = Math.hypot(x - p.x - dx * t, y - p.y - dy * t);
    if (h < dist) { dist = h; d = c.cum[i] + (c.cum[i + 1] - c.cum[i]) * t; }
  }
  return { d, dist };
}
/** Curva fechada demais para um caminhão? @param {Curve} c */
export function tooSharp(c) {
  for (let d = 0; d + 1 <= c.len; d += 0.25) { const p = along(c, d), q = along(c, d + 1); if (p.ux * q.ux + p.uy * q.uy < 0.42) return true; }
  return false;
}

/** Bolinhas para arrastar: as que já existem e, no meio de cada trecho, uma para criar curva nova. @param {Motorway} m @returns {{ x: number, y: number, k: number, ghost: boolean, d: number }[]} */
export function handles(m) {
  const c = curveOf(m), via = m.via || [], at = [0, ...via.map((p) => nearest(c, p.x, p.y).d), c.len], out = via.map((p, i) => ({ x: p.x, y: p.y, k: i, ghost: false, d: at[i + 1] }));
  if (via.length < MAX_BENDS) for (let i = 0; i < at.length - 1; i++) if (at[i + 1] - at[i] > 1.6) { const d = (at[i] + at[i + 1]) / 2, p = along(c, d); out.push({ x: p.x, y: p.y, k: i, ghost: true, d }); }
  return out;
}
/** Pontos da via com a bolinha arrastada até (x, y); perto da reta, a curva some. @param {Motorway} m @param {{ k: number, ghost: boolean }} h @param {number} x @param {number} y @returns {Pt[]} */
export function bendTo(m, h, x, y) {
  const via = [...(m.via || [])], p = { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
  via.splice(h.k, h.ghost ? 0 : 1, p);
  const K = knots({ ...m, via }), a = K[h.k], b = K[h.k + 2], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  if (t > 0 && t < 1 && Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / Math.sqrt(l2) < 0.22) via.splice(h.k, 1);
  return via;
}
