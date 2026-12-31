// tutorial.js — primeiros passos: o que ligar, onde tocar. As duas primeiras fases da campanha e a primeira carreira têm a sua lição.
// Cada passo tem um texto, o que destacar e uma condição para seguir em frente.
import { game } from './state.js';
import { sameComponent } from './pathfind.js';

/**
 * @typedef {{ x: number, y: number }} Cell
 * @typedef {{ text: string, targets?: () => any[], glow?: string, drag?: () => Cell[], done: (f: TutorialFlags) => boolean }} Step `drag` é o caminho que a mãozinha mostra
 * @typedef {{ techOpened: boolean, saved: boolean }} TutorialFlags
 */

const shop = () => game.shops[0];
const factory = () => game.factories[0];
const homeLinked = () => shop() && game.homes.some((h) => sameComponent(h, shop().entrance));
const factoryLinked = () => shop() && factory() && sameComponent(factory().entrance, shop().entrance);

/** @type {Step[]} */
export const STEPS = [
  {
    text: 'Escolha <b>Estrada</b> e arraste de uma <b>casa</b> até a entrada do <b>mercado</b> (a ruazinha embaixo dele).',
    targets: () => [...game.homes, ...game.shops.slice(0, 1)],
    done: homeLinked,
  },
  {
    text: 'Agora ligue a entrada da <b>fábrica</b> à mesma rede. Atravessar o rio custa 1 ponte.',
    targets: () => game.factories.slice(0, 1),
    done: factoryLinked,
  },
  {
    text: 'Pronto! Moradores vão trabalhar, o caminhão leva cargas ao mercado e os clientes compram. Espere a <b>primeira venda</b> 🛍️.',
    done: () => game.sales > 0,
  },
  {
    text: 'Viagens e vendas rendem <b>pesquisa 🔬</b>. Toque no 🔬 do placar para ver a árvore tecnológica.',
    glow: 'rpItem',
    done: (f) => f.techOpened || game.tech.length > 0,
  },
  {
    text: 'Errou uma rua? <b>↶</b> desfaz. E toque em <b>💾</b> para salvar a cidade. Bom jogo!',
    glow: 'btnSave',
    done: (f) => f.saved,
  },
];

const lonely = () => game.homes.find((h) => shop() && !sameComponent(h, shop().entrance));
/** Da casa sobe até a altura da rua e segue até o portão. @param {Cell | undefined} a @param {Cell | undefined} b @returns {Cell[]} */
const path = (a, b) => (!a || !b ? [] : a.x === b.x || a.y === b.y ? [a, b] : [a, { x: a.x, y: b.y }, b]);

/** Da próxima casa solta até a rua que liga o mercado à fábrica. @returns {Cell[]} */
const toStreet = () => {
  const h = lonely(), a = shop()?.entrance, b = factory()?.entrance;
  return h && a && b ? path(h, { x: Math.max(Math.min(a.x, b.x), Math.min(Math.max(a.x, b.x), h.x)), y: a.y }) : [];
};

/** Fase 1: três arrastadas e a primeira venda. @type {Step[]} */
const FIRST = [
  { text: 'Arraste o dedo da <b>casa</b> até o portão do <b>mercado</b>.', targets: () => [game.homes[0], shop()], drag: () => path(game.homes[0], shop()?.entrance), done: homeLinked },
  { text: 'Agora leve a rua até o portão da <b>fábrica</b>.', targets: () => [factory()], drag: () => path(shop()?.entrance, factory()?.entrance), done: factoryLinked },
  { text: 'Ligue as <b>outras casas</b>: quanto mais gente, mais trabalho e mais compras.', targets: () => game.homes.filter((h) => !sameComponent(h, shop().entrance)), drag: toStreet, done: () => !lonely() },
  { text: 'Pronto! A fábrica produz, o caminhão leva e o mercado vende. Espere a <b>primeira venda</b> 🛍️', done: () => game.sales > 0 },
];
/** Fase 2: a ponte. @type {Step[]} */
const RIVER = [
  { text: 'Arraste por cima do rio: a <b>ponte</b> aparece sozinha. Você tem poucas!', targets: () => [factory(), shop()], drag: () => path(factory()?.entrance, shop()?.entrance), done: factoryLinked },
  { text: 'Agora puxe uma rua de cada <b>casa</b> até essa estrada.', targets: () => game.homes.filter((h) => !sameComponent(h, shop().entrance)), drag: toStreet, done: () => !lonely() },
];
/** @type {Record<string, Step[]>} */
export const LESSONS = { career: STEPS, c_first: FIRST, c_river: RIVER };

export const tutorial = {
  active: false,
  lesson: 'career',
  step: 0,
  /** @type {TutorialFlags} */
  flags: { techOpened: false, saved: false },
};

/** Passos da lição em andamento. */
export const steps = () => LESSONS[tutorial.lesson];

/** @param {string} [lesson] */
export function startTutorial(lesson = 'career') {
  tutorial.lesson = lesson;
  tutorial.active = true;
  tutorial.step = 0;
  tutorial.flags = { techOpened: false, saved: false };
}

/** Avança os passos cumpridos. @returns {boolean} true se acabou agora */
export function advanceTutorial() {
  if (!tutorial.active) return false;
  while (tutorial.step < steps().length && steps()[tutorial.step].done(tutorial.flags)) tutorial.step++;
  if (tutorial.step >= steps().length) {
    tutorial.active = false;
    return true;
  }
  return false;
}

/** Prédios a destacar no mapa agora. */
export function tutorialTargets() {
  if (!tutorial.active) return [];
  const s = steps()[tutorial.step];
  return s && s.targets ? s.targets().filter(Boolean) : [];
}
/** Caminho que a mãozinha mostra agora. */
export const tutorialDrag = () => (tutorial.active && steps()[tutorial.step]?.drag?.()) || [];
