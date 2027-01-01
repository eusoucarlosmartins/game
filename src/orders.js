// orders.js — pedidos: de tempos em tempos uma loja encomenda uma carga grande com
// prazo. As caixas do pedido não ocupam a prateleira. Entregou a tempo: ganha
// pesquisa e asfalto. Não entregou: só perde a chance.
import { game, emit, random, infinite } from './state.js';
import { earn, EARN } from './economy.js';
import { addRp } from './tech.js';
import { cachedPath } from './pathfind.js';

/** @typedef {{ shop: string, need: number, got: number, left: number, total: number, rp: number, road: number }} Order */
/** Parte da prateleira que precisa estar cheia antes de separar caixas para o pedido. */
const SHELF = 0.34;

/** Quantas caixas o pedido ainda quer desta loja. @param {{ id: string }} s */
export const orderLeft = (s) => (game.order && game.order.shop === s.id ? Math.max(0, game.order.need - game.order.got) : 0);

/** Folga até o próximo pedido: menor nas fases que pedem pedidos. */
const pause = () => (game.mode === 'scenarios' ? 35 : 65) + random() * 40;

/** Lojas que alguma fábrica consegue abastecer. */
const reachable = () => game.shops.filter((s) => game.factories.some((f) => cachedPath(f.entrance, s.entrance)));

/** A loja está tranquila para encomendar? Na carreira, a cidade inteira precisa estar. @param {import('./state.js').Shop} s */
const calm = (s) => s.alert <= 0 && s.goods >= s.maxGoods * 0.4;

/** @returns {Order | null} */
export function startOrder() {
  if (game.mode !== 'scenarios' && !game.shops.every(calm)) return null;
  const list = reachable().filter(calm);
  if (!list.length) return null;
  const s = list[Math.floor(random() * list.length)], size = Math.min(6, game.factories.length + Math.floor(game.ordersDone / 3));
  const need = 6 + size * 2, total = 100 + size * 5;
  game.order = { shop: s.id, need, got: 0, left: total, total, rp: 15 + need, road: 4 + Math.round(size / 3) };
  emit('order', game.order);
  return game.order;
}

/** Uma caixa descarregada na loja: conta para o pedido? A prateleira vem primeiro. @param {{ id: string, goods: number, maxGoods: number }} s */
export function takeForOrder(s) {
  const o = game.order;
  if (!o || !orderLeft(s) || s.goods < s.maxGoods * SHELF) return false;
  o.got++;
  if (o.got >= o.need) {
    game.order = null;
    game.orderTimer = pause();
    game.ordersDone++;
    addRp(o.rp);
    earn('orders', o.need * EARN.order);
    if (!infinite()) { game.inventory.road += o.road; emit('inventory'); }
    emit('orderDone', o);
  }
  return true;
}

/** @param {number} dt */
export function updateOrders(dt) {
  if (!game.orders) return;
  const o = game.order;
  if (o) {
    o.left -= dt;
    if (o.left > 0) return;
    game.order = null;
    game.orderTimer = pause() * 0.7;
    emit('orderFail', o);
    return;
  }
  game.orderTimer -= dt;
  if (game.orderTimer <= 0 && !startOrder()) game.orderTimer = 6;
}
