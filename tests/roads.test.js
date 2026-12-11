import { describe, it, expect, beforeEach } from 'vitest';
import { blankGame } from './helpers.js';
import { game } from '../src/state.js';
import { buildEdge, canBuildEdge, eraseAt, neighbors, hasRoadAt, placeJunction, upgradeAvenue, edgeBetween, stepCells } from '../src/roads.js';
import { addFactory } from '../src/zones.js';
import { generateTerrain } from '../src/grid.js';

describe('estradas', () => {
  beforeEach(() => blankGame());

  it('constrói cobrando asfalto e indexa os vizinhos', () => {
    const before = game.inventory.road;
    expect(buildEdge(5, 5, 6, 5)).toBe(true);
    expect(game.inventory.road).toBe(before - 1);
    expect(hasRoadAt(5, 5)).toBe(true);
    expect(neighbors(5, 5).map((n) => `${n.x},${n.y}`)).toEqual(['6,5']);
    expect(buildEdge(5, 5, 6, 5)).toBe(false); // já existe
  });

  it('demolir devolve o material, inclusive a avenida', () => {
    buildEdge(5, 5, 6, 5);
    const e = /** @type {any} */ (edgeBetween(5, 5, 6, 5));
    upgradeAvenue(e, false);
    const road = game.inventory.road, av = game.inventory.avenue;
    expect(eraseAt(5, 5)).toBe(true);
    expect(game.inventory.road).toBe(road + 1);
    expect(game.inventory.avenue).toBe(av + 1);
    expect(hasRoadAt(6, 5)).toBe(false);
  });

  it('mão única só deixa seguir no sentido da seta', () => {
    buildEdge(5, 5, 6, 5);
    const e = /** @type {any} */ (edgeBetween(5, 5, 6, 5));
    upgradeAvenue(e, false);
    upgradeAvenue(e, true); // mão única a → b
    expect(neighbors(5, 5).length).toBe(1);
    expect(neighbors(6, 5).length).toBe(0);
  });

  it('estrada não atravessa fábrica nem corta a quina dela', () => {
    addFactory(10, 10);
    expect(canBuildEdge(9, 9, 9, 10).ok).toBe(false);
    expect(canBuildEdge(10, 11, 11, 11).ok).toBe(true); // entrada liberada
    expect(canBuildEdge(12, 11, 11, 10).ok).toBe(false); // diagonal pela quina
  });

  it('sobre água vira ponte e usa o estoque de pontes', () => {
    game.water = generateTerrain('valley');
    const y = 5;
    const x = game.water[y].findIndex(Boolean);
    const bridges = game.inventory.bridge;
    expect(buildEdge(x - 1, y, x, y)).toBe(true);
    expect(game.inventory.bridge).toBe(bridges - 1);
  });

  it('rotatória só em cruzamento de 3 ou mais ruas', () => {
    buildEdge(5, 5, 6, 5);
    buildEdge(6, 5, 7, 5);
    expect(placeJunction(6, 5, 'roundabout')).toBe(false);
    buildEdge(6, 5, 6, 6);
    expect(placeJunction(6, 5, 'roundabout')).toBe(true);
    expect(game.nodes.get('6,5')?.type).toBe('roundabout');
  });

  it('arrasto rápido não pula células', () => {
    expect(stepCells({ x: 0, y: 0 }, { x: 3, y: 1 })).toEqual([{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }]);
  });
});
