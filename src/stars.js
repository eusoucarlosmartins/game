// stars.js — estrelas dos cenários (1 a 3, pelo tempo até vencer) e o recorde de cada um.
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

/** Recordes. As estrelas são refeitas pelo tempo guardado: se a regra ficou mais justa, quem já ganhou recebe. @returns {Record<string, { stars: number, time: number }>} */
export function bestStars() {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    for (const [id, r] of Object.entries(all)) if (r && r.time > 0 && Object.hasOwn(SCENARIO_BY_ID, id)) r.stars = Math.max(r.stars || 1, starsFor(id, r.time));
    return all;
  } catch {
    return {};
  }
}

/** Guarda se for melhor que o recorde. @param {string} id @param {number} seconds */
export function recordWin(id, seconds) {
  const stars = starsFor(id, seconds);
  const all = bestStars();
  const prev = all[id];
  const better = !prev || stars > prev.stars || (stars === prev.stars && seconds < prev.time);
  if (better) {
    all[id] = { stars, time: Math.round(seconds) };
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* sem armazenamento */ }
  }
  return { stars, best: better, prev: prev || null };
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
    if (prev && (prev.stars > stars || (prev.stars === stars && prev.time <= time))) continue;
    gain += stars - (prev?.stars || 0);
    all[id] = { stars, time };
    changed = true;
  }
  if (changed) try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { return 0; }
  return gain;
}

/** @param {number} n */
export const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
