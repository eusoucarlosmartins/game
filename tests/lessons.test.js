import { describe, it, expect } from 'vitest';
import { game } from '../src/state.js';
import { startGame } from '../src/setup.js';
import { step } from '../src/sim.js';
import { buildEdge } from '../src/roads.js';
import { linkNext } from './helpers.js';
import { phaseTools } from '../src/campaign.js';
import { tutorial, startTutorial, advanceTutorial, tutorialDrag } from '../src/tutorial.js';

/** Faz exatamente o que a mãozinha mostra. @param {string} id */
function follow(id) {
  startGame({ mode: 'scenarios', scenarioId: id, tools: phaseTools(id), campaign: true }); startTutorial(id);
  let drags = 0;
  for (; tutorial.active && drags < 12; drags++) {
    const way = tutorialDrag(); if (!way.length) break;
    for (let i = 1; i < way.length; i++) { let { x, y } = way[i - 1]; while (x !== way[i].x || y !== way[i].y) { const nx = x + Math.sign(way[i].x - x), ny = y + Math.sign(way[i].y - y); buildEdge(x, y, nx, ny); x = nx; y = ny; } }
    advanceTutorial();
  }
  for (let t = 0; t < 400 && !game.over; t += 0.05) { if (Math.round(t * 20) % 80 === 0) linkNext(); step(0.05); }
  advanceTutorial();
  return drags;
}
describe('lições das primeiras fases', () => {
  it('quem só segue a mãozinha vence a fase 1 e a fase 2', () => {
    expect(follow('c_first')).toBeLessThanOrEqual(4); expect(game.sales).toBeGreaterThanOrEqual(12); expect(tutorial.active).toBe(false); expect(game.over).toBe(true);
    expect(follow('c_river')).toBeLessThanOrEqual(5); expect(game.sales).toBeGreaterThanOrEqual(24); expect(game.over).toBe(true);
  });
});
