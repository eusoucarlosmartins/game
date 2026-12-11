import { describe, it, expect } from 'vitest';
import { game, setRandom, mulberry32 } from '../src/state.js';
import { startGame } from '../src/setup.js';
import { buildEdge, placeJunction, edgeBetween, upgradeAvenue } from '../src/roads.js';
import { serialize, deserialize, saveGame, loadGame, deleteSave } from '../src/save.js';
import { findPath } from '../src/pathfind.js';

describe('salvar e continuar', () => {
  it('ida e volta mantém rede, prédios, estoque e placar', () => {
    setRandom(mulberry32(11));
    startGame({ mode: 'career', map: 'valley' });
    buildEdge(3, 5, 4, 5);
    buildEdge(4, 5, 5, 5);
    buildEdge(4, 5, 4, 6);
    placeJunction(4, 5, 'light');
    upgradeAvenue(/** @type {any} */ (edgeBetween(3, 5, 4, 5)), false);
    game.goods = 7;
    game.sales = 12;
    const snap = serialize();
    const ids = game.homes.map((h) => h.id).join();

    expect(deserialize(JSON.parse(JSON.stringify(snap)))).toBe(true);
    expect(game.edges.size).toBe(3);
    expect(game.nodes.get('4,5')?.type).toBe('light');
    expect(edgeBetween(3, 5, 4, 5)?.isAvenue).toBe(true);
    expect(game.homes.map((h) => h.id).join()).toBe(ids);
    expect(game.inventory.road).toBe(snap.inventory.road);
    expect([game.goods, game.sales]).toEqual([7, 12]);
    expect(findPath({ x: 3, y: 5 }, { x: 4, y: 6 })).not.toBeNull();
    expect(game.cars.length).toBeGreaterThan(0);
  });

  it('criativo mantém o estoque infinito', () => {
    startGame({ mode: 'creative', map: 'bay' });
    expect(saveGame()).toBe(true);
    expect(loadGame()).toBe(true);
    expect(game.inventory.road).toBe(Infinity);
    deleteSave();
    expect(loadGame()).toBe(false);
  });
});
