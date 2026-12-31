import { describe, it, expect } from 'vitest';
import { game, on, setRandom, mulberry32 } from '../src/state.js';
import { SCENARIOS } from '../src/config.js';
import { startGame } from '../src/setup.js';
import { step } from '../src/sim.js';
import { buildEdge, edgeBetween, eraseAt, upgradeAvenue } from '../src/roads.js';
import { busClick } from '../src/transit.js';
import { connect, linkNext } from './helpers.js';

/** Constrói em linha reta, cobrando estoque. @param {[number, number][]} pts */
function road(pts) {
  for (let i = 0; i < pts.length - 1; i++) {
    let [x, y] = pts[i];
    const [tx, ty] = pts[i + 1];
    while (x !== tx || y !== ty) {
      const nx = x + Math.sign(tx - x), ny = y + Math.sign(ty - y);
      if (!buildEdge(x, y, nx, ny) && !edgeBetween(x, y, nx, ny)) throw new Error(`não deu para construir ${x},${y} → ${nx},${ny}`);
      x = nx;
      y = ny;
    }
  }
}

/** Soluções de referência: o que um jogador faria para consertar cada missão. */
const SOLUTIONS = {
  fix_detour: () => road([[7, 12], [29, 12]]),
  fix_oneway: () => {
    for (let x = 5; x < 29; x++) {
      const e = /** @type {any} */ (edgeBetween(x, 11, x + 1, 11));
      while (e.oneWay !== 0) upgradeAvenue(e, true);
    }
  },
  fix_isolated: () => {
    for (const [x, y] of [[25, 9], [27, 6], [24, 4], [29, 9], [30, 4]]) connect({ x, y }, { x: 14, y: 15 });
  },
  fix_bus: () => {
    eraseAt(16, 11);
    eraseAt(10, 11);
    busClick(5, 9);
    busClick(28, 8);
    busClick(5, 13);
    busClick(28, 14);
  },
  fix_bridge: () => road([[9, 14], [27, 14]]),
};

/** @param {string} id @param {(() => void) | undefined} fix */
function play(id, fix) {
  setRandom(mulberry32(3));
  startGame({ mode: 'scenarios', scenarioId: id });
  if (fix) fix();
  let result = 'tempo';
  on('victory', () => { result = 'venceu'; });
  on('gameover', () => { if (result === 'tempo') result = 'perdeu'; });
  let t = 0;
  for (; t < 650 && !game.over; t += 0.05) { if (fix && Math.round(t * 20) % 80 === 0) linkNext(); step(0.05); }
  return { result, t: Math.round(t), inv: game.inventory };
}

describe('missões de consertar', () => {
  for (const sc of SCENARIOS.filter((s) => s.kind === 'fix')) {
    it(`${sc.name}: sem conserto não vence; com o conserto vence`, () => {
      const bad = play(sc.id, undefined);
      const good = play(sc.id, SOLUTIONS[/** @type {keyof typeof SOLUTIONS} */ (sc.id)]);
      console.log(`${sc.id}: sem conserto ${bad.result} (${bad.t}s) · com conserto ${good.result} (${good.t}s, par ${sc.par}s)`);
      expect(bad.result).not.toBe('venceu');
      expect(good.result).toBe('venceu');
      expect(Object.values(good.inv).every((n) => n >= 0)).toBe(true);
    });
  }
});
