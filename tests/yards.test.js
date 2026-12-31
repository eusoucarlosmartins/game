import { describe, it, expect } from 'vitest';
import { game, setRandom, mulberry32, works } from '../src/state.js';
import { setMapSize, SCENARIOS } from '../src/config.js';
import { startGame } from '../src/setup.js';
import { settleYards, addFactory, addShop, addHome, spawnFactory, spawnShop, spawnHome, spawnFarm, fitsYard, buildDepot } from '../src/zones.js';
import { buildEdge, canBuildEdge } from '../src/roads.js';
import { footprint, isWater, cellKey } from '../src/grid.js';
import { blankGame } from './helpers.js';
import { step } from '../src/sim.js';
import { EARN } from '../src/economy.js';

/** Nenhum terreno em cima de outro, de casa, de rua ou da água. */
function clean() {
  const used = new Map(), bad = [];
  for (const b of works()) for (const c of footprint(b)) {
    const k = cellKey(c.x, c.y);
    if (used.has(k)) bad.push(`${b.id} em cima de ${used.get(k)} em ${k}`);
    if (c.y === b.y && isWater(c.x, c.y)) bad.push(`${b.id} na água`);
    if (game.adj.get(k)?.size) bad.push(`${b.id} na rua ${k}`);
    if (game.homes.some((h) => cellKey(h.x, h.y) === k)) bad.push(`${b.id} em cima de casa ${k}`);
    used.set(k, b.id);
  }
  return bad;
}

describe('pátio fundo', () => {
  it('nas fases prontas quase todo prédio tem espaço, e nenhum terreno invade outro', () => {
    let deep = 0, all = 0; const bad = [];
    for (const s of SCENARIOS) { setRandom(mulberry32(3)); startGame({ mode: 'scenarios', scenarioId: s.id }); for (const b of works()) { all++; if (b.deep) deep++; } for (const x of clean()) bad.push(`${s.id}: ${x}`); }
    setMapSize(34, 22); process.stdout.write(`Y fundos ${deep}/${all}\n`); expect(bad).toEqual([]); expect(deep / all).toBeGreaterThan(0.85);
  });
  it('prédio que nasce durante a partida nunca cai no pátio de outro', () => {
    for (let seed = 1; seed <= 12; seed++) {
      blankGame({ seed, map: 'valley' }); for (let i = 0; i < 6; i++) { spawnFactory(); spawnShop(i % 2 ? 'mall' : 'supermarket'); spawnFarm(); for (let k = 0; k < 6; k++) spawnHome(); }
      expect(clean()).toEqual([]);
      game.inventory.depot = 9; for (let y = 2; y < 20; y++) for (let x = 2; x < 32; x++) if (game.inventory.depot > 4 && fitsYard(x, y)) buildDepot(x, y);
      expect(clean()).toEqual([]); expect(works().filter((b) => b.deep).length).toBeGreaterThan(5);
    }
  });
  it('rua não passa pelo pátio de trás, e prédio com rua atrás fica compacto', () => {
    const g = blankGame(); g.inventory.road = 50; const a = addFactory(10, 10), b = addShop('mall', 20, 10); for (let x = 18; x < 23; x++) buildEdge(x, 9, x + 1, 9);
    settleYards(); expect([a.deep, b.deep]).toEqual([true, false]); expect(canBuildEdge(9, 9, 10, 9).ok).toBe(false); expect(canBuildEdge(9, 8, 10, 8).ok).toBe(true); addHome(5, 5);
  });
  it('a transportadora ganha frete por caixa entregue', () => {
    const g = blankGame(); g.inventory.road = g.inventory.depot = 90; g.chain = 0; g.economy = true; EARN.haul = 1000; addFactory(8, 10); addShop('supermarket', 20, 10); addHome(10, 12); buildDepot(14, 10); buildEdge(10, 12, 10, 11);
    for (let x = 6; x < 23; x++) buildEdge(x, 11, x + 1, 11); settleYards();
    for (let t = 0; t < 150; t += 0.05) { game.running = true; game.weekTimer = 0; for (const s of game.shops) s.alert = 0; step(0.05); }
    expect(game.depotGoods).toBeGreaterThan(5); expect(game.ledger.freight % 1000).toBeLessThan(500); expect(Math.floor(game.ledger.freight / 1000)).toBe(game.depotGoods); EARN.haul = 3; // o resto é o frete de toda entrega
  });
});
