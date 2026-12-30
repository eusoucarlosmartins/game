// progress.js — o que fica guardado: estrelas, garagem, desafio do dia e maratona.
import { LEVELS } from './sim.js';
import { COUNT, REGIONS } from './courses.js';
import { newGarage, readGarage } from './garage.js';

/** @typedef {import('./sim.js').Level} Level */
/** @typedef {{ time: number, stars: number }} Best */
export const KEY = 'tempestade-save';
export const fresh = () => ({
  level: /** @type {Level} */ ('facil'), sound: true, auto: false, q: -1, best: /** @type {Partial<Record<Level, Best>>} */ ({}),
  camp: /** @type {Record<string, Best>} */ ({}), garage: newGarage(), day: { date: '', stars: 0 }, days: 0, run: 0,
});
/** @typedef {ReturnType<typeof fresh>} Save */
const best = (/** @type {any} */ b) => (b && Number.isFinite(b.time) && b.time > 0 && [1, 2, 3].includes(b.stars) ? { time: b.time, stars: b.stars } : null);
/** Lê um progresso guardado, aproveitando só o que faz sentido. @param {any} s @returns {Save} */
export function read(s) {
  const o = fresh();
  if (!s || typeof s !== 'object') return o;
  if (typeof s.level === 'string' && Object.hasOwn(LEVELS, s.level)) o.level = s.level;
  o.sound = s.sound !== false; o.auto = s.auto === true; if ([0, 1, 2].includes(s.q)) o.q = s.q;
  for (const k of /** @type {Level[]} */ (Object.keys(LEVELS))) { const b = best(s.best?.[k]); if (b) o.best[k] = b; }
  for (let n = 0; n < COUNT; n++) for (const f of ['', 'f']) { const id = idOf(n, f === 'f'), b = best(s.camp?.[id]); if (b) o.camp[id] = b; }
  o.garage = readGarage(s.garage);
  if (typeof s.day?.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(s.day.date) && [0, 1, 2, 3].includes(s.day.stars)) o.day = { date: s.day.date, stars: s.day.stars };
  for (const k of /** @type {const} */ (['days', 'run'])) if (Number.isInteger(s[k]) && s[k] > 0) o[k] = Math.min(9999, s[k]);
  return o;
}
export const idOf = (/** @type {number} */ n, forte = false) => `${forte ? 'f' : ''}${Math.floor(n / 10) + 1}-${(n % 10) + 1}`;
const has = (/** @type {Save} */ s, /** @type {number} */ n, forte = false) => !!s.camp[idOf(n, forte)];
/** Região completa? @param {Save} s @param {number} r */
export const regionDone = (s, r, forte = false) => Array.from({ length: 10 }, (_, i) => has(s, r * 10 + i, forte)).every(Boolean);
/** @param {Save} s */
export const regionsDone = (s) => REGIONS.filter((_, r) => regionDone(s, r)).length;
/** @param {Save} s @param {number} n */
export const isOpen = (s, n, forte = false) => (forte ? regionDone(s, Math.floor(n / 10)) && (n % 10 === 0 || has(s, n - 1, true)) : n === 0 || has(s, n - 1));
/** Próxima fase para jogar; na segunda volta quando a primeira acabou. @param {Save} s */
export function next(s) {
  for (const forte of [false, true]) for (let n = 0; n < COUNT; n++) if (!has(s, n, forte)) return { n, forte };
  return { n: COUNT - 1, forte: true };
}
/** @param {Save} s */
export const starsOf = (s) => Object.values(s.camp).reduce((a, b) => a + b.stars, 0);
/** Guarda um resultado e diz quantas peças ele rendeu.
 * @param {Save} s @param {{ id: string, bonus: number }} S @param {{ coins: number, time: number, stars: number }} r @param {Level} level */
export function reward(s, S, r, level) {
  const camp = /^f?\d-\d+$/.test(S.id), old = s.camp[S.id], day = S.id.startsWith('dia-'), date = S.id.slice(4), oldStars = camp ? old?.stars || 0 : day && s.day.date === date ? s.day.stars : 0;
  const fresh2 = camp || day ? Math.max(0, r.stars - oldStars) : 0, mult = (day && s.day.date === date && s.day.stars ? 1 : S.bonus) * { facil: 0.8, normal: 1, dificil: 1.3 }[level];
  const pay = Math.round(r.coins * mult) + (r.stars ? 20 : 0) + fresh2 * (S.id[0] === 'f' || day ? 60 : 40);
  if (camp && r.stars) s.camp[S.id] = { time: Math.min(r.time, old?.time ?? Infinity), stars: Math.max(r.stars, oldStars) };
  if (day && r.stars) { if (s.day.date !== date) s.days++; s.day = { date, stars: Math.max(r.stars, oldStars) }; }
  s.garage.coins += pay;
  return pay;
}
