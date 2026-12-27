import { describe, it, expect } from 'vitest';
import { CIRCUITS, buildCircuit } from '../src/track.js';
import { LOOKS, clearance, lakes } from '../src/looks.js';
import { plots } from '../src/trackside.js';

describe('beira da pista', () => {
  for (const c of CIRCUITS) it(`${c.name}: arquibancadas e boxes fora da pista e dos lagos`, () => {
    const T = buildCircuit(c.id), water = lakes(T, 26, 3);
    const side = (/** @type {number} */ s, /** @type {number} */ off) => { const p = T.pose(s); return { x: p.x - Math.sin(p.a) * off, z: p.y + Math.cos(p.a) * off, a: p.a }; };
    const list = plots(/** @type {any} */ (T), water, side, false);
    expect(list.length).toBeGreaterThan(4);
    for (const q of list) for (let along = -12; along <= 12; along += 4) for (const deep of [0, 7]) {
      const p = side(q.s, q.off + Math.sign(q.off) * deep), x = p.x + Math.cos(p.a) * along, z = p.z + Math.sin(p.a) * along;
      expect(clearance(T, x, z)).toBeGreaterThan(12.3); // a mureta fica a 12 m
      for (const w of water) expect(Math.hypot(w.x - x, w.y - z)).toBeGreaterThan(26);
    }
  });
  it('todo cenário tem cor de brita', () => { for (const L of Object.values(LOOKS)) expect(L.gravel).toHaveLength(2); });
});
