import { describe, it, expect, beforeEach } from 'vitest';
import { dailyId, ensureDaily, isDaily, streak, month, dailyStars, LEVELS } from '../src/daily.js';
import { PRIZES, prizeCount, useLook, looks, loadLooks } from '../src/prizes.js';
import { exportProgress, mergeProgress } from '../src/world.js';
import { bestStars } from '../src/stars.js';
import { recordWin } from '../src/stars.js';
import { setMapSize, SCENARIO_BY_ID } from '../src/config.js';
import { giveReward, rewardOf } from '../src/stages.js';
import { startGame } from '../src/setup.js';
import { serialize, deserialize } from '../src/save.js';
import { game } from '../src/state.js';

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
  it('três níveis: mesmo mapa e tema, menos material e mais estrelas', () => {
    const [f, m, d] = LEVELS.map((l) => ensureDaily(dailyId(new Date(2027, 0, 8), l.id)));
    expect([f?.map, f?.seed]).toEqual([d?.map, d?.seed]); expect(f?.inventory.road).toBeGreaterThan(m?.inventory.road || 0); expect(m?.inventory.road).toBeGreaterThan(d?.inventory.road || 0);
    expect(f?.goal.fleet).toBeLessThan(m?.goal.fleet || 0); expect(ensureDaily('d_20270108x')).toBeNull();
    recordWin('d_20270108f', 100, true); expect(dailyStars()).toBe(0); recordWin('d_20270108', 100, true); expect(dailyStars()).toBe(1); recordWin('d_20270108d', 100, true); expect(dailyStars()).toBe(2);
    expect(month(new Date(2027, 0, 8))[7]).toBe(3); expect(month(new Date(2027, 1, 1)).length).toBe(28); expect(streak(new Date(2027, 0, 8))).toBe(1);
  });
  it('7 dias no mês abrem um prêmio; o que não foi ganho não liga; a cópia leva tudo', () => {
    const win = (/** @type {number} */ n, mon = 0) => { for (let i = 1; i <= n; i++) { const id = dailyId(new Date(2027, mon, i), 'f'); ensureDaily(id); recordWin(id, 100, false); } };
    win(6); expect(prizeCount()).toBe(0); expect(useLook(PRIZES[0].id)).toBe(false);
    win(7); expect(prizeCount()).toBe(1); expect(useLook(PRIZES[0].id)).toBe(true); expect(looks.car).toEqual(PRIZES[0].car); expect(useLook(PRIZES[1].id)).toBe(false);
    const copy = JSON.parse(JSON.stringify(exportProgress())); localStorage.clear(); loadLooks(); expect(looks.carId).toBe('');
    mergeProgress(copy); expect(prizeCount()).toBe(1); expect(Object.keys(bestStars()).length).toBe(7);
    win(7, 1); expect(prizeCount()).toBe(2); win(31, 2); expect(prizeCount()).toBe(5);
  });
  it('a cidade do dia salva e volta', () => {
    ensureDaily('d_20270106'); startGame({ mode: 'scenarios', scenarioId: 'd_20270106' }); const water = JSON.stringify(game.water);
    deserialize(JSON.parse(JSON.stringify(serialize()))); expect(game.scenarioId).toBe('d_20270106'); expect(JSON.stringify(game.water)).toBe(water); setMapSize(34, 22);
  });
  it('o aviso da etapa mostra exatamente o que entra no estoque', () => {
    startGame({ mode: 'scenarios', scenarioId: 'l_plan', campaign: true }); const gift = SCENARIO_BY_ID.l_plan.stages?.[0].reward, before = { ...game.inventory };
    giveReward(gift); for (const [k, n] of Object.entries(rewardOf(gift) || {})) expect(game.inventory[/** @type {'road'} */ (k)] - before[/** @type {'road'} */ (k)]).toBe(n);
  });
});
