import { describe, it, expect } from 'vitest';
import { blankGame } from './helpers.js';
import { game } from '../src/state.js';
import { startGame } from '../src/setup.js';
import { SCENARIO_BY_ID, setMapSize } from '../src/config.js';
import { blocksRoad, footprint } from '../src/grid.js';
import { buildEdge, canBuildEdge, layPath, detour, ways, edgeBetween, roadsAroundBuildings } from '../src/roads.js';
import { addFactory, addShop, addHome, isConnected } from '../src/zones.js';
import { findPath } from '../src/pathfind.js';
import { serialize, deserialize } from '../src/save.js';

/** Ruas que passam por dentro ou pela quina de prédio, ou atravessam casa. */
function inside() {
  const bad = [];
  for (const { a, b } of game.edges.values()) if (blocksRoad(a.x, a.y) || blocksRoad(b.x, b.y) || (a.x !== b.x && a.y !== b.y && (blocksRoad(a.x, b.y) || blocksRoad(b.x, a.y)))) bad.push(`${a.x},${a.y}-${b.x},${b.y}`);
  for (const h of game.homes) if (ways(h.x, h.y) > 1) bad.push(`casa ${h.x},${h.y}`);
  return bad;
}
describe('rua não passa por dentro de prédio nem de casa', () => {
  it('nenhuma fase começa assim, e tudo que era ligado continua ligado', () => {
    for (const id of Object.keys(SCENARIO_BY_ID)) {
      startGame({ mode: 'scenarios', scenarioId: id }); expect([id, inside()]).toEqual([id, []]);
      if (id === 'supply_chain') for (const [h, e] of [[0, game.factories[0]], [1, game.factories[0]], [2, game.shops[0]], [3, game.shops[0]]]) { const q = game.homes[/** @type {number} */ (h)]; expect(findPath({ x: q.x, y: q.y }, /** @type {any} */ (e).entrance)?.length).toBeGreaterThan(0); }
    }
    setMapSize(34, 22);
  });
  it('cidade salva antes da regra é consertada ao abrir, sem perder ligação', () => {
    blankGame({ mode: 'creative' }); addFactory(12, 8); addShop('mall', 20, 8); addHome(12, 4); addHome(16, 9);
    layPath([[12, 4], [12, 9], [20, 9]]); expect(inside().length).toBeGreaterThan(1);
    const n = roadsAroundBuildings(); expect(n).toBe(2); expect(inside()).toEqual([]);
    expect(findPath({ x: 12, y: 4 }, { x: 20, y: 9 })?.length).toBeGreaterThan(0); expect(game.homes.every((h) => isConnected(h))).toBe(true);
    expect(roadsAroundBuildings()).toBe(0);
    blankGame({ mode: 'creative' }); addFactory(12, 8); addHome(12, 4); layPath([[12, 4], [12, 9]]); const d = JSON.parse(JSON.stringify(serialize())); deserialize(d); expect(inside()).toEqual([]); expect(findPath({ x: 12, y: 4 }, { x: 12, y: 9 })).toBeTruthy();
    setMapSize(34, 22);
  });
  it('casa tem uma entrada só', () => {
    blankGame({ mode: 'creative' }); addHome(10, 10); addHome(12, 10); expect(buildEdge(9, 10, 10, 10)).toBe(true); expect(canBuildEdge(10, 10, 11, 10).reason).toBe('casa');
    addHome(13, 10); expect(canBuildEdge(12, 10, 13, 10).reason).toBe('casa');
  });
  it('o desvio contorna o prédio e aproveita rua pronta', () => {
    blankGame({ mode: 'creative' }); addFactory(12, 8); const way = detour({ x: 12, y: 6 }, { x: 12, y: 10 }); expect(way?.length).toBeGreaterThan(4);
    expect(way?.some((c) => footprint({ x: 12, y: 8 }).some((f) => f.x === c.x && f.y === c.y))).toBe(false); expect(edgeBetween(12, 7, 12, 8)).toBeFalsy();
  });
});
