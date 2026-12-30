import { describe, it, expect } from 'vitest';
import { setMapSize } from '../src/config.js';
import { LONG_SCENARIOS } from '../src/long-phases.js';
import { play } from './long-bot.js';

describe('fases longas', () => {
  for (const sc of LONG_SCENARIOS) {
    it(`${sc.name}: um jogador atento vence, etapa por etapa`, () => {
      const out = [];
      for (const seed of [8, 19, 42]) { const r = play(sc.id, seed); setMapSize(34, 22); out.push(r); console.log(`L ${sc.id} #${seed}: ${r.result} ${r.t}s etapas ${r.stages.join(',')} (par ${sc.par}) ${r.why}`); }
      expect(out.filter((r) => r.result === 'venceu').length).toBeGreaterThanOrEqual(2);
      const won = out.filter((r) => r.result === 'venceu');
      for (const r of won) expect(r.stages.length).toBe((sc.stages?.length || 0) - 1);
      expect(Math.min(...won.map((r) => r.t))).toBeLessThan(sc.par);
    }, 240000);
  }
});
