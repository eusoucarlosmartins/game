// thrift.js — a estrela de economia: quantas ruas a cidade pode ter para valer.
import { game, works } from './state.js';
import { loose } from './arrivals.js';

/** Fases com cidade pronta: o que um traçado direto usa, mais 15% do que se constrói. @type {Record<string, number>} */
const LIMIT = { c_first: 33, c_river: 49, supply_chain: 75, fix_detour: 123, vertical_city: 65, fix_oneway: 125, transit_corridor: 59, fix_bus: 73, island: 64, fix_isolated: 89, rush_hour: 75, fix_bridge: 135 };
/** Onde a cidade cresce sozinha, o limite acompanha os prédios ligados (demolir tudo no fim não ajuda). */
export const PER_BUILDING = 4;
/** @param {string} id */
export const roadRule = (id) => (LIMIT[id] ? `até ${LIMIT[id]} ruas na cidade` : `até ${PER_BUILDING} ruas por prédio ligado`);
export function thrift() {
  const now = game.edges.size, max = LIMIT[game.scenarioId] || PER_BUILDING * (game.homes.length + works().length - loose().length);
  return { now, max, ok: now <= max && !game.helps };
}
