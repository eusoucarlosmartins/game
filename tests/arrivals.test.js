import { describe, it, expect } from 'vitest';
import { game, on, setRandom, mulberry32, works } from '../src/state.js';
import { startGame } from '../src/setup.js';
import { step, goalStatus } from '../src/sim.js';
import { serialize, deserialize } from '../src/save.js';
import { SCENARIO_BY_ID, CAMPAIGN_PHASES } from '../src/config.js';
import { ARRIVALS, arrivalsOf, loose, moreComing, cityDone, linkedCount } from '../src/arrivals.js';
import { linkNext, run } from './helpers.js';
import { SOL } from './arrivals-solutions.js';

let end = '';
on('victory', () => { end = 'venceu'; });
on('gameover', () => { end = 'perdeu'; });

/** Joga ligando um prédio a cada 4 s e mede o maior tempo sem nada para fazer. @param {string} id @param {number} seed */
function play(id, seed) {
  setRandom(mulberry32(seed)); end = '';
  startGame({ mode: 'scenarios', scenarioId: id, campaign: true });
  /** @type {Record<string, () => void>} */ (SOL)[id]?.();
  let t = 0, busy = 0, wait = 0, tail = 0;
  for (; t < 700 && !game.over; t += 0.05) {
    if (Math.round(t * 20) % 80 === 0 && linkNext()) { wait = Math.max(wait, t - busy); busy = t; }
    step(0.05);
  }
  tail = t - busy;
  return { end, t: Math.round(t), wait: Math.round(wait), tail: Math.round(tail) };
}

describe('chegadas nas fases prontas', () => {
  it('toda fase da campanha cresce: por chegadas ou como a carreira', () => {
    for (const p of CAMPAIGN_PHASES) expect([p.id, Boolean(ARRIVALS[p.id]?.length || SCENARIO_BY_ID[p.id].grow)]).toEqual([p.id, true]);
  });

  for (const id of Object.keys(ARRIVALS)) {
    it(`${SCENARIO_BY_ID[id].name}: vence, dentro das 3 estrelas, sem espera longa`, () => {
      const first = ['c_first', 'c_river', 'supply_chain', 'vertical_city'].includes(id);
      for (const seed of [5, 21]) {
        const r = play(id, seed);
        console.log(`${id} #${seed}: ${r.end} em ${r.t}s · maior espera ${r.wait}s · final ${r.tail}s`);
        expect(r.end).toBe('venceu');
        expect(r.wait).toBeLessThanOrEqual(first ? 50 : 90);
        expect(r.tail).toBeLessThanOrEqual(first ? 50 : 110); // no fim o 3x aparece na tela
        expect(game.inventory.road).toBeGreaterThanOrEqual(0);
        if (!SCENARIO_BY_ID[id].goal.survive) expect(r.t).toBeLessThan(SCENARIO_BY_ID[id].par);
      }
    });
  }

  it('ninguém chega enquanto houver prédio sem rua, e a vitória espera a cidade completa', () => {
    startGame({ mode: 'scenarios', scenarioId: 'c_first', campaign: true });
    run(step, 40);
    expect(game.arrived).toBe(0);
    while (linkNext());
    game.sales = game.goods = 99;
    expect(goalStatus().met).toBe(false);
    run(step, 6);
    expect(game.arrived).toBe(1); expect(loose().length).toBe(2); expect(game.over).toBe(false);
    expect(linkedCount()).toEqual({ now: 5, total: 10 });
  });

  it('o save guarda as chegadas; fase salva antes delas termina como começou', () => {
    startGame({ mode: 'scenarios', scenarioId: 'c_first', campaign: true });
    while (linkNext()); run(step, 6);
    const n = game.homes.length + works().length, d = JSON.parse(JSON.stringify(serialize()));
    expect(deserialize(d)).toBe(true); expect(game.arrived).toBe(1); expect(game.homes.length + works().length).toBe(n);
    delete d.arrived; deserialize(d); while (linkNext());
    expect(arrivalsOf().length).toBe(3); expect(moreComing()).toBe(false); expect(cityDone()).toBe(true);
  });
});
