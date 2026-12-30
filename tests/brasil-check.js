import { describe, it, expect } from 'vitest';
import { SCENARIO_BY_ID, setMapSize } from '../src/config.js';
import { BRASIL_ACTS } from '../src/brasil.js';
import { play } from './long-bot.js';

/** Um arquivo por ato, para rodarem ao mesmo tempo. @param {string} act */
export function checkAct(act) {
  describe(`Volta pelo Brasil, ato ${act}`, () => {
    for (const { id } of BRASIL_ACTS.find((a) => a.id === act)?.phases || []) {
      const sc = SCENARIO_BY_ID[id];
      it(`${sc.name}: dá para vencer, e as 3 estrelas são possíveis`, () => {
        const out = [8, 19, 42].map((seed) => { const r = play(id, seed); setMapSize(34, 22); console.log(`L ${id} #${seed}: ${r.result} ${r.t}s etapas ${r.stages.join(',')} (par ${sc.par}) ${r.why}`); return r; });
        const won = out.filter((r) => r.result === 'venceu');
        expect(won.length).toBeGreaterThanOrEqual(2);
        expect(Math.min(...won.map((r) => r.t))).toBeLessThan(sc.par);
      }, 240000);
    }
  });
}
