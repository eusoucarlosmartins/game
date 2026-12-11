// stars.js — estrelas dos cenários (1 a 3, pelo tempo até vencer) e o recorde de cada um.
import { SCENARIO_BY_ID } from './config.js';

const KEY = 'traffic-architect-stars';

/** @param {string} id @param {number} seconds */
export function starsFor(id, seconds) {
  const sc = SCENARIO_BY_ID[id];
  if (!sc) return 1;
  if (seconds <= sc.par) return 3;
  if (seconds <= sc.par * 1.6) return 2;
  return 1;
}

/** @returns {Record<string, { stars: number, time: number }>} */
export function bestStars() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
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

/** @param {number} n */
export const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
