import { describe, it, expect, beforeEach } from 'vitest';
import { startGame } from '../src/setup.js';
import { game } from '../src/state.js';
import { isWater } from '../src/grid.js';
import { roadY, expressY } from '../src/city3d.js';
import { home, factory, market, mall, car, truck, bus } from '../src/city-models.js';

describe('cidade 3D', () => {
  beforeEach(() => startGame({ mode: 'creative', map: 'valley' }));
  it('a rua é plana na terra e sobe na ponte, sem degrau', () => {
    let land = 0, bridge = 0;
    for (let y = 0; y < game.rows; y++) for (let x = 0; x < game.cols; x++) {
      const h = roadY(x + 0.5, y + 0.5);
      if (isWater(x, y)) { expect(h).toBeCloseTo(0.16, 5); bridge++; } else { expect(h).toBe(0); land++; }
      expect(Math.abs(roadY(x + 0.55, y + 0.5) - h)).toBeLessThan(0.02);
    }
    expect(land).toBeGreaterThan(100); expect(bridge).toBeGreaterThan(20);
  });
  it('a via expressa sai do chão e volta para ele, passando por cima dos prédios', () => {
    for (const len of [4, 9, 25]) { expect(expressY(0, len)).toBe(0); expect(expressY(len, len)).toBe(0); expect(expressY(len / 2, len)).toBeGreaterThan(0.88); }
  });
  it('prédios e veículos cabem no espaço que ocupam', () => {
    const size = (/** @type {any} */ g) => { g.computeBoundingBox(); const b = g.boundingBox; return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z, b.min.y]; };
    for (const t of [1, 2, 3, 4]) { const [w, h, d, low] = size(home(t).body); expect(w).toBeLessThan(0.9); expect(d).toBeLessThan(0.9); expect(h).toBeLessThan(1.05); expect(low).toBeGreaterThan(-0.02); }
    for (const b of [factory(), market(), mall()]) expect(size(b.body)[2]).toBeLessThan(1.6);
    for (const v of [car(), truck(true), truck(false), bus()]) { const [w, , d] = size(v); expect(w).toBeLessThan(0.7); expect(d).toBeLessThan(0.28); }
  });
});
