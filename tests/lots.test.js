import { describe, it, expect } from 'vitest';
import { game } from '../src/state.js';
import { addFactory, addHome, addShop } from '../src/zones.js';
import { buildEdge } from '../src/roads.js';
import { updateVehicles } from '../src/vehicles.js';
import { step } from '../src/sim.js';
import { serialize, deserialize } from '../src/save.js';
import { SHIFT, SPOTS, DOCKS, RIG, parkIn, dockIn } from '../src/lots.js';
import { blankGame } from './helpers.js';

/** Casa em (4,8), fábrica em (10,7) e mercado em (17,7), todos na mesma rua. */
function town() {
  const g = blankGame(); g.mode = 'creative'; Object.keys(g.inventory).forEach((k) => { g.inventory[/** @type {'road'} */ (k)] = Infinity; });
  const h = addHome(4, 8), f = addFactory(10, 7), s = addShop('supermarket', 17, 7);
  for (let x = 4; x < 18; x++) buildEdge(x, 8, x + 1, 8);
  return { h, f, s };
}

describe('turnos e pátios', () => {
  it('quem vai trabalhar estaciona, cumpre o turno inteiro e só depois volta para casa', () => {
    const { f } = town(); let arrived = -1, left = -1, seen = null;
    for (let t = 0; t < 60 && left < 0; t += 0.05) {
      updateVehicles(0.05);
      const c = seen || game.cars.find((x) => x.state === 'WORKING'); if (!c) continue;
      if (!seen) { seen = c; arrived = t; expect(c.lot).toBe(f); }
      if (c.state === 'WORKING') { expect(c.speed).toBe(0); expect(Math.abs(c.x - f.x - 0.5)).toBeLessThan(1.5); } else left = t;
    }
    expect(arrived).toBeGreaterThan(0); expect(left - arrived).toBeGreaterThan(SHIFT - 0.5);
    expect(['LEAVING', 'RETURNING']).toContain(seen.state);
    for (let t = 0; t < 15 && seen.state !== 'IDLE'; t += 0.05) updateVehicles(0.05);
    expect(seen.state).toBe('IDLE');
  });
  it('dois carros nunca ficam na mesma vaga, nem dois caminhões na mesma doca', () => {
    town(); addHome(6, 9); addHome(13, 9); buildEdge(6, 9, 6, 8); buildEdge(13, 9, 13, 8);
    for (let t = 0; t < 180; t += 0.05) {
      step(0.05); game.running = true;
      for (const list of [game.cars, game.trucks]) { const parked = list.filter((v) => v.lot).map((v) => `${v.lot.id}:${v.spot}`); expect(new Set(parked).size).toBe(parked.length); }
      for (const f of game.factories) { expect(f.workers).toBeGreaterThanOrEqual(0); expect(f.workers).toBe(f.crew.length + game.cars.filter((c) => c.state === 'WORKING' && c.lot === f).length); }
    }
    expect(game.sales).toBeGreaterThan(5);
  });
  it('o caminhão carrega e descarrega caixa por caixa, sem criar nem perder carga', () => {
    const { f, s } = town(); f.goods = 8; f.workers = 0; f.crew = []; s.goods = 0; s.maxGoods = 20; game.cars.length = 0;
    const seen = new Set();
    for (let t = 0; t < 40; t += 0.05) { updateVehicles(0.05); const tr = f.truck; seen.add(tr.state); expect(f.goods + tr.cargo + s.goods).toBe(8); }
    for (const st of ['LOADING', 'LEAVING', 'TO_SHOP', 'DOCKING', 'UNLOADING', 'RETURNING']) expect(seen).toContain(st);
    expect(s.goods).toBeGreaterThanOrEqual(6); expect(game.goods).toBe(s.goods);
  });
  it('as manobras ficam dentro do terreno do prédio', () => {
    const b = { x: 10, y: 7 };
    for (const m of [...SPOTS.map((_, i) => parkIn(b, i)), ...DOCKS.map((_, i) => dockIn(b, i))].flat()) { expect(Math.abs(m.x - 10.5)).toBeLessThan(1.5); expect(m.y).toBeLessThan(8.2); expect(m.y).toBeGreaterThan(7); }
  });
  it('salvar no meio do turno não perde os trabalhadores nem a carga', () => {
    const { f } = town(); for (let t = 0; t < 12; t += 0.05) { step(0.05); game.running = true; }
    const stock = f.goods + f.truck.cargo, workers = Math.min(4, f.workers); deserialize(serialize());
    expect(game.factories[0].workers).toBe(workers); expect(game.factories[0].crew.length).toBe(workers); expect(game.factories[0].goods).toBe(stock);
    for (let t = 0; t < SHIFT; t += 0.05) updateVehicles(0.05); expect(game.factories[0].crew.length).toBe(0);
  });
  it('a carreta entra de ré, para reta na doca e não estica nem invade a rua', () => {
    const { f, s } = town(); game.tech.push('bitrem'); f.goods = 8; s.goods = 0; let docked = 0, bent = 0;
    for (let t = 0; t < 60; t += 0.05) {
      updateVehicles(0.05); const tr = f.truck; if (!tr.rig) continue;
      const hx = tr.x - Math.cos(tr.angle) * RIG.pin, hy = tr.y - Math.sin(tr.angle) * RIG.pin;
      expect(Math.hypot(hx - tr.wheel.x, hy - tr.wheel.y)).toBeCloseTo(RIG.axle, 3); // o baú nunca se solta nem estica
      bent = Math.max(bent, Math.abs(Math.sin(tr.angle - tr.tow)));
      if (tr.state === 'UNLOADING' || tr.state === 'IDLE') { expect(Math.sin(tr.tow)).toBeCloseTo(1, 4); expect(Math.sin(tr.angle)).toBeCloseTo(1, 4); if (tr.lot === s) docked++; }
      if (tr.moves[0]?.dock) expect(tr.y + Math.sin(tr.angle) * 0.15 - tr.lot.y).toBeLessThan(1.08);
    }
    expect(docked).toBeGreaterThan(10); expect(bent).toBeGreaterThan(0.2);
  });
});
