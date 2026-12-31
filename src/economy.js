// economy.js — o caixa da cidade. Vendas, fretes, pedidos e impostos entram; a
// manutenção sai no fim da semana. O caixa nunca fica negativo e dinheiro nunca faz
// perder: ele compra material e amplia prédios.
import { game, emit } from './state.js';
import { applyTech } from './tech.js';
import { population, farmTrucks } from './zones.js';

/** @typedef {'sales' | 'freight' | 'orders' | 'tax' | 'upkeep'} Entry */
export const EARN = { sale: 10, crate: 3, haul: 3, order: 12, tax: 0.4 };
const KEEP = { road: 0.6, bridge: 3, avenue: 1.5, motorway: 25, line: 30, depot: 40, level: 15 };
export const START_MONEY = 300;

/** @type {{ k: import('./config.js').StockKey, qty: number, base: number, icon: string, name: string }[]} */
export const MARKET = [
  { k: 'road', qty: 10, base: 150, icon: '🛣️', name: 'Asfaltos' },
  { k: 'avenue', qty: 3, base: 200, icon: '🛤️', name: 'Avenidas' },
  { k: 'bridge', qty: 1, base: 220, icon: '🌉', name: 'Ponte' },
  { k: 'roundabout', qty: 1, base: 180, icon: '⭕', name: 'Rotatória' },
  { k: 'light', qty: 2, base: 160, icon: '🚦', name: 'Semáforos' },
  { k: 'bus', qty: 1, base: 320, icon: '🚌', name: 'Linha de ônibus' },
  { k: 'motorway', qty: 1, base: 600, icon: '🛣', name: 'Via expressa' },
  { k: 'depot', qty: 1, base: 700, icon: '🚚', name: 'Transportadora' },
];

/** @param {Entry} kind @param {number} n */
export function earn(kind, n) {
  if (!game.economy) return;
  game.money += n;
  game.ledger[kind] += n;
}
/** Preço de hoje: cada compra encarece 12%, e a cada semana o preço recua um degrau. @param {string} k */
export const price = (k) => Math.round(((MARKET.find((m) => m.k === k)?.base || Infinity) * 1.12 ** (game.bought[k] || 0)) / 5) * 5;
/** @param {string} k */
export function buy(k) {
  const it = MARKET.find((m) => m.k === k), cost = price(k);
  if (!it || !game.economy || game.money < cost) return false;
  game.money -= cost;
  game.bought[k] = (game.bought[k] || 0) + 1;
  game.inventory[it.k] = (game.inventory[it.k] || 0) + it.qty;
  emit('inventory');
  emit('rpShop', it);
  return true;
}

/** Manutenção da semana com o que está construído. */
export function upkeep() {
  let n = game.motorways.length * KEEP.motorway + game.busLines.length * KEEP.line + game.depots.length * KEEP.depot;
  for (const e of game.edges.values()) n += e.isBridge ? KEEP.bridge : e.isAvenue ? KEEP.avenue : KEEP.road;
  for (const b of [...game.factories, ...game.shops, ...game.farms, ...game.depots]) n += b.lvl * KEEP.level;
  return Math.round(n);
}
const blank = () => ({ sales: 0, freight: 0, orders: 0, tax: 0, upkeep: 0 });
/** Fecha a semana: impostos, manutenção e o balanço para a tela da verba. */
export function closeWeek() {
  if (!game.economy) return;
  earn('tax', Math.round(population() * EARN.tax));
  const cost = Math.min(game.money, upkeep());
  game.money -= cost;
  game.ledger.upkeep = cost;
  game.report = game.ledger;
  game.ledger = blank();
  for (const k of Object.keys(game.bought)) game.bought[k] = Math.max(0, game.bought[k] - 1);
}

// ---------- ampliar prédios ----------
export const MAX_LVL = 2;
/** @typedef {'factory' | 'shop' | 'farm' | 'depot'} Kind */
const COST = { factory: [350, 800], shop: [300, 700], farm: [300, 650], depot: [450, 900] };
export const GAIN = {
  factory: 'produz 30% mais rápido e guarda +3 cargas',
  shop: '+3 na prateleira e +2 lugares na fila',
  farm: '+1 caminhão, colhe 35% mais rápido e guarda +2 caixas',
  depot: 'cada caminhão leva +2 cargas',
};
/** O que a próxima ampliação dá. @param {Kind} kind @param {{ lvl: number }} b */
export const gainOf = (kind, b) => (kind === 'farm' && b.lvl ? 'cada caminhão leva +2 caixas, colhe 35% mais rápido e guarda +2' : GAIN[kind]);
/** @param {Kind} kind @param {{ lvl: number }} b */
export const upgradeCost = (kind, b) => COST[kind]?.[b.lvl] ?? 0;
/** @param {Kind} kind @param {{ lvl: number, x: number, y: number }} b */
export function upgradeBuilding(kind, b) {
  const cost = upgradeCost(kind, b);
  if (!cost || !game.economy || game.money < cost) return false;
  game.money -= cost;
  b.lvl++;
  applyTech();
  farmTrucks();
  emit('fx', { x: b.x, y: b.y, color: '#facc15', n: 18 });
  emit('sound', 'levelup');
  return true;
}
export const depotBonus = (/** @type {{ lvl: number }} */ d) => d.lvl * 2;
export { blank as blankLedger };
