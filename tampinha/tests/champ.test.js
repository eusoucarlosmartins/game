import { describe, it, expect } from 'vitest';
import { CUPS, CARS, POINTS, newChamp, addResult, table, gridOrder, finished, champTrack } from '../src/champ.js';
import { newRace, CAP } from '../src/race.js';
import { onTrack } from '../src/track.js';

const drivers = Array.from({ length: CARS }, (_, i) => ({ name: `P${i}`, color: '#000', emblem: '⭐', cpu: i ? 2 : 0 }));

describe('campeonato', () => {
  it('6 tampinhas cabem na largada de todas as pistas, sem uma em cima da outra', () => {
    const seen = new Set();
    for (const cup of CUPS) for (const def of cup.tracks()) {
      if (seen.has(def.id)) continue;
      seen.add(def.id);
      const R = newRace(def, drivers);
      for (const c of R.caps) expect(onTrack(R.T, c.x, c.y, CAP.r), def.id).toBe(true);
      for (let i = 0; i < CARS; i++) for (let j = i + 1; j < CARS; j++) {
        expect(Math.hypot(R.caps[i].x - R.caps[j].x, R.caps[i].y - R.caps[j].y), def.id).toBeGreaterThanOrEqual(CAP.r * 2);
      }
    }
  });
  it('quem larga mais atrás tem um pouco mais de caminho', () => {
    const R = newRace(champTrack('monaco'), drivers);
    expect(R.caps[5].progress).toBeLessThan(R.caps[0].progress);
  });
  it('pontos por posição e campeão no fim', () => {
    const C = newChamp('rua', 4, drivers, 1);
    expect(C.races.length).toBe(4);
    addResult(C, [2, 0, 1, 3, 4, 5]);
    expect(C.drivers[2].points).toBe(POINTS[0]);
    expect(C.drivers[0].points).toBe(POINTS[1]);
    expect(finished(C)).toBe(false);
    addResult(C, [0, 2, 1, 3, 4, 5]);
    addResult(C, [0, 1, 2, 3, 4, 5]);
    addResult(C, [5, 0, 1, 2, 3, 4]);
    expect(finished(C)).toBe(true);
    expect(table(C)[0].i).toBe(0);
    // quem está em último na tabela larga na frente
    expect(gridOrder(C)[0]).toBe(table(C)[CARS - 1].i);
  });
  it('empate de pontos: desempata por vitórias', () => {
    const C = newChamp('rua', 2, drivers, 1);
    addResult(C, [0, 1, 2, 3, 4, 5]); // 0: 10, 1: 8
    addResult(C, [2, 1, 0, 3, 4, 5]); // 0: 16, 1: 16 (0 tem 1 vitória)
    expect(C.drivers[0].points).toBe(C.drivers[1].points);
    expect(table(C)[0].i === 0 || table(C)[0].i === 2).toBe(true);
    expect(table(C).findIndex((r) => r.i === 0)).toBeLessThan(table(C).findIndex((r) => r.i === 1));
  });
  it('copas grandes escolhem pistas espalhadas; a surpresa sorteia e não repete', () => {
    const f1 = newChamp('f1', 6, drivers, 1);
    expect(new Set(f1.races).size).toBe(6);
    const a = newChamp('mista', 8, drivers, 5), b = newChamp('mista', 8, drivers, 9);
    expect(new Set(a.races).size).toBe(8);
    expect(a.races.join()).not.toBe(b.races.join());
  });
});
