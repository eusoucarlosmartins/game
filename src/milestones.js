// milestones.js — marcos da cidade: metas que, quando atingidas, dão pontos de
// pesquisa (🔬) e um aviso. Valem na carreira e no criativo.
import { game, emit } from './state.js';
import { population } from './zones.js';
import { addRp } from './tech.js';

/** @typedef {{ id: string, name: string, icon: string, value: () => number, target: number, rp: number }} Milestone */

const pop = () => population();
const goods = () => game.goods;
const sales = () => game.sales;
const bus = () => game.busTrips;
const towers = () => game.homes.filter((h) => h.tier >= 4).length;
const weeks = () => game.week - 1;

/** @type {Milestone[]} */
export const MILESTONES = [
  { id: 'pop100', name: 'Vila', icon: '🏘️', value: pop, target: 100, rp: 15 },
  { id: 'pop250', name: 'Cidade', icon: '🏙️', value: pop, target: 250, rp: 30 },
  { id: 'pop500', name: 'Metrópole', icon: '🌆', value: pop, target: 500, rp: 60 },
  { id: 'pop1000', name: 'Megalópole', icon: '🌃', value: pop, target: 1000, rp: 120 },
  { id: 'goods25', name: 'Primeiras cargas', icon: '🚛', value: goods, target: 25, rp: 15 },
  { id: 'goods100', name: 'Polo logístico', icon: '📦', value: goods, target: 100, rp: 40 },
  { id: 'goods300', name: 'Corredor de exportação', icon: '🚢', value: goods, target: 300, rp: 90 },
  { id: 'sales50', name: 'Comércio aquecido', icon: '🛍️', value: sales, target: 50, rp: 15 },
  { id: 'sales200', name: 'Centro comercial', icon: '🏬', value: sales, target: 200, rp: 40 },
  { id: 'sales500', name: 'Capital do consumo', icon: '💳', value: sales, target: 500, rp: 90 },
  { id: 'bus25', name: 'Transporte coletivo', icon: '🚌', value: bus, target: 25, rp: 20 },
  { id: 'bus100', name: 'Cidade sem carro', icon: '🚏', value: bus, target: 100, rp: 50 },
  { id: 'tower1', name: 'Primeira torre', icon: '🏢', value: towers, target: 1, rp: 25 },
  { id: 'tower5', name: 'Skyline', icon: '🌇', value: towers, target: 5, rp: 60 },
  { id: 'week5', name: 'Cinco semanas', icon: '📅', value: weeks, target: 5, rp: 30 },
  { id: 'week10', name: 'Dez semanas', icon: '🗓️', value: weeks, target: 10, rp: 60 },
];

/** Confere os marcos e paga os que acabaram de ser atingidos. */
export function checkMilestones() {
  if (game.mode === 'scenarios') return;
  for (const m of MILESTONES) {
    if (game.milestones.includes(m.id) || m.value() < m.target) continue;
    game.milestones.push(m.id);
    addRp(m.rp);
    emit('milestone', m);
  }
}

/** @param {Milestone} m */
export const progress = (m) => Math.min(1, m.value() / m.target);
