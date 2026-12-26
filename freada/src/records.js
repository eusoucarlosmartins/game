// records.js — melhor tempo por carro/pista/percurso, com o "fantasma" da volta.
const KEY = 'freada-recordes';
/** @typedef {{ time: number, path: number[] }} Record_ (path: posição em m a cada 0,2 s) */

/** @returns {Record<string, Record_>} */
function all() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch { return {}; }
}

/** @param {string} car @param {string} track @param {string} len */
export const recordKey = (car, track, len) => `${car}|${track}|${len}`;

/** @param {string} key @returns {Record_ | null} */
export function getRecord(key) {
  const r = all()[key];
  return r && Number.isFinite(r.time) && Array.isArray(r.path) && r.path.every((n) => Number.isFinite(n)) ? r : null;
}

/** Guarda se for o melhor. Devolve true quando é recorde novo. @param {string} key @param {number} time @param {number[]} path */
export function saveRecord(key, time, path) {
  const best = getRecord(key);
  if (best && best.time <= time) return false;
  const data = all();
  data[key] = { time, path: path.map((n) => Math.round(n)) };
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { return false; }
  return true;
}

/** Onde o fantasma está no tempo t. @param {Record_} r @param {number} t */
export function ghostAt(r, t) {
  const f = Math.max(0, t / 0.2), i = Math.min(r.path.length - 1, Math.floor(f));
  const next = r.path[Math.min(r.path.length - 1, i + 1)];
  return r.path[i] + (next - r.path[i]) * Math.min(1, f - i);
}
