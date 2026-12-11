import { describe, it, expect, beforeEach } from 'vitest';
import { blankGame } from './helpers.js';
import { game } from '../src/state.js';
import { beginAction, endAction, undo, canUndo, clearUndo, buildEdge, eraseAt, upgradeAvenue, edgeBetween, placeJunction, buildMotorway, hasRoadAt } from '../src/roads.js';
import { addFactory } from '../src/zones.js';
import { generateTerrain } from '../src/grid.js';

/** @param {() => void} fn */
function act(fn) {
  beginAction();
  fn();
  endAction();
}

describe('desfazer', () => {
  beforeEach(() => {
    blankGame();
    clearUndo();
  });

  it('desfaz um traço inteiro de estrada e devolve o asfalto', () => {
    const road = game.inventory.road;
    act(() => { buildEdge(3, 5, 4, 5); buildEdge(4, 5, 5, 5); buildEdge(5, 5, 6, 5); });
    expect(game.inventory.road).toBe(road - 3);
    expect(undo()).toBe(true);
    expect(game.edges.size).toBe(0);
    expect(game.inventory.road).toBe(road);
    expect(canUndo()).toBe(false);
  });

  it('desfaz a demolição (estrada volta e o material sai de novo)', () => {
    act(() => { buildEdge(3, 5, 4, 5); buildEdge(4, 5, 5, 5); });
    const road = game.inventory.road;
    act(() => eraseAt(4, 5));
    expect(game.edges.size).toBe(0);
    undo();
    expect(game.edges.size).toBe(2);
    expect(game.inventory.road).toBe(road);
  });

  it('desfaz avenida, rotatória e via expressa', () => {
    act(() => { buildEdge(3, 5, 4, 5); buildEdge(4, 5, 5, 5); buildEdge(4, 5, 4, 6); });
    const inv = { ...game.inventory };
    act(() => upgradeAvenue(/** @type {any} */ (edgeBetween(3, 5, 4, 5)), false));
    act(() => placeJunction(4, 5, 'roundabout'));
    act(() => buildMotorway({ x: 3, y: 5 }, { x: 20, y: 5 }));
    undo();
    undo();
    undo();
    expect(edgeBetween(3, 5, 4, 5)?.isAvenue).toBe(false);
    expect(game.nodes.get('4,5')?.type).toBe('none');
    expect(game.motorways.length).toBe(0);
    expect(game.inventory).toEqual(inv);
  });

  it('desfazer não passa por cima de um prédio que nasceu no lugar', () => {
    act(() => { buildEdge(9, 10, 10, 10); });
    const road = game.inventory.road;
    act(() => eraseAt(10, 10));
    addFactory(10, 10);
    undo();
    expect(hasRoadAt(10, 10)).toBe(false);
    expect(game.inventory.road).toBe(road + 1); // ficou com o asfalto devolvido
  });

  it('desfazer uma ponte devolve a ponte', () => {
    game.water = generateTerrain('valley');
    const y = 6;
    const xs = game.water[y].map((w, x) => (w ? x : -1)).filter((x) => x >= 0);
    const bridges = game.inventory.bridge;
    act(() => { for (let x = xs[0] - 1; x <= xs[xs.length - 1]; x++) buildEdge(x, y, x + 1, y); });
    expect(game.inventory.bridge).toBe(bridges - 1);
    undo();
    expect(game.inventory.bridge).toBe(bridges);
  });

  it('ação vazia não entra no histórico', () => {
    act(() => {});
    expect(canUndo()).toBe(false);
  });
});
