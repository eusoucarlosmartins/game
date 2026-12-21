// venues.js — os lugares onde se joga taco: quintal, rua, praça e praia.
// Medidas em metros. As casinhas ficam em (0, 0) (base A, embaixo) e (0, L)
// (base B, em cima). x vai para os lados; y vai de uma base à outra.
// Cada lugar tem o seu chão (como a bola quica e rola) e os seus obstáculos:
// alguns dão bônus, outros tiram pontos de quem rebateu, outros encerram a jogada.

/** Chãos: quanto a bola quica (bounce), quanto perde ao quicar (skid) e quanto freia rolando (roll, m/s²). */
export const GROUNDS = {
  asfalto: { name: 'Asfalto', bounce: 0.6, skid: 0.85, roll: 2.6, color: '#6b7280', dark: '#4b5563' },
  grama: { name: 'Grama', bounce: 0.45, skid: 0.8, roll: 3.2, color: '#4d9a3a', dark: '#3d7f2e' },
  terra: { name: 'Terra', bounce: 0.5, skid: 0.82, roll: 2.4, color: '#b4723f', dark: '#92552a' },
  areia: { name: 'Areia', bounce: 0.22, skid: 0.6, roll: 7, color: '#e9d29a', dark: '#cfb26b' },
  molhada: { name: 'Areia molhada', bounce: 0.32, skid: 0.75, roll: 3.6, color: '#c9b27a', dark: '#a8915c' },
};

/**
 * Obstáculo: retângulo (w, h) ou círculo (r), com altura. `effect`:
 *  - bounce: a bola só bate e volta
 *  - penalty: tira `pts` de quem rebateu e encerra a jogada (vidro, carro…)
 *  - bonus: dá `pts` a quem rebateu (a bola continua)
 *  - perca: bola perdida num lugar difícil (mar, bueiro, chafariz, quintal do
 *    vizinho): é "perca" — quem rebateu GANHA os pontos da perca e a jogada acaba
 *  - stuck: a bola fica presa (varal, guarda-sol): encerra sem pontos
 * @typedef {{ id: string, name: string, emoji: string, x: number, y: number, w?: number, h?: number, r?: number,
 *   z: number, effect: 'bounce' | 'penalty' | 'bonus' | 'perca' | 'stuck', pts?: number, say?: string, zMin?: number }} Obstacle
 * Lados do campo: o que acontece quando a bola sai por ali.
 * @typedef {{ kind: 'wall' | 'perca' | 'far', pts?: number, h?: number, say?: string }} Side
 * @typedef {{ id: string, name: string, emoji: string, desc: string, ground: keyof typeof GROUNDS, L: number, W: number, D: number,
 *   hit: number, sides: { left: Side, right: Side, top: Side, bottom: Side }, obstacles: Obstacle[],
 *   patches?: { x: number, y: number, w: number, h: number, ground: keyof typeof GROUNDS }[] }} Venue
 */

/** @type {Venue[]} */
export const VENUES = [
  {
    id: 'quintal', name: 'Quintal', emoji: '🏡', ground: 'grama', L: 9, W: 16, D: 7, hit: 0.72,
    desc: 'Grama, muro alto e o varal da mãe. Cuidado com o vaso!',
    sides: {
      left: { kind: 'wall', h: 3.2 }, right: { kind: 'wall', h: 3.2 },
      top: { kind: 'wall', h: 3, say: 'PERCA! Foi para o vizinho! 😬' },
      bottom: { kind: 'wall', h: 1.2 },
    },
    obstacles: [
      { id: 'vaso', name: 'Vaso', emoji: '🪴', x: -6, y: 13, r: 0.45, z: 0.8, effect: 'penalty', pts: 2, say: 'Quebrou o vaso da mãe! −2' },
      { id: 'varal', name: 'Varal', emoji: '👕', x: 2, y: 13.5, w: 9, h: 0.25, z: 2.3, zMin: 1.5, effect: 'stuck', say: 'Ficou presa no varal!' },
      { id: 'casinha', name: 'Casinha do cachorro', emoji: '🐶', x: 6, y: -4, w: 1.6, h: 1.3, z: 1.1, effect: 'bounce' },
      { id: 'balde', name: 'Balde', emoji: '🪣', x: -5, y: 4.5, r: 0.3, z: 0.4, effect: 'bonus', pts: 2, say: 'Acertou o balde! +2' },
    ],
  },
  {
    id: 'rua', name: 'Rua', emoji: '🏘️', ground: 'asfalto', L: 12, W: 13, D: 32, hit: 0.85,
    desc: 'Asfalto: a bola rola longe. Casas dos dois lados e carros parados.',
    sides: {
      left: { kind: 'wall', h: 4 }, right: { kind: 'wall', h: 4 },
      top: { kind: 'far', pts: 4, say: 'Bolão pelo alto, rua abaixo! +4' }, bottom: { kind: 'far', pts: 4, say: 'Bolão pelo alto, rua abaixo! +4' },
    },
    obstacles: [
      { id: 'janela1', name: 'Janela', emoji: '🪟', x: -6.3, y: 18, w: 0.4, h: 2, z: 3, zMin: 0.9, effect: 'penalty', pts: 4, say: 'Quebrou a janela da Dona Cida! −4' },
      { id: 'janela2', name: 'Janela', emoji: '🪟', x: 6.3, y: -6, w: 0.4, h: 2, z: 3, zMin: 0.9, effect: 'penalty', pts: 4, say: 'Quebrou a janela! −4' },
      { id: 'janela3', name: 'Janela', emoji: '🪟', x: 6.3, y: 30, w: 0.4, h: 2, z: 3, zMin: 0.9, effect: 'penalty', pts: 4, say: 'Quebrou a janela! −4' },
      { id: 'carro1', name: 'Carro', emoji: '🚗', x: -5, y: 28, w: 1.9, h: 4.2, z: 1.4, effect: 'penalty', pts: 2, say: 'Acertou o carro! O alarme disparou! −2' },
      { id: 'carro2', name: 'Carro', emoji: '🚙', x: 5, y: 8, w: 1.9, h: 4.2, z: 1.5, effect: 'penalty', pts: 2, say: 'Acertou o carro! −2' },
      { id: 'bueiro', name: 'Bueiro', emoji: '🕳️', x: -4.2, y: 6, r: 0.35, z: 0.05, effect: 'perca', say: 'PERCA! Caiu no bueiro!' },
      { id: 'lata', name: 'Lata no poste', emoji: '🥫', x: 5.8, y: -14, r: 0.3, z: 1.2, effect: 'bonus', pts: 2, say: 'Derrubou a lata do poste! +2' },
    ],
  },
  {
    id: 'praca', name: 'Praça', emoji: '🌳', ground: 'terra', L: 11, W: 38, D: 24, hit: 0.85,
    desc: 'Terra batida, árvores, chafariz e o pipoqueiro.',
    sides: {
      left: { kind: 'far', pts: 2, say: 'Bolão pelo alto! +2' }, right: { kind: 'far', pts: 2, say: 'Bolão pelo alto! +2' },
      top: { kind: 'far', pts: 2, say: 'Bolão pelo alto! +2' }, bottom: { kind: 'far', pts: 2, say: 'Bolão pelo alto! +2' },
    },
    obstacles: [
      { id: 'arvore1', name: 'Árvore', emoji: '🌳', x: -9, y: 20, r: 1.2, z: 5, effect: 'bounce' },
      { id: 'arvore2', name: 'Árvore', emoji: '🌳', x: 11, y: 3, r: 1.2, z: 5, effect: 'bounce' },
      { id: 'arvore3', name: 'Árvore', emoji: '🌳', x: -12, y: -8, r: 1.2, z: 5, effect: 'bounce' },
      { id: 'chafariz', name: 'Chafariz', emoji: '⛲', x: 8, y: 24, r: 1.6, z: 1, effect: 'perca', say: 'PERCA! Caiu no chafariz!' },
      { id: 'pipoca', name: 'Pipoqueiro', emoji: '🍿', x: -13, y: 6, w: 1.4, h: 1, z: 1.6, effect: 'penalty', pts: 2, say: 'Acertou o carrinho de pipoca! −2' },
      { id: 'banco', name: 'Banco', emoji: '🪑', x: 3, y: -8, w: 2.4, h: 0.6, z: 0.5, effect: 'bounce' },
      { id: 'pombos', name: 'Pombos', emoji: '🐦', x: -4, y: 26, r: 0.8, z: 0.4, effect: 'bonus', pts: 1, say: 'Os pombos voaram! +1' },
    ],
    patches: [{ x: -6, y: 16, w: 8, h: 8, ground: 'grama' }, { x: 12, y: -6, w: 7, h: 7, ground: 'grama' }],
  },
  {
    id: 'praia', name: 'Praia', emoji: '🏖️', ground: 'areia', L: 10, W: 32, D: 20, hit: 0.85,
    desc: 'Areia fofa segura a bola; areia molhada rola. Não deixe cair no mar!',
    sides: {
      left: { kind: 'far', pts: 2, say: 'Bolão pelo alto! +2' }, right: { kind: 'perca', say: 'PERCA! Caiu no mar! 🌊' },
      top: { kind: 'far', pts: 2, say: 'Bolão pelo alto! +2' }, bottom: { kind: 'far', pts: 2, say: 'Bolão pelo alto! +2' },
    },
    obstacles: [
      { id: 'guardasol', name: 'Guarda-sol', emoji: '⛱️', x: -8, y: 17, r: 1.3, z: 2.4, zMin: 1.4, effect: 'stuck', say: 'Parou no guarda-sol!' },
      { id: 'castelo', name: 'Castelo de areia', emoji: '🏰', x: 5, y: 20, r: 0.7, z: 0.6, effect: 'penalty', pts: 1, say: 'Derrubou o castelo de areia! −1' },
      { id: 'cooler', name: 'Isopor', emoji: '🧊', x: -9, y: -6, w: 1, h: 0.7, z: 0.6, effect: 'bounce' },
      { id: 'boia', name: 'Boia', emoji: '🛟', x: 8, y: -8, r: 0.5, z: 0.3, effect: 'bonus', pts: 2, say: 'Acertou a boia! +2' },
    ],
    patches: [{ x: 13, y: 5, w: 6, h: 60, ground: 'molhada' }],
  },
];
export const VENUE_BY_ID = Object.fromEntries(VENUES.map((v) => [v.id, v]));

/** Chão no ponto. @param {Venue} V @param {number} x @param {number} y */
export function groundAt(V, x, y) {
  for (const p of V.patches || []) if (Math.abs(x - p.x) < p.w / 2 && Math.abs(y - p.y) < p.h / 2) return GROUNDS[p.ground];
  return GROUNDS[V.ground];
}

/** Limites do campo. @param {Venue} V */
export const bounds = (V) => ({ x0: -V.W / 2, x1: V.W / 2, y0: -V.D, y1: V.L + V.D });
