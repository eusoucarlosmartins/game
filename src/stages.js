// stages.js — fases longas: várias etapas na mesma cidade. As metas são somadas desde
// o começo da partida; cada etapa vencida entrega material e abre a seguinte.
import { SCENARIO_BY_ID, TIGHT } from './config.js';
import { game, emit, infinite } from './state.js';

/** @typedef {NonNullable<import('./config.js').Scenario['stages']>[number]} Stage */
/** @param {string} id @returns {Stage[]} */
export const stagesOf = (id) => SCENARIO_BY_ID[id]?.stages || [];
/** Meta completa de uma etapa. @param {Stage} s @returns {import('./config.js').Scenario['goal']} */
export const stageGoal = (s) => ({ goods: 0, sales: 0, pop: 0, maxCongestion: 100, minBusShare: 0, collapse: true, demand: 0.8, ...s.goal });
/** O que a etapa entrega de verdade: o asfalto vem contado. @param {Stage['reward']} reward @returns {Stage['reward']} */
export const rewardOf = (reward) => reward && { ...reward, ...(reward.road ? { road: Math.round(reward.road * TIGHT) } : {}) };
/** @param {Stage['reward']} reward */
export function giveReward(reward) {
  if (!reward || infinite()) return;
  for (const [k, n] of Object.entries(rewardOf(reward) || {})) { const key = /** @type {import('./config.js').StockKey} */ (k); game.inventory[key] = (game.inventory[key] || 0) + n; }
  emit('inventory');
}
