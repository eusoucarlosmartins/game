// world.js — modo Mundo: conquistar Santa Catarina cidade por cidade, e a árvore
// permanente, paga com as estrelas das cidades, das fases da campanha e dos desafios do dia.
import { CAMPAIGN_PHASES } from './config.js';
import { WORLD, WORLD_BY_ID } from './world-cities.js';
import { TECHS, TECH_BY_ID } from './tech.js';
import { bestStars, mergeStars } from './stars.js';
import { dailyStars, ensureDaily } from './daily.js';

const KEY = 'traffic-architect-world';
/** Estrelas que custa cada nível, e quantas cidades é preciso ter para ele abrir. */
export const STAR_COST = [1, 1, 2, 2, 3, 3];
export const CITIES_FOR = [0, 1, 2, 4, 7, 10];
/** Fases da campanha que valem por uma cidade na hora de abrir os níveis. */
export const PHASES_PER_CITY = 3;

/** @param {string} id */
export const isWorld = (id) => Boolean(WORLD_BY_ID[id]);

/** Só melhorias que existem, na ordem da árvore; sem a anterior, a seguinte não vale. @param {any} list @returns {string[]} */
function valid(list) {
  const has = new Set(Array.isArray(list) ? list : []), out = /** @type {string[]} */ ([]);
  for (const t of TECHS) if (has.has(t.id) && (!t.req || out.includes(t.req))) out.push(t.id);
  return out;
}
/** @param {string[]} tech */
const costOf = (tech) => tech.reduce((n, id) => n + STAR_COST[TECH_BY_ID[id].tier - 1], 0);

/** Melhorias permanentes já abertas, em ordem válida. @returns {string[]} */
export function permanent() {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(KEY) || '{}').tech; } catch { /* nada guardado */ }
  return valid(list);
}
/** @param {string[]} tech */
function store(tech) { try { localStorage.setItem(KEY, JSON.stringify({ tech })); } catch { /* sem armazenamento */ } }

export function worldProgress() {
  const best = bestStars();
  const sum = (/** @type {{ id: string }[]} */ l) => l.reduce((n, c) => n + (best[c.id]?.stars || 0), 0);
  const won = WORLD.filter((c) => best[c.id]).length, stars = sum(WORLD), total = stars + sum(CAMPAIGN_PHASES) + dailyStars(best);
  const spent = costOf(permanent());
  const phases = CAMPAIGN_PHASES.filter((c) => best[c.id]).length;
  return { won, reach: won + Math.floor(phases / PHASES_PER_CITY), phases, cities: WORLD.length, stars, total, spent, free: Math.max(0, total - spent), done: won === WORLD.length };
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
  if (pr.reach < CITIES_FOR[t.tier - 1]) return 'cities';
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

// ---------- levar para outro aparelho ----------
/** Estrelas e árvore, para ir junto no arquivo de cópia. */
export const exportProgress = () => ({ stars: bestStars(), tree: permanent() });

/**
 * Junta o progresso de um arquivo com o deste aparelho, sem perder nada: a melhor
 * marca de cada fase e as melhorias dos dois lados. Se as estrelas não pagarem as
 * duas árvores somadas, fica a maior que elas pagam (o resto volta como estrela).
 * @param {any} p @returns {{ stars: number, techs: number } | null}
 */
export function mergeProgress(p) {
  if (!p || typeof p !== 'object') return null;
  for (const id of Object.keys(p.stars || {})) ensureDaily(id); // desafios de outros dias só existem depois de montados
  const mine = permanent(), stars = mergeStars(p.stars), { total, reach } = worldProgress();
  const theirs = valid(p.tree).filter((id) => reach >= CITIES_FOR[TECH_BY_ID[id].tier - 1]);
  const fits = [valid([...mine, ...theirs]), mine, theirs].filter((t) => costOf(t) <= total).sort((a, b) => costOf(b) - costOf(a));
  const best = fits[0] || mine;
  if (best.join() !== mine.join()) store(best);
  return { stars, techs: Math.max(0, best.length - mine.length) };
}
