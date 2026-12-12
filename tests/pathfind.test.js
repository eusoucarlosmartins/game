import { describe, it, expect, beforeEach } from 'vitest';
import { blankGame } from './helpers.js';
import { game } from '../src/state.js';
import { layPath, edgeBetween, upgradeAvenue, eraseAt } from '../src/roads.js';
import { findPath, sameComponent } from '../src/pathfind.js';

describe('rotas', () => {
  beforeEach(() => blankGame());

  it('acha a rota pela rede e devolve null sem ligação', () => {
    layPath([[2, 5], [10, 5]]);
    const p = findPath({ x: 2, y: 5 }, { x: 10, y: 5 });
    expect(p?.length).toBe(9);
    expect(findPath({ x: 2, y: 5 }, { x: 10, y: 9 })).toBeNull();
    expect(sameComponent({ x: 2, y: 5 }, { x: 10, y: 9 })).toBe(false);
  });

  it('prefere a avenida mesmo um pouco mais longa', () => {
    // direto: 2,5 → 10,5 (8). desvio por cima: 2,5 → 3,4 → 9,4 → 10,5 (≈8.8)
    layPath([[2, 5], [10, 5]]);
    layPath([[2, 5], [3, 4], [9, 4], [10, 5]]);
    for (let x = 3; x < 9; x++) upgradeAvenue(/** @type {any} */ (edgeBetween(x, 4, x + 1, 4)), false);
    const p = /** @type {any[]} */ (findPath({ x: 2, y: 5 }, { x: 10, y: 5 }));
    expect(p.some((c) => c.y === 4)).toBe(true);
  });

  it('respeita a mão única', () => {
    layPath([[2, 5], [3, 5]]);
    const e = /** @type {any} */ (edgeBetween(2, 5, 3, 5));
    upgradeAvenue(e, false);
    upgradeAvenue(e, true); // só 2 → 3
    expect(findPath({ x: 2, y: 5 }, { x: 3, y: 5 })).not.toBeNull();
    expect(findPath({ x: 3, y: 5 }, { x: 2, y: 5 })).toBeNull();
  });

  it('via expressa encurta a viagem', () => {
    layPath([[2, 8], [20, 8]]);
    game.motorways.push({ id: 'VX-1', a: { x: 2, y: 8 }, b: { x: 20, y: 8 }, heat: 0 });
    game.graphVersion++;
    expect(findPath({ x: 2, y: 8 }, { x: 20, y: 8 })?.length).toBe(2);
  });

  it('a rede atualiza depois de demolir', () => {
    layPath([[2, 5], [6, 5]]);
    expect(findPath({ x: 2, y: 5 }, { x: 6, y: 5 })).not.toBeNull();
    eraseAt(4, 5);
    expect(findPath({ x: 2, y: 5 }, { x: 6, y: 5 })).toBeNull();
  });
});

describe('cache de rotas entre partidas', () => {
  it('uma partida nova não usa as conexões da anterior, mesmo com a mesma versão da rede', () => {
    blankGame();
    layPath([[2, 5], [10, 5]]); // versão 1
    expect(sameComponent({ x: 2, y: 5 }, { x: 10, y: 5 })).toBe(true);
    blankGame();
    layPath([[2, 9], [10, 9]]); // também versão 1, rede diferente
    expect(sameComponent({ x: 2, y: 5 }, { x: 10, y: 5 })).toBe(false);
    expect(findPath({ x: 2, y: 9 }, { x: 10, y: 9 })).not.toBeNull();
  });
});
