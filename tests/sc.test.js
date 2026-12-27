import { describe, it, expect } from 'vitest';
import { game, setRandom, mulberry32 } from '../src/state.js';
import { COLS, ROWS, setMapSize } from '../src/config.js';
import { startGame } from '../src/setup.js';
import { step } from '../src/sim.js';
import { cities } from '../src/sc.js';
import { isInside, isWater } from '../src/grid.js';
import { canBuildEdge } from '../src/roads.js';
import { serialize, deserialize } from '../src/save.js';
import { connect } from './helpers.js';

describe('mapa de Santa Catarina', () => {
  it('as 14 cidades ficam em terra, dentro do estado, e Florianópolis é uma ilha', () => {
    startGame({ mode: 'creative', map: 'sc' }); expect([COLS, ROWS]).toEqual([64, 44]);
    if (process.env.MAPA) for (let y = 0; y < ROWS; y++) process.stdout.write(`G ${Array.from({ length: COLS }, (_, x) => { const c = cities().find((q) => Math.floor(q.x) === x && Math.floor(q.y) === y); return c ? c.name[0] : isWater(x, y) ? '~' : game.outside?.[y][x] ? ' ' : '.'; }).join('')}\n`);
    for (const c of cities()) { const x = Math.floor(c.x), y = Math.floor(c.y); expect(isInside(x, y) && !isWater(x, y), c.name).toBe(true); }
    const f = cities().find((c) => c.name === 'Florianópolis'), seen = new Set(), open = [[Math.floor(f?.x || 0), Math.floor(f?.y || 0)]];
    while (open.length) { const [x, y] = /** @type {number[]} */ (open.pop()), k = `${x},${y}`; if (seen.has(k) || isWater(x, y) || !game.water[y]?.length || x < 0 || x >= COLS) continue; seen.add(k); open.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    expect(seen.size).toBeGreaterThan(8); expect(seen.size).toBeLessThan(40);
  });
  it('não dá para construir fora da divisa, e o mapa volta igual ao carregar', () => {
    startGame({ mode: 'creative', map: 'sc' }); const y = 3, x = 5; expect(game.outside?.[y][x]).toBe(true); expect(canBuildEdge(x, y, x + 1, y).ok).toBe(false);
    const w = JSON.stringify([game.water, game.outside]); deserialize(JSON.parse(JSON.stringify(serialize()))); expect(JSON.stringify([game.water, game.outside])).toBe(w);
    startGame({ mode: 'creative', map: 'valley' }); expect(game.outside).toBe(null);
  });
  for (const seed of [1, 2, 3, 4, 5, 6]) it(`#${seed}: dá para ligar o começo da carreira e não perder em 4 min`, () => {
    setRandom(mulberry32(seed)); startGame({ mode: 'career', map: 'sc' });
    const f = game.factories[0], s = game.shops[0]; expect(f && s && game.homes.length === 3).toBeTruthy();
    connect(f.entrance, s.entrance); for (const h of game.homes) connect({ x: h.x, y: h.y }, s.entrance);
    expect(Object.values(game.inventory).every((n) => n >= 0)).toBe(true);
    for (let t = 0; t < 240 && !game.over; t += 0.05) { game.running = true; step(0.05); }
    expect(game.over).toBe(false); expect(game.sales).toBeGreaterThan(0); setMapSize(34, 22);
  });
});
