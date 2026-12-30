// garage.js — a garagem: árvore de melhorias, veículos e personalização. Só
// contas e regras; quem desenha é models.js e quem mostra é screens.js.

/** @typedef {'motor' | 'pneu' | 'mola' | 'turbo' | 'lona'} Branch */
/** @typedef {{ id: string, name: string, text: string, cost: number, need: string[] }} Node */
export const BRANCH = /** @type {Record<Branch, { name: string, emoji: string, step: string, end: [string, string, string][] }>} */ ({
  motor: { name: 'Motor', emoji: '⚙️', step: '+3 km/h de máxima e +5% de arranque', end: [['forca', 'Força de mula', '+5% de arranque, e carga pesada não segura mais o veículo'], ['final', 'Marcha longa', '+7 km/h de velocidade máxima']] },
  pneu: { name: 'Pneus', emoji: '🛞', step: '+7% de aderência e areia fofa segura menos', end: [['areia', 'Pneu balão', 'Areia e sal quase não freiam'], ['chuva', 'Pneu de chuva', '+20% de aderência no molhado e na madeira']] },
  mola: { name: 'Suspensão', emoji: '🔩', step: '-12% de dano na carga', end: [['pulo', 'Pouso de gato', 'Pousar não estraga a carga e dá um empurrão'], ['caixa', 'Caixa forrada', 'Batidas estragam 40% menos a carga']] },
  turbo: { name: 'Turbo', emoji: '🔥', step: '+12% de carga e de duração', end: [['largada', 'Largada quente', 'Sai com turbo, também ao continuar'], ['duplo', 'Turbo duplo', 'O turbo da derrapagem dura até 50% mais']] },
  lona: { name: 'Proteção', emoji: '🛡️', step: '+0,4 s de fôlego dentro da tempestade', end: [['ancora', 'Peso baixo', 'O vento empurra 60% menos'], ['ima', 'Ímã', 'Puxa as peças de mais longe']] },
});
const COST = [120, 240, 420, 680], END = 1300;
/** Todos os nós: quatro degraus por galho e, no fim, duas pontas. @type {Record<string, Node>} */
export const TREE = {};
for (const [k, b] of Object.entries(BRANCH)) {
  COST.forEach((cost, i) => { const id = `${k}${i + 1}`; TREE[id] = { id, name: `${b.name} ${i + 1}`, text: b.step, cost, need: i ? [`${k}${i}`] : [] }; });
  for (const [id, name, text] of b.end) TREE[id] = { id, name, text, cost: END, need: [`${k}4`] };
}

/** @typedef {{ id: string, name: string, text: string, cost: number, region: number, top: number, pull: number, grip: number, drag: number, soft: number }} Vehicle */
/** region: quantas regiões precisam estar completas @type {Vehicle[]} */
export const VEHICLES = [
  { id: 'triciclo', name: 'Triciclo', text: 'Equilibrado. Bom para aprender.', cost: 0, region: 0, top: 0, pull: 1, grip: 1, drag: 1, soft: 1 },
  { id: 'quadri', name: 'Quadriciclo', text: 'Gruda no chão e anda bem na areia. Corre um pouco menos.', cost: 1500, region: 1, top: -0.6, pull: 1.08, grip: 1.16, drag: 0.8, soft: 0.95 },
  { id: 'bugue', name: 'Bugue', text: 'Rei da areia, com suspensão macia.', cost: 3200, region: 3, top: 0.8, pull: 1.06, grip: 1.06, drag: 0.6, soft: 0.8 },
  { id: 'picape', name: 'Picape', text: 'Carga muito protegida. Demora mais para embalar.', cost: 5200, region: 4, top: 1.2, pull: 0.95, grip: 1.1, drag: 0.85, soft: 0.5 },
  { id: 'prototipo', name: 'Protótipo', text: 'O mais rápido da costa. A carga sente cada batida.', cost: 9000, region: 6, top: 3.4, pull: 1.16, grip: 1.12, drag: 0.85, soft: 1.25 },
];
export const vehicle = (/** @type {string} */ id) => VEHICLES.find((v) => v.id === id) || VEHICLES[0];

/** @typedef {{ id: string, name: string, cost: number, color?: number }} Style */
/** Personalização: só aparência, não muda a corrida. @type {Record<'cor' | 'roda' | 'roupa' | 'enfeite' | 'rastro', { name: string, items: Style[] }>} */
export const STYLES = {
  cor: { name: 'Pintura', items: [{ id: 'tijolo', name: 'Tijolo', cost: 0, color: 0xa63a1e }, { id: 'mar', name: 'Azul-mar', cost: 150, color: 0x1f5f86 }, { id: 'cacto', name: 'Cacto', cost: 150, color: 0x4c7a3a }, { id: 'sol', name: 'Sol', cost: 200, color: 0xe0a21e }, { id: 'osso', name: 'Osso', cost: 200, color: 0xe6dcc6 }, { id: 'uva', name: 'Uva', cost: 300, color: 0x6a3d86 }, { id: 'carvao', name: 'Carvão', cost: 400, color: 0x24262a }, { id: 'rosa', name: 'Flamingo', cost: 400, color: 0xe0668a }] },
  roda: { name: 'Rodas', items: [{ id: 'palha', name: 'Palha', cost: 0, color: 0xa08d74 }, { id: 'prata', name: 'Prata', cost: 180, color: 0xc9ced2 }, { id: 'ouro', name: 'Ouro', cost: 450, color: 0xe6b040 }, { id: 'brasa', name: 'Brasa', cost: 300, color: 0xd8512a }, { id: 'gelo', name: 'Gelo', cost: 300, color: 0x7fc4d8 }] },
  roupa: { name: 'Cachecol', items: [{ id: 'coral', name: 'Coral', cost: 0, color: 0xc8452a }, { id: 'limao', name: 'Limão', cost: 120, color: 0xb8c832 }, { id: 'ceu', name: 'Céu', cost: 120, color: 0x3f8fc8 }, { id: 'neve', name: 'Neve', cost: 180, color: 0xf0ece0 }, { id: 'noite', name: 'Noite', cost: 180, color: 0x2a2f55 }] },
  enfeite: { name: 'Enfeite', items: [{ id: 'nada', name: 'Nenhum', cost: 0 }, { id: 'bandeira', name: 'Bandeirola', cost: 200 }, { id: 'farois', name: 'Faróis extras', cost: 350 }, { id: 'prancha', name: 'Prancha', cost: 350 }, { id: 'chifre', name: 'Chifres', cost: 500 }] },
  rastro: { name: 'Fogo do turbo', items: [{ id: 'laranja', name: 'Laranja', cost: 0, color: 0xffb060 }, { id: 'azul', name: 'Azul', cost: 250, color: 0x60b8ff }, { id: 'verde', name: 'Verde', cost: 250, color: 0x7dff8a }, { id: 'roxo', name: 'Roxo', cost: 400, color: 0xc77dff }] },
};
/** @typedef {keyof typeof STYLES} Slot */
export const SLOTS = /** @type {Slot[]} */ (Object.keys(STYLES));
/** @typedef {{ coins: number, tree: string[], cars: string[], car: string, styles: string[], wear: Record<Slot, string> }} Garage */
/** @returns {Garage} */
export const newGarage = () => ({ coins: 0, tree: [], cars: ['triciclo'], car: 'triciclo', styles: [], wear: { cor: 'tijolo', roda: 'palha', roupa: 'coral', enfeite: 'nada', rastro: 'laranja' } });
/** Lê uma garagem guardada, descartando o que não existir. @param {any} d @returns {Garage} */
export function readGarage(d) {
  const g = newGarage();
  if (!d || typeof d !== 'object') return g;
  if (Number.isFinite(d.coins) && d.coins > 0) g.coins = Math.min(9999999, Math.floor(d.coins));
  if (Array.isArray(d.tree)) for (const id of Object.keys(TREE)) if (d.tree.includes(id) && TREE[id].need.every((n) => g.tree.includes(n))) g.tree.push(id);
  if (Array.isArray(d.cars)) for (const v of VEHICLES) if (v.cost && d.cars.includes(v.id)) g.cars.push(v.id);
  if (g.cars.includes(d.car)) g.car = d.car;
  for (const s of SLOTS) for (const i of STYLES[s].items) { if (i.cost && Array.isArray(d.styles) && d.styles.includes(i.id)) g.styles.push(i.id); if (d.wear?.[s] === i.id && (!i.cost || g.styles.includes(i.id))) g.wear[s] = i.id; }
  return g;
}
/** Por que ainda não dá para comprar; vazio quando dá. @param {Garage} g @param {string} id */
export function blocked(g, id) {
  const n = TREE[id], miss = n.need.find((k) => !g.tree.includes(k));
  return g.tree.includes(id) ? 'Instalado' : miss ? `Precisa de ${TREE[miss].name}` : g.coins < n.cost ? `Faltam ${n.cost - g.coins} peças` : '';
}
/** @param {Garage} g @param {string} id */
export function buyNode(g, id) { if (blocked(g, id)) return false; g.coins -= TREE[id].cost; g.tree.push(id); return true; }
/** Compra (se precisar) e passa a usar um veículo. @param {Garage} g @param {string} id @param {number} regions regiões completas */
export function useCar(g, id, regions) {
  const v = vehicle(id);
  if (!g.cars.includes(v.id)) { if (regions < v.region || g.coins < v.cost) return false; g.coins -= v.cost; g.cars.push(v.id); }
  g.car = v.id; return true;
}
/** @param {Garage} g @param {Slot} slot @param {string} id */
export function useStyle(g, slot, id) {
  const i = STYLES[slot].items.find((x) => x.id === id);
  if (!i) return false;
  if (i.cost && !g.styles.includes(id)) { if (g.coins < i.cost) return false; g.coins -= i.cost; g.styles.push(id); }
  g.wear[slot] = id; return true;
}
/** Nível de um galho (0 a 4). @param {string[]} tree @param {Branch} k */
export const level = (tree, k) => [1, 2, 3, 4].filter((i) => tree.includes(`${k}${i}`)).length;

/**
 * Junta veículo e árvore nos números que a física usa.
 * @param {string[]} [tree] @param {Vehicle} [v]
 */
export function tune(tree = [], v = VEHICLES[0]) {
  const L = (/** @type {Branch} */ k) => level(tree, k), has = (/** @type {string} */ k) => tree.includes(k);
  return {
    top: 34 + v.top + L('motor') * 0.8 + (has('final') ? 2 : 0), pull: v.pull * (1 + L('motor') * 0.05 + (has('forca') ? 0.05 : 0)),
    grip: v.grip * (1 + L('pneu') * 0.07), wet: has('chuva') ? 1.2 : 1, drag: v.drag * (1 - L('pneu') * 0.08) * (has('areia') ? 0.35 : 1),
    soft: v.soft * (1 - L('mola') * 0.12), pad: has('caixa') ? 0.6 : 1, land: has('pulo'), strong: has('forca') || v.id === 'picape',
    charge: 1 + L('turbo') * 0.12, burst: (1 + L('turbo') * 0.12) * (has('duplo') ? 1.5 : 1), hot: has('largada'),
    breath: 1.6 + L('lona') * 0.4, wind: has('ancora') ? 0.4 : 1, pick: has('ima') ? 4.4 : 1.9,
  };
}
/** @typedef {ReturnType<typeof tune>} Tuned */
