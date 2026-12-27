import { describe, it, expect } from 'vitest';
import { blankGame } from './helpers.js';
import { game } from '../src/state.js';
import { layPath, placeJunction, edgeBetween, upgradeAvenue, widenRoundabout, ringOf } from '../src/roads.js';
import { addFactory, addShop, addHome } from '../src/zones.js';
import { step } from '../src/sim.js';

/** Cruz com rotatória no meio e tráfego nos quatro braços. */
function cross() {
  blankGame({ mode: 'creative' });
  addFactory(20, 9); addFactory(4, 9); addShop('supermarket', 12, 3); addShop('mall', 12, 17); // entradas uma célula abaixo
  for (const [x, y] of [[8, 6], [16, 6], [8, 14], [16, 14]]) { addHome(x, y); layPath([[x, y], [x, 10]]); }
  layPath([[4, 10], [20, 10]]); layPath([[12, 4], [9, 4], [9, 10]]); layPath([[12, 10], [12, 15], [15, 15], [15, 18], [12, 18]]);
  game.inventory.roundabout = 5; expect(placeJunction(12, 10, 'roundabout')).toBe(true);
}
/** @param {number} secs */
function drive(secs) {
  let passed = 0, inside = 0, wrong = 0, overlap = 0; const last = new Map();
  for (let t = 0; t < secs; t += 0.05) {
    step(0.05); const near = [];
    for (const v of [...game.cars, ...game.trucks]) {
      if (v.lot || v.state === 'IDLE') continue;
      const d = Math.hypot(v.x - 12.5, v.y - 10.5); if (d < 0.3) inside++;
      if (d < 0.62) near.push(v);
      const a = Math.atan2(v.y - 10.5, v.x - 12.5), p = last.get(v);
      if (v.ring) { if (p !== undefined && Math.sin(a - p) > 0.001) wrong++; last.set(v, a); } else if (last.delete(v)) passed++;
    }
    for (let i = 0; i < near.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(near[i].x - near[j].x, near[i].y - near[j].y) < 0.12) overlap++;
  }
  return { passed, inside, wrong, overlap };
}
describe('rotatória', () => {
  it('os carros contornam o canteiro pela direita, sem passar por cima', () => {
    cross(); const r = drive(200); process.stdout.write(`R rua ${JSON.stringify(r)}\n`);
    expect(r.passed).toBeGreaterThan(15); expect(r.inside).toBe(0); expect(r.wrong).toBe(0);
  });
  it('com avenida ela alarga e ganha duas faixas; o toque alarga todos os braços', () => {
    cross(); expect(ringOf(12, 10).lanes.length).toBe(1); const small = ringOf(12, 10).r;
    upgradeAvenue(/** @type {any} */ (edgeBetween(12, 10, 13, 10)), false); expect(ringOf(12, 10).r).toBeGreaterThan(small); expect(ringOf(12, 10).lanes.length).toBe(2);
    expect(widenRoundabout(12, 10)).toBe(true); expect([[11, 10], [13, 10], [12, 11]].every(([x, y]) => edgeBetween(12, 10, x, y)?.isAvenue)).toBe(true);
    expect(widenRoundabout(5, 10)).toBe(false);
    const r = drive(200); process.stdout.write(`R avenida ${JSON.stringify(r)}\n`); expect(r.passed).toBeGreaterThan(15); expect(r.inside).toBe(0); expect(r.wrong).toBe(0);
  });
  it('sem avenidas suficientes, alarga só até onde dá', () => {
    cross(); game.mode = 'career'; game.inventory.avenue = 2; widenRoundabout(12, 10); expect(game.inventory.avenue).toBe(0); expect([...game.edges.values()].filter((e) => e.isAvenue).length).toBe(2);
  });
});
