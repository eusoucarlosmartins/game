// creatures.js — os monstrinhos parceiros (personagens originais do Bike Bola).

/** @typedef {'faisca' | 'gotinha' | 'brasinha' | 'brotinho'} CreatureId */

/** @type {{ id: CreatureId, name: string, type: string, color: string, dark: string, light: string, power: string, desc: string }[]} */
export const CREATURES = [
  { id: 'faisca', name: 'Faísca', type: '⚡', color: '#facc15', dark: '#a16207', light: '#fef08a', power: 'Arrancada', desc: 'Dispara em alta velocidade por um instante.' },
  { id: 'gotinha', name: 'Gotinha', type: '💧', color: '#38bdf8', dark: '#0369a1', light: '#bae6fd', power: 'Bolha', desc: 'Prende o adversário numa bolha: ele fica lento e escorregando.' },
  { id: 'brasinha', name: 'Brasinha', type: '🔥', color: '#fb923c', dark: '#c2410c', light: '#fed7aa', power: 'Chute de fogo', desc: 'O próximo chute sai em chamas, muito mais forte.' },
  { id: 'brotinho', name: 'Brotinho', type: '🌱', color: '#4ade80', dark: '#15803d', light: '#bbf7d0', power: 'Cipó', desc: 'Lança um cipó que puxa a bola para perto.' },
];
export const CREATURE_BY_ID = Object.fromEntries(CREATURES.map((c) => [c.id, c]));
