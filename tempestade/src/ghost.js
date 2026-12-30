// ghost.js — a sua melhor corrida de cada fase, para correr contra ela. Fica só neste aparelho.
const KEY = 'tempestade-fantasma:', STEP = 0.25;
/** @typedef {{ time: number, p: number[] }} Ghost p: s, off e altura, em decímetros, a cada 0,25 s */

/** Anota a corrida enquanto ela acontece. */
export function recorder() {
  /** @type {number[]} */ const p = [];
  return { p, /** @param {import('./sim.js').Game} R */ note(R) { while (p.length / 3 <= R.time / STEP && p.length < 7200) p.push(Math.round(R.t.s * 10), Math.round(R.t.off * 10), Math.round(R.t.y * 10)); } };
}
/** @param {any} g @returns {Ghost | null} */
export function check(g) {
  return g && Number.isFinite(g.time) && g.time > 0 && Array.isArray(g.p) && g.p.length >= 6 && g.p.length <= 7200 && g.p.length % 3 === 0 && g.p.every((/** @type {unknown} */ v) => Number.isInteger(v) && Math.abs(/** @type {number} */ (v)) < 1e6) ? { time: g.time, p: g.p } : null;
}
/** @param {string} id */
export function load(id) { try { return check(JSON.parse(localStorage.getItem(KEY + id) || 'null')); } catch { return null; } }
/** Guarda só se foi mais rápida. @param {string} id @param {number} time @param {number[]} p */
export function keep(id, time, p) {
  const old = load(id); if (old && old.time <= time) return false;
  try { localStorage.setItem(KEY + id, JSON.stringify({ time: Math.round(time * 100) / 100, p })); return true; } catch { return false; } // sem espaço: o jogo segue sem fantasma
}
/** Onde o fantasma estava no instante t. @param {Ghost} g @param {number} t @returns {{ s: number, off: number, y: number } | null} */
export function where(g, t) {
  const k = t / STEP, i = Math.floor(k), n = g.p.length / 3; if (t < 0 || i >= n - 1) return null;
  const f = k - i, a = i * 3, mix = (/** @type {number} */ j) => (g.p[a + j] + (g.p[a + 3 + j] - g.p[a + j]) * f) / 10;
  return { s: mix(0), off: mix(1), y: mix(2) };
}
/** Diferença de tempo para o fantasma no ponto s: negativa = você está na frente. @param {Ghost} g @param {number} s @param {number} t */
export function gapAt(g, s, t) {
  const n = g.p.length / 3, d = s * 10; let i = 0; while (i < n - 1 && g.p[(i + 1) * 3] < d) i++;
  if (i >= n - 1) return null; const a = g.p[i * 3], b = g.p[i * 3 + 3];
  return t - (i + (b > a ? Math.max(0, d - a) / (b - a) : 0)) * STEP;
}
/** Apaga todos os fantasmas deste aparelho. */
export function clear() { try { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k); } catch { /* sem acesso */ } }
