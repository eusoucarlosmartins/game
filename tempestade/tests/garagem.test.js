import { describe, it, expect } from 'vitest';
import { newGarage, readGarage, buyNode, useCar, useStyle, tune, blocked, vehicle, TREE, VEHICLES, STYLES, SLOTS } from '../src/garage.js';
import { fresh, read, reward, next, isOpen, regionDone, regionsDone, idOf, starsOf } from '../src/progress.js';
import { stage, daily, COUNT } from '../src/courses.js';

const done = (/** @type {number} */ a, forte = false) => { const s = fresh(); for (let n = 0; n < a; n++) s.camp[idOf(n)] = { time: 100, stars: 2 }; if (forte) for (let n = 0; n < COUNT; n++) s.camp[idOf(n, true)] = { time: 100, stars: 1 }; return s; };
describe('garagem', () => {
  it('compra na ordem, desconta e não compra duas vezes', () => {
    const g = newGarage(); g.coins = 100; expect(buyNode(g, 'motor1')).toBe(false);
    g.coins = 1000; expect(blocked(g, 'motor2')).toMatch(/Precisa/); expect(buyNode(g, 'motor2')).toBe(false);
    expect(buyNode(g, 'motor1')).toBe(true); expect(g.coins).toBe(1000 - TREE.motor1.cost); expect(buyNode(g, 'motor1')).toBe(false); expect(buyNode(g, 'motor2')).toBe(true);
  });
  it('dá para comprar a árvore inteira', () => { const g = newGarage(); g.coins = 1e6; for (let k = 0; k < 6; k++) for (const id of Object.keys(TREE)) buyNode(g, id); expect(g.tree.length).toBe(Object.keys(TREE).length); });
  it('veículo depende das regiões e das peças', () => {
    const g = newGarage(); g.coins = 1e6; const v = VEHICLES[1]; expect(useCar(g, v.id, v.region - 1)).toBe(false); expect(useCar(g, v.id, v.region)).toBe(true); expect(g.car).toBe(v.id); const c = g.coins; expect(useCar(g, 'triciclo', 0)).toBe(true); expect(useCar(g, v.id, 0)).toBe(true); expect(g.coins).toBe(c);
  });
  it('visual não muda o desempenho', () => { const g = newGarage(); g.coins = 1e5; const a = JSON.stringify(tune(g.tree, vehicle(g.car))); for (const s of SLOTS) for (const i of STYLES[s].items) expect(useStyle(g, s, i.id)).toBe(true); expect(JSON.stringify(tune(g.tree, vehicle(g.car)))).toBe(a); });
  it('cada degrau e cada veículo mudam a direção de verdade', () => { const base = JSON.stringify(tune()); for (const id of Object.keys(TREE)) expect(JSON.stringify(tune([id])), id).not.toBe(base); for (const v of VEHICLES.slice(1)) expect(JSON.stringify(tune([], v)), v.id).not.toBe(base); });
  it('progresso estranho não quebra nem dá vantagem', () => {
    for (const x of [null, 5, 'a', [], {}, { garage: 7 }, { garage: { coins: -5, tree: ['motor4', 'xx', '__proto__'], cars: ['nave'], car: 'nave', wear: { cor: '<b>' }, styles: [1] } }, { camp: { '1-1': { time: 'x', stars: 9 }, '9-9': { time: 1, stars: 3 } } }]) {
      const s = read(x); expect(s.garage.coins).toBeGreaterThanOrEqual(0); expect(s.garage.car).toBe('triciclo'); expect(s.garage.tree).toEqual([]); expect(starsOf(s)).toBe(0); expect(readGarage(s.garage)).toEqual(s.garage);
    }
  });
});
describe('progresso', () => {
  it('fecha e abre as fases na ordem', () => {
    const s = fresh(); expect(isOpen(s, 0)).toBe(true); expect(isOpen(s, 1)).toBe(false); expect(isOpen(s, 0, true)).toBe(false);
    const t = done(10); expect(isOpen(t, 10)).toBe(true); expect(isOpen(t, 0, true)).toBe(true); expect(isOpen(t, 1, true)).toBe(false); expect(regionDone(t, 0)).toBe(true); expect(regionsDone(t)).toBe(1); expect(next(t)).toEqual({ n: 10, forte: false }); expect(next(done(80))).toEqual({ n: 0, forte: true }); expect(next(done(80, true)).forte).toBe(true);
  });
  it('paga por peças e por estrela nova, uma vez só', () => {
    const s = fresh(), S = stage(0), a = reward(s, S, { coins: 30, time: 100, stars: 2 }, 'normal'), b = reward(s, S, { coins: 30, time: 90, stars: 1 }, 'normal'), c = reward(s, S, { coins: 30, time: 95, stars: 3 }, 'normal');
    expect(a).toBe(30 + 20 + 80); expect(b).toBe(50); expect(c).toBe(90); expect(s.camp['1-1']).toEqual({ time: 90, stars: 3 }); expect(s.garage.coins).toBe(a + b + c);
    expect(reward(s, S, { coins: 0, time: 50, stars: 0 }, 'normal')).toBe(0); expect(s.camp['1-1'].time).toBe(90);
  });
  it('desafio do dia conta um dia só e não vira fase', () => { const s = fresh(), d = daily('2026-12-30'); const a = reward(s, d, { coins: 10, time: 80, stars: 3 }, 'normal'), b = reward(s, d, { coins: 10, time: 80, stars: 3 }, 'normal'); expect(s.days).toBe(1); expect(a - b).toBe(180 + 10); /* o dobro vale só na primeira vitória do dia */ expect(s.camp).toEqual({}); reward(s, daily('2026-12-31'), { coins: 10, time: 80, stars: 1 }, 'normal'); expect(s.days).toBe(2); });
  it('guarda e lê sem perder nada', () => { const s = done(12); s.garage.coins = 777; s.run = 4; s.day = { date: '2026-12-30', stars: 2 }; s.best.normal = { time: 88, stars: 3 }; expect(read(JSON.parse(JSON.stringify(s)))).toEqual(s); });
  it('duas voltas pagam a maior parte do que há para comprar', () => { const all = Object.values(TREE).reduce((a, t) => a + t.cost, 0) + VEHICLES.reduce((a, v) => a + v.cost, 0) + SLOTS.flatMap((k) => STYLES[k].items).reduce((a, i) => a + i.cost, 0); process.stdout.write(`CUSTO ${all}\n`); expect(all).toBeGreaterThan(25000); expect(all).toBeLessThan(60000); });
});
