import { describe, it, expect } from 'vitest';
import { GROUPS, packDef } from '../src/packs.js';
import { buildTrack, nearest, onTrack, pointAt } from '../src/track.js';
import { newRace, flick, step, rng, CAP } from '../src/race.js';
import { cpuShot } from '../src/ai.js';

/** A pista não encosta nela mesma (senão vira atalho). */
function selfOk(T, w) {
  for (let s = 0; s < T.length; s += 0.9) {
    const p = pointAt(T, s);
    for (let s2 = s + w * 3; s2 <= s + T.length - w * 3; s2 += 0.9) {
      const q = pointAt(T, s2);
      if (Math.hypot(p.x - q.x, p.y - q.y) < w + 1.1) return false;
    }
  }
  return true;
}
/** O computador bom joga sozinho a pista: quantos petelecos e quantas saídas. */
function solo(def, seed = 3) {
  const R = newRace(def, [{ name: 'cpu', color: '#000', emblem: '⭐', cpu: 1 }], seed);
  const r = rng(seed);
  for (let k = 0; k < 120 && R.phase !== 'end'; k++) {
    const s = cpuShot(R, { power: 0.03, aim: 0.04 }, r, true);
    flick(R, s.angle, s.power, s.dev);
    for (let f = 0; f < 1500 && R.phase === 'moving'; f++) step(R, 1 / 60);
  }
  return { done: R.phase === 'end', shots: R.caps[0].shots, outs: R.caps[0].outs };
}

const all = GROUPS.flatMap((g) => g.list.map((pt) => ({ g: g.id, pt })));

describe('pacotes de pistas', () => {
  it('24 pistas de F1, 8 do Brasil, 10 de rally (do 1 ao 10) e 3 de praia', () => {
    const n = (id) => (GROUPS.find((g) => g.id === id)?.list || []).length;
    expect(n('f1')).toBe(24);
    expect(n('brasil')).toBe(8);
    expect(n('rally')).toBe(10);
    expect(n('praia')).toBe(3);
    const rally = GROUPS.find((g) => g.id === 'rally')?.list || [];
    expect(rally.map((r) => r.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(all.map((a) => a.pt.id)).size).toBe(all.length);
  });
  for (const { g, pt } of all) {
    it(`${pt.name}: sem atalho, largada dentro e obstáculos na pista`, () => {
      const def = packDef(pt, g);
      const T = buildTrack(def);
      // Suzuka tem o cruzamento do "8" (o viaduto); as outras não se encostam
      if (!pt.crossing) expect(selfOk(T, def.width)).toBe(true);
      expect(T.length).toBeGreaterThan(70);
      const R = newRace(def, [1, 2, 3, 4].map((i) => ({ name: `${i}`, color: '#000', emblem: '⭐' })));
      for (const c of R.caps) expect(onTrack(R.T, c.x, c.y, CAP.r)).toBe(true);
      for (const s of def.stones || []) expect(nearest(T, s.x, s.y).dist).toBeLessThan(T.half);
      for (const sl of def.slopes || []) expect(sl.from).toBeLessThan(sl.to);
    });
  }
});

describe('dá para terminar todas', () => {
  for (const { g, pt } of all) {
    it(`${pt.name}`, () => {
      const r = solo(packDef(pt, g));
      expect(r.done, JSON.stringify(r)).toBe(true);
      expect(r.shots).toBeLessThan(80);
    }, 60000);
  }
});

describe('rally do fácil ao difícil', () => {
  it('o último (Dakar) dá bem mais trabalho que o primeiro (Portugal)', () => {
    const rally = GROUPS.find((g) => g.id === 'rally')?.list || [];
    const effort = (pt) => {
      let t = 0;
      for (const seed of [1, 2, 3]) {
        const R = newRace(packDef(pt, 'rally'), [{ name: 'k', color: '#000', emblem: '⭐', cpu: 1 }], seed);
        const r = rng(seed * 7);
        for (let k = 0; k < 120 && R.phase !== 'end'; k++) {
          const s = cpuShot(R, { power: 0.09, aim: 0.12 }, r, true);
          flick(R, s.angle, s.power, s.dev);
          for (let f = 0; f < 1500 && R.phase === 'moving'; f++) step(R, 1 / 60);
        }
        t += R.caps[0].shots + R.caps[0].outs * 2;
      }
      return t;
    };
    expect(effort(rally[9])).toBeGreaterThan(effort(rally[0]) * 1.8);
    expect(effort(rally[5])).toBeGreaterThan(effort(rally[0]));
  }, 120000);
});
