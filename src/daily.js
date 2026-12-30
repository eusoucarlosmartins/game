// daily.js — Desafio do dia: uma cidade sorteada pela data, igual para todo mundo.
// Vencer em dias seguidos forma uma sequência. Funciona sem internet.
import { SCENARIO_BY_ID } from './config.js';
import { mulberry32 } from './state.js';
import { bestStars } from './stars.js';

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** @param {Date} [d] */
export const dailyId = (d = new Date()) => `d_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
export const isDaily = (/** @type {string} */ id) => /^d_\d{8}$/.test(id || '');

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
  const n = Number(id.slice(2)), rnd = mulberry32(n), date = new Date(Math.floor(n / 10000), Math.floor(n / 100) % 100 - 1, n % 100);
  if (dailyId(date) !== id) return null;
  const t = THEMES[date.getDay()], land = t.event === 'ponte' ? ['meet', 'bay', 'valley'][Math.floor(rnd() * 3)] : t.chain ? ['random', 'coast', 'lakes'][Math.floor(rnd() * 3)] : LANDS[Math.floor(rnd() * LANDS.length)];
  /** @type {import('./config.js').Scenario} */
  const sc = {
    id, hidden: true, name: t.name, desc: t.desc, brief: `Desafio de ${pad(date.getDate())}/${pad(date.getMonth() + 1)}. ${t.desc} O mapa é o mesmo para todo mundo hoje, e aqui nenhuma loja faz você perder.`,
    map: land, seed: 1 + Math.floor(rnd() * 9000), size: 'medium', par: t.par,
    goal: { goods: 0, sales: 0, pop: 0, maxCongestion: 100, minBusShare: 0, collapse: false, demand: 0.8, ...t.goal },
    inventory: { road: 70, avenue: 8, bridge: 5, roundabout: 2, light: 2, bus: 2, motorway: 1, depot: 0, ...t.extra },
    startLike: 'career', grow: true, weekly: true, orders: Boolean(t.orders), chain: t.chain,
    script: t.event ? [130, 290, 450, 610].map((at) => ({ at, event: /** @type {string} */ (t.event), duration: 45 })) : undefined,
    factories: [], supermarkets: [], malls: [], homes: [], paths: [],
  };
  SCENARIO_BY_ID[id] = sc;
  return sc;
}

/** Dias seguidos vencidos, contando até hoje (ou até ontem, se o de hoje ainda não foi jogado). @param {Date} [today] */
export function streak(today = new Date()) {
  const best = bestStars(), d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (!best[dailyId(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (best[dailyId(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
