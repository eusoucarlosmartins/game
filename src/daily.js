// daily.js — Desafio do dia: uma cidade sorteada pela data, igual para todo mundo.
// Vencer em dias seguidos forma uma sequência. Funciona sem internet.
import { SCENARIO_BY_ID } from './config.js';
import { mulberry32 } from './state.js';
import { bestStars } from './stars.js';

/** Níveis do dia: o mapa e o tema são os mesmos; muda o material. `goal`: parte da meta. `star`: estrelas para a árvore do Mundo.
 * @type {{ id: '' | 'f' | 'd', name: string, text: string, goal: number, week: number, star: number, kit: import('./config.js').Inventory }[]} */
export const LEVELS = [
  { id: 'f', name: 'Fácil', text: 'Meta menor e material folgado.', goal: 0.7, week: 0.5, star: 0, kit: { road: 80, avenue: 8, bridge: 6, roundabout: 2, light: 2, bus: 2, motorway: 1, depot: 0 } },
  { id: '', name: 'Médio', text: 'Meta cheia e material justo.', goal: 1, week: 0.25, star: 1, kit: { road: 56, avenue: 6, bridge: 4, roundabout: 2, light: 2, bus: 1, motorway: 1, depot: 0 } },
  { id: 'd', name: 'Difícil', text: 'Meta cheia e pouco material: cada rua conta.', goal: 1, week: 0.15, star: 2, kit: { road: 42, avenue: 3, bridge: 3, roundabout: 1, light: 1, bus: 1, motorway: 0, depot: 0 } },
];
const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** @param {Date} [d] @param {string} [level] */
export const dailyId = (d = new Date(), level = '') => `d_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${level}`;
export const isDaily = (/** @type {string} */ id) => /^d_\d{8}[fd]?$/.test(id || '');
/** Posição do nível (0 fácil, 1 médio, 2 difícil). @param {string} id */
export const levelOf = (id) => LEVELS.findIndex((l) => l.id === id.slice(10));

/** Um tema por dia da semana (domingo primeiro). @type {{ name: string, desc: string, par: number, goal: Record<string, number>, chain?: 1 | 2, orders?: boolean, extra?: Record<string, number>, event?: string }[]} */
const THEMES = [
  { name: 'Domingo na praça', desc: 'Faça a cidade crescer com calma.', par: 540, goal: { pop: 420, sales: 130 } },
  { name: 'Segunda de carga', desc: 'Entregue muita mercadoria.', par: 580, goal: { goods: 150 } },
  { name: 'Terça planejada', desc: 'Pinte áreas e espere os prédios certos.', par: 560, goal: { planned: 11, sales: 100 } },
  { name: 'Quarta das pontes', desc: 'As pontes racham: tenha uma reserva.', par: 600, goal: { sales: 140, pop: 260 }, event: 'ponte', extra: { bridge: 3 } },
  { name: 'Quinta da roça', desc: 'Da fazenda até a prateleira.', par: 560, goal: { raw: 55, goods: 110 }, chain: 2 },
  { name: 'Sexta de entregas', desc: 'Frota na rua e pedidos com prazo.', par: 600, goal: { fleet: 75, orders: 2 }, orders: true, extra: { depot: 1 } },
  { name: 'Sábado de chuva', desc: 'As ruas da margem alagam.', par: 580, goal: { sales: 150, pop: 260 }, event: 'chuva' },
];
const LANDS = ['random', 'coast', 'meet', 'island', 'lakes', 'random', 'valley'];

/** Monta (uma vez) o desafio de uma data e o deixa disponível como cenário. @param {string} id */
export function ensureDaily(id) {
  if (!isDaily(id)) return null;
  if (Object.hasOwn(SCENARIO_BY_ID, id)) return SCENARIO_BY_ID[id];
  const lv = LEVELS[levelOf(id)], n = Number(id.slice(2, 10)), rnd = mulberry32(n), date = new Date(Math.floor(n / 10000), Math.floor(n / 100) % 100 - 1, n % 100);
  if (dailyId(date, lv.id) !== id) return null;
  const t = THEMES[date.getDay()], land = t.event === 'ponte' ? ['meet', 'bay', 'valley'][Math.floor(rnd() * 3)] : t.chain ? ['random', 'coast', 'lakes'][Math.floor(rnd() * 3)] : LANDS[Math.floor(rnd() * LANDS.length)];
  const goal = Object.fromEntries(Object.entries(t.goal).map(([k, v]) => [k, Math.max(1, Math.round(v * lv.goal))])), kit = { ...lv.kit };
  for (const [k, v] of Object.entries(t.extra || {})) { const key = /** @type {import('./config.js').StockKey} */ (k); kit[key] = key === 'bridge' ? Math.min(kit.bridge, v + 1) : v; }
  /** @type {import('./config.js').Scenario} */
  const sc = {
    id, hidden: true, name: `${t.name} · ${lv.name}`, desc: t.desc, brief: `Desafio de ${pad(date.getDate())}/${pad(date.getMonth() + 1)}. ${t.desc} O mapa é o mesmo para todo mundo hoje, e aqui nenhuma loja faz você perder.`,
    map: land, seed: 1 + Math.floor(rnd() * 9000), size: 'medium', par: t.par,
    goal: { goods: 0, sales: 0, pop: 0, maxCongestion: 100, minBusShare: 0, collapse: false, demand: 0.8, ...goal },
    inventory: kit, weekRoads: lv.week,
    startLike: 'career', grow: true, weekly: true, orders: Boolean(t.orders), chain: t.chain,
    script: t.event ? [130, 290, 450, 610].map((at) => ({ at, event: /** @type {string} */ (t.event), duration: 45 })) : undefined,
    factories: [], supermarkets: [], malls: [], homes: [], paths: [],
  };
  SCENARIO_BY_ID[id] = sc;
  return sc;
}

/** Nível mais alto vencido num dia: 0 nenhum, 1 fácil, 2 médio, 3 difícil. @param {Date} d @param {Record<string, any>} [best] */
export const dayLevel = (d, best = bestStars()) => LEVELS.reduce((n, l, i) => (best[dailyId(d, l.id)] ? i + 1 : n), 0);

/** Dia deste mês que ficou para trás. @param {number} day @param {Date} [today] */
export const missed = (day, today = new Date()) => (day >= 1 && day < today.getDate() ? new Date(today.getFullYear(), today.getMonth(), day, 12) : null);

/** Dias seguidos vencidos, em qualquer nível, contando até hoje (ou até ontem, se o de hoje ainda não foi jogado). @param {Date} [today] */
export function streak(today = new Date()) {
  const best = bestStars(), d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (!dayLevel(d, best)) d.setDate(d.getDate() - 1);
  let n = 0;
  while (dayLevel(d, best)) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
/** O mês em níveis, um por dia. @param {Date} [d] @param {Record<string, any>} [best] */
export const month = (d = new Date(), best = bestStars()) => Array.from({ length: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() }, (_, i) => dayLevel(new Date(d.getFullYear(), d.getMonth(), i + 1), best));
/** Estrelas que os desafios deram para a árvore do Mundo: vale o nível mais alto de cada dia. @param {Record<string, any>} [best] */
export function dailyStars(best = bestStars()) {
  /** @type {Record<string, number>} */ const day = {};
  for (const id of Object.keys(best)) if (isDaily(id)) { const k = id.slice(0, 10); day[k] = Math.max(day[k] || 0, LEVELS[levelOf(id)].star); }
  return Object.values(day).reduce((a, b) => a + b, 0);
}
