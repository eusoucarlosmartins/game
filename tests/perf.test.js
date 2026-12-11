import { it, expect } from 'vitest';
import { blankGame } from './helpers.js';
import { game } from '../src/state.js';
import { layPath } from '../src/roads.js';
import { addFactory, addHome, addShop } from '../src/zones.js';
import { step } from '../src/sim.js';

it('cidade grande (240 carros, malha inteira) roda bem acima de 60 passos/s', () => {
  blankGame();
  game.mode = 'creative';
  for (let y = 3; y <= 18; y += 3) layPath([[1, y], [32, y]]);
  for (let x = 2; x <= 32; x += 3) layPath([[x, 3], [x, 18]]);
  for (const [x, y] of [[4, 4], [13, 4], [22, 7], [28, 10], [7, 13]]) addFactory(x + 1, y + 1);
  for (const [x, y] of [[10, 10], [19, 13], [25, 16], [16, 7], [28, 4], [4, 16]]) addShop(y % 2 ? 'mall' : 'supermarket', x + 1, y + 1);
  let n = 0;
  for (let x = 2; x <= 32 && n < 40; x += 3) {
    for (let y = 3; y <= 18 && n < 40; y += 3) {
      if (game.homes.some((h) => h.x === x && h.y === y)) continue;
      try { addHome(x, y, 1, 4); n++; } catch { /* */ }
    }
  }
  expect(game.cars.length).toBeGreaterThanOrEqual(200);
  const t0 = performance.now();
  for (let i = 0; i < 1200; i++) step(1 / 60); // 20 s de jogo
  const perStep = (performance.now() - t0) / 1200;
  console.log(`passo médio ${perStep.toFixed(2)} ms, cargas ${game.goods}, vendas ${game.sales}`);
  expect(perStep).toBeLessThan(8);
});
