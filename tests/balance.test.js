import { describe, it, expect } from 'vitest';
import { game, setRandom, mulberry32 } from '../src/state.js';
import { startGame } from '../src/setup.js';
import { hasRoadAt } from '../src/roads.js';
import { connect } from './helpers.js';
import { step } from '../src/sim.js';

describe('começo da carreira', () => {
  for (const map of ['valley', 'bay', 'integrated']) {
    for (const seed of [1, 2, 3, 4]) {
      it(`${map} #${seed}: dá para ligar tudo com o material inicial e não perder em 4 min`, () => {
        setRandom(mulberry32(seed));
        startGame({ mode: 'career', map });
        const f = game.factories[0], s = game.shops[0];
        connect(f.entrance, s.entrance);
        for (const h of game.homes) connect({ x: h.x, y: h.y }, s.entrance);
        expect(game.inventory.road).toBeGreaterThanOrEqual(0);
        expect(game.inventory.bridge).toBeGreaterThanOrEqual(0);
        expect(hasRoadAt(f.entrance.x, f.entrance.y) && hasRoadAt(s.entrance.x, s.entrance.y)).toBe(true);
        for (const h of game.homes) expect(hasRoadAt(h.x, h.y)).toBe(true);
        // sem mexer mais (só a verba semanal automática, sem novas ligações)
        const gameRef = game;
        let t = 0;
        while (t < 240 && !gameRef.over) {
          if (!gameRef.running && !gameRef.over) gameRef.running = true; // fim de semana: segue sem escolher
          step(0.05);
          t += 0.05;
        }
        expect(game.over).toBe(false);
        expect(game.sales).toBeGreaterThan(0);
      });
    }
  }
});
