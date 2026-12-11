// tutorial.js — primeiros passos na primeira carreira: o que ligar, onde tocar.
// Cada passo tem um texto, o que destacar e uma condição para seguir em frente.
import { game } from './state.js';
import { sameComponent } from './pathfind.js';

/**
 * @typedef {{ text: string, targets?: () => any[], glow?: string, done: (f: TutorialFlags) => boolean }} Step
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

export const tutorial = {
  active: false,
  step: 0,
  /** @type {TutorialFlags} */
  flags: { techOpened: false, saved: false },
};

export function startTutorial() {
  tutorial.active = true;
  tutorial.step = 0;
  tutorial.flags = { techOpened: false, saved: false };
}

/** Avança os passos cumpridos. @returns {boolean} true se acabou agora */
export function advanceTutorial() {
  if (!tutorial.active) return false;
  while (tutorial.step < STEPS.length && STEPS[tutorial.step].done(tutorial.flags)) tutorial.step++;
  if (tutorial.step >= STEPS.length) {
    tutorial.active = false;
    return true;
  }
  return false;
}

/** Prédios a destacar no mapa agora. */
export function tutorialTargets() {
  if (!tutorial.active) return [];
  const s = STEPS[tutorial.step];
  return s && s.targets ? s.targets() : [];
}
