import { describe, it, expect } from 'vitest';
import { dailyId, ensureDaily } from '../src/daily.js';
import { setMapSize, SCENARIO_BY_ID } from '../src/config.js';
import { game, on } from '../src/state.js';
import { weekPackages, choosePackage } from '../src/setup.js';
import { play } from './long-bot.js';

on('weekend', () => { choosePackage(weekPackages()[0]); game.running = true; });
describe('desafio do dia: dificil', () => {
  it('três semanas: todos dão para vencer sem ajuda', () => {
    const bad = [], over = [];
    for (let i = 0; i < 21; i++) {
      const id = dailyId(new Date(2027, 0, 1 + i), 'd'); ensureDaily(id);
      const r = play(id, 8 + i), sc = SCENARIO_BY_ID[id]; setMapSize(34, 22);
      console.log(`D ${id} ${sc.name} ${sc.map}: ${r.result} ${r.t}s (par ${sc.par}) sobra ${game.inventory.road}`);
      if (r.result !== 'venceu') bad.push(id); else if (r.t > sc.par) over.push(id);
    }
    expect(bad).toEqual([]); expect(over.length).toBeLessThan(5);
  }, 240000);
});
