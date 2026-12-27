// world.js — modo Mundo: conquistar Santa Catarina cidade por cidade, e a árvore
// permanente, paga com as estrelas das cidades e das fases da campanha.
import { CAMPAIGN_PHASES } from './config.js';
import { WORLD, WORLD_BY_ID } from './world-cities.js';
import { TECHS, TECH_BY_ID } from './tech.js';
import { bestStars } from './stars.js';

const KEY = 'traffic-architect-world';
/** Estrelas que custa cada nível, e quantas cidades é preciso ter para ele abrir. */
export const STAR_COST = [1, 1, 2, 2, 3, 3];
export const CITIES_FOR = [0, 1, 2, 4, 7, 10];

/** @param {string} id */
export const isWorld = (id) => Boolean(WORLD_BY_ID[id]);

/** Melhorias permanentes já abertas, em ordem válida. @returns {string[]} */
export function permanent() {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(KEY) || '{}').tech; } catch { /* nada guardado */ }
  const has = new Set(Array.isArray(list) ? list : []);
  // ordem da árvore; sem a anterior, a seguinte não vale
  const out = /** @type {string[]} */ ([]);
  for (const t of TECHS) if (has.has(t.id) && (!t.req || out.includes(t.req))) out.push(t.id);
  return out;
}
/** @param {string[]} tech */
function store(tech) { try { localStorage.setItem(KEY, JSON.stringify({ tech })); } catch { /* sem armazenamento */ } }

export function worldProgress() {
  const best = bestStars();
  const sum = (/** @type {{ id: string }[]} */ l) => l.reduce((n, c) => n + (best[c.id]?.stars || 0), 0);
  const won = WORLD.filter((c) => best[c.id]).length, stars = sum(WORLD), total = stars + sum(CAMPAIGN_PHASES);
  const spent = permanent().reduce((n, id) => n + STAR_COST[TECH_BY_ID[id].tier - 1], 0);
  return { won, cities: WORLD.length, stars, total, spent, free: Math.max(0, total - spent), done: won === WORLD.length };
}

/** A cidade já pode ser jogada? @param {string} id @param {Record<string, any>} [best] */
export function cityOpen(id, best = bestStars()) {
  const c = WORLD_BY_ID[id];
  return Boolean(c) && (!c.need.length || Boolean(best[id]) || c.need.some((n) => best[n]));
}
/** Próxima cidade aberta e ainda não conquistada (vizinha da última, se der). @param {string} [from] */
export function nextCityId(from) {
  const best = bestStars(), open = WORLD.filter((c) => !best[c.id] && cityOpen(c.id, best));
  return (open.find((c) => from && c.need.includes(from)) || open[0])?.id || null;
}

/** @param {string} id @returns {'owned' | 'locked' | 'cities' | 'short' | 'ok'} */
export function permStatus(id) {
  const t = TECH_BY_ID[id], own = permanent(), pr = worldProgress();
  if (own.includes(id)) return 'owned';
  if (t.req && !own.includes(t.req)) return 'locked';
  if (pr.won < CITIES_FOR[t.tier - 1]) return 'cities';
  return pr.free >= STAR_COST[t.tier - 1] ? 'ok' : 'short';
}
/** @param {string} id */
export function buyPermanent(id) {
  if (permStatus(id) !== 'ok') return false;
  store([...permanent(), id]);
  return true;
}
/** Devolve todas as estrelas para escolher de novo. */
export const resetPermanent = () => store([]);
