// tech.js — árvore tecnológica. A cidade gera pontos de pesquisa (🔬) com cada
// viagem, carga entregue e bairro que evolui; os pontos compram melhorias em
// cinco ramos, cada uma liberando a seguinte.
import { game, emit, infinite } from './state.js';

/**
 * @typedef {'carSpeed'|'heatGain'|'smartRoutes'|'factoryRate'|'factoryCap'|'truckLoad'|'truckSpeed'
 *   |'shopCap'|'patience'|'doubleSale'|'busCap'|'busSpeed'|'busPref'|'busReach'
 *   |'weeklyRoad'|'weeklyBridge'|'extraChoice'|'xpDiscount'} Effect
 * @typedef {{ id: string, branch: string, tier: number, name: string, desc: string, cost: number, req?: string, effects: Partial<Record<Effect, number>>, grant?: Partial<Record<import('./config.js').StockKey, number>> }} Tech
 */

export const BRANCHES = [
  { id: 'veiculos', name: 'Veículos', icon: '🚗', color: '#f59e0b' },
  { id: 'industria', name: 'Indústria', icon: '🏭', color: '#ea580c' },
  { id: 'comercio', name: 'Comércio', icon: '🛍️', color: '#0284c7' },
  { id: 'transporte', name: 'Transporte Público', icon: '🚌', color: '#10b981' },
  { id: 'engenharia', name: 'Engenharia', icon: '🏗️', color: '#6366f1' },
];

const COST = [30, 70, 140];

/** @type {Tech[]} */
export const TECHS = [
  { id: 'motores', branch: 'veiculos', tier: 1, name: 'Motores Eficientes', desc: 'Carros 12% mais rápidos.', cost: COST[0], effects: { carSpeed: 0.12 } },
  { id: 'defensiva', branch: 'veiculos', tier: 2, name: 'Direção Defensiva', desc: 'Ruas congestionam 35% menos.', cost: COST[1], req: 'motores', effects: { heatGain: 0.35 } },
  { id: 'gps', branch: 'veiculos', tier: 3, name: 'GPS Inteligente', desc: 'Motoristas desviam do trânsito com o dobro de cuidado e mais 8% de velocidade.', cost: COST[2], req: 'defensiva', effects: { smartRoutes: 1, carSpeed: 0.08 } },

  { id: 'esteira', branch: 'industria', tier: 1, name: 'Esteira Rolante', desc: 'Fábricas produzem 25% mais rápido.', cost: COST[0], effects: { factoryRate: 0.25 } },
  { id: 'galpao', branch: 'industria', tier: 2, name: 'Galpão Ampliado', desc: 'Cada fábrica guarda +3 cargas.', cost: COST[1], req: 'esteira', effects: { factoryCap: 3 } },
  { id: 'bitrem', branch: 'industria', tier: 3, name: 'Caminhão Bitrem', desc: 'Os caminhões viram carretas articuladas: +2 cargas e 15% mais rápidas.', cost: COST[2], req: 'galpao', effects: { truckLoad: 2, truckSpeed: 0.15 } },

  { id: 'gondolas', branch: 'comercio', tier: 1, name: 'Gôndolas Extras', desc: 'Lojas estocam +3 mercadorias.', cost: COST[0], effects: { shopCap: 3 } },
  { id: 'caixas', branch: 'comercio', tier: 2, name: 'Caixas Rápidos', desc: 'Clientes ficam 35% mais pacientes antes de a loja entrar em alerta.', cost: COST[1], req: 'gondolas', effects: { patience: 0.35 } },
  { id: 'fidelidade', branch: 'comercio', tier: 3, name: 'Clube de Fidelidade', desc: '30% das compras contam em dobro.', cost: COST[2], req: 'caixas', effects: { doubleSale: 0.3 } },

  { id: 'articulado', branch: 'transporte', tier: 1, name: 'Ônibus Articulado', desc: 'Ônibus levam +4 passageiros.', cost: COST[0], effects: { busCap: 4 } },
  { id: 'corredor', branch: 'transporte', tier: 2, name: 'Corredor Exclusivo', desc: 'Ônibus 30% mais rápidos.', cost: COST[1], req: 'articulado', effects: { busSpeed: 0.3 } },
  { id: 'integracao', branch: 'transporte', tier: 3, name: 'Integração Tarifária', desc: 'Pontos atendem 2 células mais longe e mais moradores preferem o ônibus.', cost: COST[2], req: 'corredor', effects: { busReach: 2, busPref: 0.2 } },

  { id: 'usina', branch: 'engenharia', tier: 1, name: 'Usina de Asfalto', desc: '+10 asfaltos agora e +8 a cada semana.', cost: COST[0], effects: { weeklyRoad: 8 }, grant: { road: 10 } },
  { id: 'premoldado', branch: 'engenharia', tier: 2, name: 'Pontes Pré-Moldadas', desc: '+1 ponte agora e +1 a cada semana.', cost: COST[1], req: 'usina', effects: { weeklyBridge: 1 }, grant: { bridge: 1 } },
  { id: 'urbanismo', branch: 'engenharia', tier: 3, name: 'Plano Diretor', desc: 'Bairros evoluem com 25% menos viagens e a verba semanal oferece 3 pacotes.', cost: COST[2], req: 'premoldado', effects: { xpDiscount: 0.25, extraChoice: 1 } },
];
export const TECH_BY_ID = Object.fromEntries(TECHS.map((t) => [t.id, t]));

/** Soma do efeito em tudo o que já foi pesquisado. @param {Effect} effect */
export function techMod(effect) {
  let s = 0;
  for (const id of game.tech) {
    const t = TECH_BY_ID[id];
    if (t && t.effects[effect]) s += /** @type {number} */ (t.effects[effect]);
  }
  return s;
}

/** Custo real (no criativo é de graça). @param {Tech} t */
export const techCost = (t) => (infinite() ? 0 : t.cost);

/** @param {string} id @returns {'owned'|'locked'|'short'|'ok'} */
export function techStatus(id) {
  const t = TECH_BY_ID[id];
  if (game.tech.includes(id)) return 'owned';
  if (t.req && !game.tech.includes(t.req)) return 'locked';
  if (game.rp < techCost(t)) return 'short';
  return 'ok';
}

/** @param {string} id */
export function research(id) {
  if (techStatus(id) !== 'ok') return false;
  const t = TECH_BY_ID[id];
  game.rp -= techCost(t);
  game.tech.push(id);
  if (t.grant && !infinite()) {
    for (const [k, n] of Object.entries(t.grant)) game.inventory[/** @type {import('./config.js').StockKey} */ (k)] += /** @type {number} */ (n);
    emit('inventory');
  }
  applyTech();
  emit('tech', t);
  return true;
}

/** @param {number} n */
export function addRp(n) {
  game.rp += n;
}

// Valores-base que as tecnologias somam.
export const BASE = { factoryCap: 8, supermarketCap: 6, mallCap: 12, busCap: 6 };

/** Recalcula as capacidades dos prédios e ônibus já existentes. */
export function applyTech() {
  for (const f of game.factories) f.maxGoods = BASE.factoryCap + techMod('factoryCap');
  for (const s of game.shops) s.maxGoods = (s.type === 'mall' ? BASE.mallCap : BASE.supermarketCap) + techMod('shopCap');
  for (const b of game.buses) b.capacity = BASE.busCap + techMod('busCap');
}

// ---------- loja: trocar pesquisa por material ----------
// Quando a árvore acaba, os pontos continuam úteis. Cada compra encarece a
// próxima do mesmo item em 15%.
/** @type {{ k: import('./config.js').StockKey, qty: number, base: number, icon: string, name: string }[]} */
export const RP_SHOP = [
  { k: 'road', qty: 10, base: 25, icon: '🛣️', name: 'Asfaltos' },
  { k: 'avenue', qty: 3, base: 30, icon: '🛤️', name: 'Avenidas' },
  { k: 'bridge', qty: 1, base: 45, icon: '🌉', name: 'Ponte' },
  { k: 'roundabout', qty: 1, base: 35, icon: '⭕', name: 'Rotatória' },
  { k: 'light', qty: 2, base: 30, icon: '🚦', name: 'Semáforos' },
  { k: 'bus', qty: 1, base: 50, icon: '🚌', name: 'Linha de ônibus' },
  { k: 'motorway', qty: 1, base: 80, icon: '🛣', name: 'Via expressa' },
];

/** Preço atual do item. @param {import('./config.js').StockKey} k */
export function shopCost(k) {
  const it = RP_SHOP.find((x) => x.k === k);
  if (!it) return Infinity;
  return Math.round(it.base * 1.15 ** (game.rpBuys[k] || 0));
}

/** @param {import('./config.js').StockKey} k */
export function buyWithRp(k) {
  const it = RP_SHOP.find((x) => x.k === k);
  if (!it || infinite()) return false;
  const cost = shopCost(k);
  if (game.rp < cost) return false;
  game.rp -= cost;
  game.rpBuys[k] = (game.rpBuys[k] || 0) + 1;
  game.inventory[k] += it.qty;
  emit('inventory');
  emit('rpShop', it);
  return true;
}
