import { describe, it, expect } from 'vitest';
import { game, setRandom, mulberry32, works, on } from '../src/state.js';
import { hourAt, nightAt, rushAt, shoppersNow, DAY_LEN } from '../src/clock.js';
import { earn, buy, price, closeWeek, upkeep, upgradeBuilding, upgradeCost } from '../src/economy.js';
import { addFactory, addShop, addFarm, addDepot, addHome } from '../src/zones.js';
import { serialize, deserialize } from '../src/save.js';
import { startGame, weekPackages, choosePackage } from '../src/setup.js';
import { step } from '../src/sim.js';
import { buildEdge } from '../src/roads.js';
import { blankGame, connect } from './helpers.js';

on('weekend', () => { if (game.mode === 'career') { choosePackage(weekPackages()[0]); game.running = true; } });

describe('relógio', () => {
  it('o dia começa às 6h, anoitece e fecha a volta sem pulo', () => {
    expect(hourAt(0)).toBe(6); expect(hourAt(25)).toBe(12); expect(hourAt(50)).toBe(18); expect(hourAt(DAY_LEN)).toBe(6);
    let last = nightAt(hourAt(0));
    for (let t = 0; t <= DAY_LEN * 2; t += 0.1) { const k = nightAt(hourAt(t)); expect(Math.abs(k - last)).toBeLessThan(0.06); last = k; }
    expect(nightAt(12)).toBe(0); expect(nightAt(23)).toBe(1); expect(nightAt(2)).toBe(1); expect([rushAt(8), rushAt(12), rushAt(18)]).toEqual(['manha', '', 'tarde']);
  });
  it('o rush concentra os clientes sem mudar o total do dia', () => {
    blankGame(); game.rush = true; let sum = 0, peak = 0;
    for (let i = 0; i < 750; i++) { game.time = i / 10; const v = shoppersNow(); sum += v; peak = Math.max(peak, v); }
    expect(sum / 750).toBeCloseTo(1, 1); expect(peak).toBeGreaterThan(1.5); game.rush = false; expect(shoppersNow()).toBe(1);
  });
});

describe('caixa da cidade', () => {
  const rich = () => { blankGame(); game.economy = true; game.money = 5000; };
  it('comprar entrega o material, encarece o próximo e barateia com a semana', () => {
    rich(); const road = game.inventory.road, p = price('road');
    expect(buy('road')).toBe(true); expect(game.inventory.road).toBe(road + 10); expect(game.money).toBe(5000 - p); expect(price('road')).toBeGreaterThan(p);
    closeWeek(); expect(price('road')).toBe(p); game.money = 10; expect(buy('road')).toBe(false); expect(game.money).toBe(10);
  });
  it('a manutenção nunca deixa o caixa negativo e o balanço fecha', () => {
    rich(); addHome(5, 5); addDepot(12, 5); for (let x = 3; x < 20; x++) buildEdge(x, 8, x + 1, 8);
    earn('sales', 100); const before = game.money, keep = upkeep(); closeWeek();
    const r = /** @type {NonNullable<typeof game.report>} */ (game.report);
    expect(game.money).toBe(before + r.tax - keep); expect(r.sales).toBe(100); expect(game.ledger.sales).toBe(0);
    game.money = 5; closeWeek(); expect(game.money).toBeGreaterThanOrEqual(0);
  });
  it('ampliar melhora cada tipo de prédio, tem limite e fica salvo', () => {
    rich(); game.money = 9999; const f = addFactory(6, 5), s = addShop('mall', 14, 5), a = addFarm(22, 5), d = addDepot(6, 12);
    const cap = [f.maxGoods, s.maxGoods, s.maxQueue, a.maxGoods];
    for (const [k, b] of /** @type {const} */ ([['factory', f], ['shop', s], ['farm', a], ['depot', d]])) { expect(upgradeBuilding(k, b)).toBe(true); expect(upgradeBuilding(k, b)).toBe(true); expect(upgradeBuilding(k, b)).toBe(false); expect(upgradeCost(k, b)).toBe(0); }
    expect([f.maxGoods, s.maxGoods, s.maxQueue, a.maxGoods]).toEqual([cap[0] + 6, cap[1] + 6, cap[2] + 4, cap[3] + 4]);
    const money = game.money; deserialize(JSON.parse(JSON.stringify(serialize())));
    expect(game.money).toBe(money); expect(game.economy).toBe(true); expect(works().every((b) => b.lvl === 2)).toBe(true); expect(game.factories[0].maxGoods).toBe(cap[0] + 6);
  });
  it('modo livre criativo não tem caixa; save antigo da carreira ganha um', () => {
    startGame({ mode: 'creative', map: 'valley' }); expect(game.economy).toBe(false); earn('sales', 50); expect(game.money).toBe(300);
    startGame({ mode: 'career', map: 'valley' }); const d = JSON.parse(JSON.stringify(serialize())); for (const k of ['rush', 'economy', 'money', 'ledger', 'report', 'bought']) delete d[k];
    deserialize(d); expect([game.rush, game.economy, game.money]).toEqual([true, true, 300]);
  });
  it('na carreira o dinheiro entra num ritmo útil, sem sobrar demais', () => {
    setRandom(mulberry32(3)); startGame({ mode: 'career', map: 'valley' }); const hub = game.shops[0].entrance, log = [];
    let week = 1;
    for (let t = 0; t < 75 * 6 && !game.over; t += 0.05) {
      if (Math.round(t * 20) % 100 === 0) { for (const b of works()) connect(b.entrance, hub); for (const h of game.homes) connect(h, hub); }
      game.running = true; step(0.05);
      if (game.week !== week && game.report) { week = game.week; const r = game.report; log.push(Math.round(r.sales + r.freight + r.orders + r.tax - r.upkeep)); }
    }
    console.log('LUCRO por semana', log.join(', '), 'caixa', Math.round(game.money));
    expect(log.length).toBeGreaterThan(3); expect(Math.max(...log)).toBeGreaterThan(120); expect(Math.max(...log)).toBeLessThan(1800);
  });
});
