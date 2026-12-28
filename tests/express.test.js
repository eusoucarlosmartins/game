import { describe, it, expect } from 'vitest';
import { blankGame } from './helpers.js';
import { game } from '../src/state.js';
import { buildMotorway, layPath, clearOfRoads, stopSpot, expressHits } from '../src/roads.js';
import { addFactory, addHome } from '../src/zones.js';
import { isOccupied } from '../src/grid.js';
import { expressY } from '../src/city3d.js';
import { startGame } from '../src/setup.js';
import { SCENARIO_BY_ID, setMapSize } from '../src/config.js';

describe('via expressa', () => {
  it('fica no chão até sair da rua, e só depois sobe', () => {
    for (const len of [3, 5, 12]) { expect(expressY(0.44, len)).toBe(0); expect(expressY(len / 2, len)).toBeGreaterThan(0.8); }
  });
  it('não atravessa casa nem fábrica, e não gasta o estoque ao recusar', () => {
    blankGame(); game.inventory.motorway = 2; addHome(10, 5); addFactory(10, 12);
    expect(buildMotorway({ x: 5, y: 5 }, { x: 15, y: 5 })).toBe(false); expect(buildMotorway({ x: 5, y: 12 }, { x: 15, y: 12 })).toBe(false); expect(game.inventory.motorway).toBe(2);
    expect(buildMotorway({ x: 10, y: 13 }, { x: 16, y: 16 })).toBe(true); // sai da entrada da fábrica
  });
  it('nenhum prédio nasce por baixo, e o ponto de ônibus não cai nela', () => {
    blankGame(); game.inventory.motorway = 1; layPath([[5, 8], [5, 14]]); expect(buildMotorway({ x: 5, y: 10 }, { x: 15, y: 10 })).toBe(true);
    expect(isOccupied(10, 10)).toBe(true); expect(isOccupied(10, 12)).toBe(false); expect(stopSpot({ x: 5, y: 10 }).free).toBeGreaterThan(0.02);
    expect(clearOfRoads(5.5, 10.5)).toBeLessThan(0); expect(clearOfRoads(6.5, 10.5)).toBeGreaterThan(0.3);
  });
  it('as fases que já vêm com via expressa respeitam os prédios', () => {
    for (const id of Object.keys(SCENARIO_BY_ID)) { startGame({ mode: 'scenarios', scenarioId: id }); for (const m of game.motorways) expect([id, expressHits(m.a, m.b)]).toEqual([id, false]); }
    setMapSize(34, 22);
  });
});
