// prizes.js — prêmios do calendário: cores de carro e de telhado, só enfeite. O que está
// aberto é contado pelos dias vencidos, então vai junto na cópia das estrelas.
import { bestStars } from './stars.js';
import { isDaily } from './daily.js';

/** Dias vencidos no mês que abrem um prêmio cada. */
export const STEPS = [7, 15, 25];
/** `car`: indo trabalhar e indo às compras. `roof`: casa pequena, casa grande e prédio.
 * @type {{ id: string, kind: 'car' | 'roof', name: string, car?: [string, string], roof?: [string, string, string] }[]} */
export const PRIZES = [
  { id: 'car_rubi', kind: 'car', name: 'Carros rubi e prata', car: ['#dc2626', '#e5e7eb'] },
  { id: 'roof_azul', kind: 'roof', name: 'Telhados azuis', roof: ['#3b6fa8', '#2f5a8c', '#3a6698'] },
  { id: 'car_festa', kind: 'car', name: 'Carros rosa e roxo', car: ['#ec4899', '#8b5cf6'] },
  { id: 'roof_grafite', kind: 'roof', name: 'Telhados grafite', roof: ['#56606e', '#434c59', '#4d5765'] },
  { id: 'car_noite', kind: 'car', name: 'Carros dourados e pretos', car: ['#eab308', '#374151'] },
  { id: 'roof_vinho', kind: 'roof', name: 'Telhados vinho', roof: ['#8b2f52', '#722643', '#7f2b4b'] },
];
const KEY = 'traffic-architect-looks', PLAIN = { car: /** @type {[string, string]} */ (['#f59e0b', '#38a8f8']), roof: /** @type {[string, string, string]} */ (['#c4553a', '#a03f33', '#b9553f']) };

/** Quantos prêmios os dias vencidos abriram, somando todos os meses. @param {Record<string, any>} [best] */
export function prizeCount(best = bestStars()) {
  /** @type {Record<string, Set<string>>} */ const months = {};
  for (const id of Object.keys(best)) if (isDaily(id)) (months[id.slice(2, 8)] ||= new Set()).add(id.slice(8, 10));
  return Math.min(PRIZES.length, Object.values(months).reduce((n, days) => n + STEPS.filter((s) => days.size >= s).length, 0));
}
/** @returns {{ car?: string, roof?: string }} */
function saved() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } }
/** Cores em uso agora. */
export const looks = { ...PLAIN, carId: '', roofId: '' };
/** Lê a escolha guardada; o que ainda não foi ganho não vale. */
export function loadLooks() {
  const s = saved(), open = PRIZES.slice(0, prizeCount()), car = open.find((p) => p.id === s.car && p.car), roof = open.find((p) => p.id === s.roof && p.roof);
  Object.assign(looks, { car: car?.car || PLAIN.car, carId: car?.id || '', roof: roof?.roof || PLAIN.roof, roofId: roof?.id || '' });
}
/** Liga ou desliga um prêmio já ganho. @param {string} id */
export function useLook(id) {
  const i = PRIZES.findIndex((p) => p.id === id), p = PRIZES[i];
  if (!p || i >= prizeCount()) return false;
  const s = saved(); s[p.kind] = looks[/** @type {'carId'} */ (`${p.kind}Id`)] === id ? '' : id;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { return false; }
  loadLooks();
  return true;
}
