import { describe, it, expect } from 'vitest';
import { blankGame } from './helpers.js';
import { game } from '../src/state.js';
import { layPath, stopSpot, upgradeAvenue, placeJunction } from '../src/roads.js';
import { addShop, addHome } from '../src/zones.js';

/** Todas as formas de as ruas chegarem numa célula: 8 direções, 1 a 4 braços. */
function shapes() {
  const D = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]], out = [];
  for (let m = 1; m < 256; m++) { const arms = D.filter((_, i) => m & (1 << i)); if (arms.length <= 4) out.push(arms); }
  return out;
}
describe('ponto de ônibus na calçada', () => {
  for (const kind of ['rua', 'avenida', 'rotatória']) it(`nunca cai na pista: ${kind}`, () => {
    const bad = []; let n = 0;
    for (const arms of shapes()) {
      if (kind === 'rotatória' && arms.length < 3) continue;
      blankGame({ mode: 'creative' });
      for (const [dx, dy] of arms) layPath([[10, 10], [10 + dx * 2, 10 + dy * 2]]);
      if (kind !== 'rua') for (const e of [...game.edges.values()]) upgradeAvenue(e, false);
      if (kind === 'rotatória') placeJunction(10, 10, 'roundabout');
      const q = stopSpot({ x: 10, y: 10 }); n++;
      if (q.free < 0.02 || Math.hypot(q.x - 10.5, q.y - 10.5) > 1.6) bad.push(`${JSON.stringify(arms)} ${q.free.toFixed(2)}`);
    }
    process.stdout.write(`P ${kind} ${bad.length} de ${n} ${bad.slice(0, 4).join(' ; ')}\n`);
    expect(bad).toEqual([]);
  });
  it('a esquina da foto: avenida que vira para o shopping ao norte', () => {
    blankGame({ mode: 'creative' }); addShop('mall', 12, 7); addHome(9, 11); layPath([[5, 10], [12, 10], [12, 8]]); for (const e of [...game.edges.values()]) upgradeAvenue(e, false);
    const q = stopSpot({ x: 12, y: 10 }); expect(q.free).toBeGreaterThan(0.02); expect(Math.abs(q.x - 12.5) < 0.44 && q.y < 10.5).toBe(false);
  });
  it('desvia de casa e de poste', () => {
    blankGame({ mode: 'creative' }); layPath([[6, 10], [14, 10]]); const a = stopSpot({ x: 10, y: 10 }); expect(a.y).toBeLessThan(10.5);
    expect(stopSpot({ x: 10, y: 10 }, [{ x: a.x, z: a.y }])).not.toEqual(a);
    addHome(10, 9); const b = stopSpot({ x: 10, y: 10 }); expect(b.free).toBeGreaterThan(0.02); expect(b.y > 10.5 || Math.abs(b.x - 10.5) > 0.7).toBe(true);
  });
});
