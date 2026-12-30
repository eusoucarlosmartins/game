import { describe, it, expect } from 'vitest';
import { blankGame } from './helpers.js';
import { game, setRandom, mulberry32 } from '../src/state.js';
import { buildMotorway, bendMotorway, bendProblem, layPath, undo, beginAction, endAction, expressHits } from '../src/roads.js';
import { curveOf, nearest, along, handles, bendTo, smooth, tooSharp } from '../src/express.js';
import { addHome, addFactory } from '../src/zones.js';
import { isOccupied } from '../src/grid.js';
import { findPath } from '../src/pathfind.js';
import { addBusLine } from '../src/transit.js';
import { step } from '../src/sim.js';
import { serialize, deserialize } from '../src/save.js';

const VIA = [{ x: 9, y: 13 }, { x: 16, y: 6 }];
/** Via expressa em S entre duas ruas. */
function bent() {
  blankGame(); setRandom(mulberry32(3)); game.inventory.motorway = 3; layPath([[2, 10], [5, 10]]); layPath([[20, 10], [23, 10]]);
  expect(buildMotorway({ x: 5, y: 10 }, { x: 20, y: 10 })).toBe(true);
  const m = game.motorways[0]; expect(bendMotorway(m, VIA)).toBe(true); return m;
}

describe('via expressa com curvas', () => {
  it('passa pelos pontos, fica mais comprida e reserva o espaço por baixo', () => {
    const m = bent(), c = curveOf(m);
    for (const p of VIA) expect(nearest(c, p.x, p.y).dist).toBeLessThan(0.02);
    expect(c.len).toBeGreaterThan(16); expect(isOccupied(9, 12)).toBe(true); expect(isOccupied(12, 14)).toBe(false);
    const p = along(c, c.len / 2); expect(Math.hypot(p.ux, p.uy)).toBeCloseTo(1, 5);
  });
  it('o ônibus segue a curva, na ida e na volta, sem cortar caminho', () => {
    const m = bent(), c = curveOf(m); addBusLine({ x: 3, y: 10 }, { x: 22, y: 10 }); const b = game.buses[0];
    let worst = 0, seen = 0, trips = 0, dir = b.toB; const max = [];
    for (let t = 0; t < 60 * 20; t++) { step(1 / 20); if (b.toB !== dir) { dir = b.toB; trips++; } if (b.x > 6 && b.x < 20) { const d = nearest(c, b.x, b.y).dist; worst = Math.max(worst, d); max.push(d); seen++; } }
    expect(seen).toBeGreaterThan(100); expect(trips).toBeGreaterThan(1); expect(worst).toBeLessThan(0.3);
  });
  it('salva, volta igual e ignora valores estranhos', () => {
    bent(); const d = JSON.parse(JSON.stringify(serialize())); deserialize(d); expect(game.motorways[0].via).toEqual(VIA);
    d.motorways[0] = [5, 10, 20, 10, 'x', 4, 900, 3]; deserialize(d); expect(game.motorways[0].via).toBeUndefined();
  });
  it('dá para desfazer a curva', () => {
    const m = bent(); beginAction(); bendMotorway(m, []); endAction(); expect(m.via).toBeUndefined(); undo(); expect(m.via).toEqual(VIA);
  });
  it('recusa prédio no caminho e curva fechada demais', () => {
    const m = bent(); addHome(12, 16);
    expect(bendProblem(m, [{ x: 12.5, y: 16.5 }])).toBe('predio'); expect(bendProblem(m, [{ x: 8, y: 9 }, { x: 8.4, y: 12 }, { x: 8.8, y: 9 }])).toBe('fechada'); expect(bendProblem(m, [{ x: 12, y: -3 }])).toBe('fora');
    expect(tooSharp(smooth([{ x: 0, y: 0 }, { x: 5, y: 1.5 }, { x: 10, y: 0 }]))).toBe(false);
  });
  it('desvia sozinha de um prédio na linha reta', () => {
    blankGame(); game.inventory.motorway = 1; addFactory(12, 10); expect(expressHits({ x: 5, y: 10 }, { x: 19, y: 10 })).toBe(true);
    expect(buildMotorway({ x: 5, y: 10 }, { x: 19, y: 10 })).toBe(true); const m = game.motorways[0]; expect(m.via?.length).toBe(1); expect(expressHits(m.a, m.b, m.via)).toBe(false);
  });
  it('bolinhas: criar curva, tirar curva voltando para a reta, e no máximo três', () => {
    blankGame(); game.inventory.motorway = 1; buildMotorway({ x: 5, y: 10 }, { x: 20, y: 10 }); const m = game.motorways[0], g = handles(m)[0];
    expect(g.ghost).toBe(true); const via = bendTo(m, g, 12, 13); expect(via).toEqual([{ x: 12, y: 13 }]); bendMotorway(m, via);
    const solid = handles(m).filter((h) => !h.ghost); expect(solid.length).toBe(1); expect(bendTo(m, solid[0], 12, 10.55)).toEqual([]);
    m.via = [{ x: 8, y: 11 }, { x: 12, y: 9 }, { x: 16, y: 11 }]; expect(handles(m).every((h) => !h.ghost)).toBe(true);
  });
  it('a rota conta o comprimento da curva', () => {
    const m = bent(); expect(findPath({ x: 2, y: 10 }, { x: 23, y: 10 })?.length).toBe(8);
    layPath([[5, 10], [20, 10]]); expect(findPath({ x: 5, y: 10 }, { x: 20, y: 10 })?.length).toBe(2); expect(curveOf(m).len * 0.4).toBeLessThan(15);
  });
});
