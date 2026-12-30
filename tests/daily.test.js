import { describe, it, expect, beforeEach } from 'vitest';
import { dailyId, ensureDaily, isDaily, streak } from '../src/daily.js';
import { recordWin } from '../src/stars.js';
import { setMapSize } from '../src/config.js';
import { startGame } from '../src/setup.js';
import { serialize, deserialize } from '../src/save.js';
import { game } from '../src/state.js';
import { play } from './long-bot.js';

describe('desafio do dia', () => {
  beforeEach(() => localStorage.clear());
  it('mesma data, mesmo desafio; data inválida não vira desafio', () => {
    expect(dailyId(new Date(2027, 0, 5))).toBe('d_20270105'); expect(ensureDaily('d_20270105')).toBe(ensureDaily('d_20270105'));
    expect(ensureDaily('d_20271399')).toBeNull(); expect(isDaily('b_rio')).toBe(false);
  });
  it('a sequência conta dias seguidos, mesmo virando o ano, e espera o dia de hoje', () => {
    const today = new Date(2027, 0, 2);
    for (const d of [new Date(2026, 11, 30), new Date(2026, 11, 31), new Date(2027, 0, 1)]) { ensureDaily(dailyId(d)); recordWin(dailyId(d), 100); }
    expect(streak(today)).toBe(3); ensureDaily(dailyId(today)); recordWin(dailyId(today), 100); expect(streak(today)).toBe(4);
    expect(streak(new Date(2027, 0, 5))).toBe(0);
  });
  it('a cidade do dia salva e volta', () => {
    ensureDaily('d_20270106'); startGame({ mode: 'scenarios', scenarioId: 'd_20270106' }); const water = JSON.stringify(game.water);
    deserialize(JSON.parse(JSON.stringify(serialize()))); expect(game.scenarioId).toBe('d_20270106'); expect(JSON.stringify(game.water)).toBe(water); setMapSize(34, 22);
  });
  it('três semanas de desafios: todos dão para vencer', () => {
    const bad = [], over = [];
    for (let i = 0; i < 21; i++) { const id = dailyId(new Date(2027, 0, 1 + i)), sc = ensureDaily(id), r = play(id, 8 + i); setMapSize(34, 22); console.log(`D ${id} ${sc?.name} ${sc?.map}: ${r.result} ${r.t}s (par ${sc?.par}) ${r.why}`); if (r.result !== 'venceu') bad.push(id); else if (r.t > (sc?.par || 0) * 1.25) over.push(id); }
    expect(bad).toEqual([]); expect(over.length).toBeLessThan(4);
  }, 240000);
});
