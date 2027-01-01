// stars.js — estrelas dos cenários (vencer, no tempo e com poucas ruas) e o recorde de cada um.
import { SCENARIO_BY_ID } from './config.js';

const KEY = 'traffic-architect-stars';

/**
 * Tempo máximo para 3 estrelas. Nas fases de aguentar, ninguém termina antes da
 * hora marcada; ali vale quem fecha a meta até 15 s depois dela.
 * @param {string} id
 */
export function timeFor3(id) {
  const sc = SCENARIO_BY_ID[id];
  return sc ? Math.max(sc.par, sc.goal.survive ? sc.goal.survive + 15 : 0) : 0;
}

/** @param {string} id @param {number} seconds */
export function starsFor(id, seconds) {
  const sc = SCENARIO_BY_ID[id];
  if (!sc) return 1;
  const best = timeFor3(id);
  if (seconds <= best) return 3;
  if (seconds <= best * 1.6) return 2;
  return 1;
}

/** Estrelas de um recorde: vencer, no tempo e com poucas ruas. Recorde antigo (sem `eco`) segue a regra de tempo com que foi ganho. @param {string} id @param {{ stars?: number, time: number, eco?: boolean }} r */
const starsOf = (id, r) => Math.max(r.stars || 1, r.eco === undefined ? starsFor(id, r.time) : 1 + Number(r.time <= timeFor3(id)) + Number(r.eco));

/** Recordes. As estrelas são refeitas pelo tempo guardado: se a regra ficou mais justa, quem já ganhou recebe. @returns {Record<string, { stars: number, time: number, eco?: boolean }>} */
export function bestStars() {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    for (const [id, r] of Object.entries(all)) if (r && r.time > 0 && Object.hasOwn(SCENARIO_BY_ID, id)) r.stars = starsOf(id, r);
    return all;
  } catch {
    return {};
  }
}

/**
 * Guarda a vitória. As três estrelas podem vir em partidas diferentes.
 * @param {string} id @param {number} seconds @param {boolean} [eco] venceu com poucas ruas?
 */
export function recordWin(id, seconds, eco) {
  const all = bestStars(), prev = all[id] ? { ...all[id] } : null;
  const now = { stars: 1, time: Math.round(seconds), eco };
  now.stars = eco === undefined ? starsFor(id, seconds) : 1 + Number(seconds <= timeFor3(id)) + Number(eco);
  const next = prev ? join(id, prev, now) : now;
  const better = !prev || next.stars > prev.stars || next.time < prev.time;
  if (better || next.eco !== prev?.eco) {
    all[id] = next;
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* sem armazenamento */ }
  }
  return { stars: eco === undefined ? now.stars : next.stars, best: better, prev };
}
/** O melhor de dois recordes da mesma fase. @param {string} id @param {{ stars: number, time: number, eco?: boolean }} a @param {{ stars: number, time: number, eco?: boolean }} b */
function join(id, a, b) {
  const r = { stars: Math.max(a.stars, b.stars), time: Math.min(a.time, b.time), eco: a.eco === undefined && b.eco === undefined ? undefined : Boolean(a.eco || b.eco) };
  r.stars = starsOf(id, r);
  return r;
}

/** Junta recordes vindos de outro aparelho: fica o melhor de cada fase. Só aceita fases que existem e valores possíveis. @param {any} other @returns {number} estrelas a mais */
export function mergeStars(other) {
  if (!other || typeof other !== 'object') return 0;
  const all = bestStars();
  let gain = 0, changed = false;
  for (const [id, r] of Object.entries(other)) {
    if (!Object.hasOwn(SCENARIO_BY_ID, id) || !r) continue;
    const stars = Math.floor(Number(r.stars)), time = Math.round(Number(r.time)), prev = all[id];
    if (!(stars >= 1 && stars <= 3) || !(time >= 0 && Number.isFinite(time))) continue;
    const theirs = { stars, time, eco: typeof r.eco === 'boolean' ? r.eco : undefined }, next = prev ? join(id, prev, theirs) : theirs;
    if (prev && next.stars === prev.stars && next.time === prev.time && next.eco === prev.eco) continue;
    gain += next.stars - (prev?.stars || 0);
    all[id] = next;
    changed = true;
  }
  if (changed) try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { return 0; }
  return gain;
}

/** @param {number} n */
export const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
