// economy.js — o caixa da cidade. Vendas, fretes, pedidos e impostos entram; a
// manutenção sai no fim da semana. O caixa nunca fica negativo e dinheiro nunca faz
// perder: ele compra material e amplia prédios.
import { game, emit } from './state.js';
import { applyTech } from './tech.js';
import { population, farmTrucks } from './zones.js';

/** @typedef {'sales' | 'freight' | 'orders' | 'tax' | 'upkeep'} Entry */
export const EARN = { sale: 10, crate: 3, haul: 3, order: 12, tax: 0.4 };
const KEEP = { road: 0.6, bridge: 3, avenue: 1.5, motorway: 25, line: 30, depot: 40, level: 8 };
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

// ---------- estágios dos prédios ----------
// Todo prédio nasce pequeno no terreno marcado e cresce com o uso, em três estágios. Pagar adianta o próximo.
/** Uso acumulado para chegar ao 2º e ao 3º estágio: vendas, cargas produzidas, caixas colhidas ou entregues. */
export const NEED = { factory: [30, 100], shop: [25, 80], farm: [30, 100], depot: [20, 60] };
export const STAGES = { factory: ['Oficina', 'Fábrica', 'Indústria'], supermarket: ['Mercadinho', 'Mercado', 'Supermercado'], mall: ['Lojinha', 'Galeria', 'Shopping'], farm: ['Sítio', 'Fazenda', 'Agroindústria'], depot: ['Garagem', 'Transportadora', 'Central de cargas'] };
export const USE_LABEL = { factory: 'cargas produzidas', shop: 'vendas', farm: 'caixas colhidas', depot: 'entregas' };
/** Cada estágio de uma loja atrai mais clientes. */
export const DEMAND = 0.12;
/** Nome do estágio atual, ou do estágio `lvl`. @param {Kind} kind @param {any} b @param {number} [lvl] */
export const stageName = (kind, b, lvl = b.lvl) => STAGES[/** @type {'mall'} */ (kind === 'shop' ? b.type : kind)][lvl];
/** O prédio trabalhou: soma o uso e, chegando na conta, cresce sozinho. @param {Kind} kind @param {any} b @param {number} [n] */
export function used(kind, b, n = 1) {
  b.use = (b.use || 0) + n;
  if (kind === 'farm' && b.lvl && !b.truck2) farmTrucks();
  if (b.lvl < MAX_LVL && b.use >= NEED[kind][b.lvl]) { grown(b); emit('toast', `🏗️ ${b.id} cresceu: agora é ${stageName(kind, b)}!`); }
}
/** @param {any} b */
function grown(b) {
  b.lvl++;
  applyTech();
  farmTrucks();
  emit('fx', { x: b.x, y: b.y, color: '#facc15', n: 18 });
  emit('sound', 'levelup');
}
/** Jogo salvo antes dos estágios: divide o que a cidade já fez entre os prédios. */
export function guessUse() {
  const g = game, share = /** @type {[Kind, any[], number][]} */ ([['factory', g.factories, g.goods], ['shop', g.shops, g.sales], ['farm', g.farms, g.goods], ['depot', g.depots, g.depotGoods]]);
  for (const [kind, list, total] of share) for (const b of list) { b.use = Math.max(b.lvl ? NEED[kind][b.lvl - 1] : 0, Math.floor(total / list.length)); while (b.lvl < MAX_LVL && b.use >= NEED[kind][b.lvl]) b.lvl++; }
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
  /** @type {any} */ (b).use = Math.max(/** @type {any} */ (b).use || 0, NEED[kind][b.lvl]);
  grown(b);
  return true;
}
export const depotBonus = (/** @type {{ lvl: number }} */ d) => d.lvl * 2;
export { blank as blankLedger };
