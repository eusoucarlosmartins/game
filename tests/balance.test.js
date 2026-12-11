import { describe, it, expect } from 'vitest';
import { game, setRandom, mulberry32 } from '../src/state.js';
import { startGame } from '../src/setup.js';
import { buildEdge, canBuildEdge, hasRoadAt } from '../src/roads.js';
import { isWater } from '../src/grid.js';
import { step } from '../src/sim.js';

/** Menor caminho em células (8 direções) por onde dá para construir; água custa mais. @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
function route(a, b) {
  const key = (/** @type {number} */ x, /** @type {number} */ y) => `${x},${y}`;
  const dist = new Map([[key(a.x, a.y), 0]]);
  const prev = new Map();
  const open = [{ x: a.x, y: a.y, d: 0 }];
  while (open.length) {
    open.sort((p, q) => p.d - q.d);
    const c = /** @type {{x:number,y:number,d:number}} */ (open.shift());
    if (c.x === b.x && c.y === b.y) break;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = c.x + dx, ny = c.y + dy;
      const ok = canBuildEdge(c.x, c.y, nx, ny);
      if (!ok.ok && ok.reason !== 'existe') continue;
      const d = c.d + (hasRoadAt(nx, ny) ? 0.2 : 1) + (isWater(nx, ny) ? 2 : 0);
      if (d < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), d);
        prev.set(key(nx, ny), c);
        open.push({ x: nx, y: ny, d });
      }
    }
  }
  const path = [b];
  for (let c = prev.get(key(b.x, b.y)); c; c = prev.get(key(c.x, c.y))) path.unshift(c);
  return path;
}

/** @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
function connect(a, b) {
  const p = route(a, b);
  for (let i = 1; i < p.length; i++) buildEdge(p[i - 1].x, p[i - 1].y, p[i].x, p[i].y);
}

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
