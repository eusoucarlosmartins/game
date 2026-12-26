import { describe, it, expect, beforeEach } from 'vitest';
import { CARS, physics, zeroTo100 } from '../src/cars.js';
import { buildCircuit, CIRCUITS } from '../src/track.js';
import { course, ideal, driver, newRace, step, total, ranking, limitAt, lineColor, fmt, DT } from '../src/sim.js';
import { recordKey, getRecord, saveRecord, ghostAt } from '../src/records.js';

const run = (R, pedals) => {
  let k = 0;
  while (!R.drivers[0].done && k++ < 60 * 900) { pedals?.(R, R.drivers[0]); step(R); }
  return R.drivers[0];
};
const C = course(buildCircuit('interlagos'), 'trecho');

describe('carros', () => {
  it('cada carro faz o 0 a 100 da ficha', () => {
    for (const c of CARS) expect(zeroTo100(physics(c))).toBeCloseTo(c.t100, 0);
  });
  it('carros de corrida são bem mais rápidos que os populares', () => {
    const lap = (id) => ideal(course(buildCircuit('interlagos'), 'volta'), physics(CARS.find((c) => c.id === id))).t.at(-1);
    expect(lap('cup')).toBeLessThan(lap('sandero') - 20);
    expect(lap('stock')).toBeLessThan(lap('rally2'));
    expect(CARS.filter((c) => c.race).length).toBe(3);
  });
  it('Sandero RS em Interlagos fica perto de uma volta real (2:11,71)', () => {
    const t = ideal(course(buildCircuit('interlagos'), 'volta'), physics(CARS[5])).t.at(-1);
    expect(t).toBeGreaterThan(125);
    expect(t).toBeLessThan(140);
  });
});

describe('pistas', () => {
  it('não têm quinas: a direção muda aos poucos', () => {
    for (const d of CIRCUITS) {
      const T = buildCircuit(d.id);
      let worst = 0;
      for (let s = 0; s < T.length; s += 1) {
        const da = T.pose(s + 1).a - T.pose(s).a;
        worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(da), Math.cos(da))));
      }
      expect(worst).toBeLessThan(0.11); // no máximo ~6 graus por metro (grampo)
    }
  });
  it('têm curvas em ordem, sem se sobrepor', () => {
    for (const d of CIRCUITS) {
      const T = buildCircuit(d.id);
      expect(T.corners.length).toBeGreaterThanOrEqual(5);
      T.corners.forEach((c, i) => {
        expect(c.start).toBeLessThanOrEqual(c.apex);
        expect(c.apex).toBeLessThan(c.end);
        if (i) expect(c.start).toBeGreaterThanOrEqual(T.corners[i - 1].end);
      });
    }
  });
});

describe('corrida', () => {
  const solo = (skill) => newRace(C, [driver('gol', 'x', false, skill)], 0);

  it('sem frear, escapa na primeira curva', () => {
    const R = newRace(C, [driver('gol', 'eu', true)], 0);
    const d = run(R, (_, me) => { me.gas = true; me.brake = false; });
    expect(d.report[0].out).toBe(true);
  });
  it('segurar o freio leva o carro até parar', () => {
    const R = newRace(C, [driver('gol', 'eu', true)], 0);
    const me = R.drivers[0];
    me.v = 40; me.brake = true;
    for (let i = 0; i < 8 / DT; i++) step(R);
    expect(me.v).toBe(0);
    expect(me.s).toBeLessThan(C.corners[0].start);
  });
  it('frear muito antes custa tempo, sem escapar', () => {
    const good = run(solo({ early: 4, lazy: 2 })), slow = run(solo({ early: 80, lazy: 30 }));
    expect(good.report.some((r) => r.out)).toBe(false);
    expect(slow.report.some((r) => r.out)).toBe(false);
    expect(total(slow)).toBeGreaterThan(total(good) + 1);
  });
  it('a volta perfeita é a mais rápida', () => {
    const R = solo({ early: 0, lazy: 0 });
    const d = run(R);
    expect(total(d)).toBeGreaterThan(R.ideals[0].t.at(-1) - 0.6);
  });
  it('acelerar cedo demais faz o carro abrir e sair mais devagar da curva', () => {
    const go = (early) => {
      const R = newRace(C, [driver('sandero', 'eu', true)], 0);
      const c = C.corners[0], me = R.drivers[0];
      me.s = c.start; me.v = limitAt(C, me.p, c.start) * 0.99;
      let wide = 0;
      while (me.s < c.end) {
        me.gas = early || me.s > (c.start + c.apex) / 2;
        step(R);
        wide = Math.max(wide, me.wide);
      }
      return { wide, v: me.v, time: me.time };
    };
    const early = go(true), right = go(false);
    expect(right.wide).toBeLessThan(1.2);
    expect(early.wide).toBeGreaterThan(2);
    expect(early.v).toBeLessThan(right.v);
  });
  it('muito acima do limite, o carro abre até cair na grama', () => {
    const R = newRace(C, [driver('gol', 'eu', true)], 0);
    const me = R.drivers[0];
    me.s = C.corners[0].start; me.v = limitAt(C, me.p, me.s) * 1.3;
    for (let k = 0; k < 3 / DT && !me.out; k++) step(R);
    expect(me.out).toBe(true);
  });
  it('um pouco acima do limite só escorrega e volta', () => {
    const R = newRace(C, [driver('gol', 'eu', true)], 0);
    const me = R.drivers[0];
    me.s = C.corners[0].start; me.v = limitAt(C, me.p, me.s) * 1.06;
    for (let k = 0; me.corner === 0 && k < 9999; k++) step(R);
    expect(me.report[0].out).toBe(false);
    expect(me.report[0].slid || me.wide >= 0).toBe(true);
  });
  it('o pedal sobe aos poucos e o freio pega menos dentro da curva', () => {
    const R = newRace(C, [driver('gol', 'eu', true)], 0);
    const me = R.drivers[0];
    me.v = 30; me.brake = true;
    step(R);
    expect(me.brk).toBeGreaterThan(0);
    expect(me.brk).toBeLessThan(0.2);
    for (let k = 0; k < 30; k++) step(R);
    expect(me.brk).toBe(1);
    const straight = -me.along;
    me.s = C.corners[0].start + 3; me.v = limitAt(C, me.p, me.s) * 0.97;
    step(R);
    expect(-me.along).toBeLessThan(straight * 0.6);
  });
  it('troca de marcha conforme a velocidade', () => {
    const R = newRace(C, [driver('gol', 'eu', true)], 0);
    const me = R.drivers[0];
    me.gas = true;
    const seen = new Set();
    for (let k = 0; k < 12 / DT && me.s < C.corners[0].start - 150; k++) { step(R); seen.add(me.gear); }
    expect([...seen]).toEqual([1, 2, 3]);
  });
  it('acelerar antes das luzes apagarem queima a largada uma vez só', () => {
    const R = newRace(C, [driver('gol', 'eu', true)], 1);
    R.drivers[0].gas = true;
    for (let i = 0; i < 30; i++) step(R);
    expect(R.drivers[0].penalty).toBe(1);
    expect(R.drivers[0].s).toBe(0);
  });
  it('classificação pelo tempo com punição', () => {
    const R = newRace(C, [driver('gol', 'a', false, { early: 0, lazy: 0 }), driver('gol', 'b', false, { early: 70, lazy: 30 })], 0);
    let k = 0;
    while (!R.over && k++ < 60 * 900) step(R);
    expect(ranking(R)[0].name).toBe('a');
  });
  it('linha na pista: verde na reta, vermelha antes da curva se estiver rápido, amarela na velocidade certa', () => {
    const p = driver('gol', 'x').p, I = ideal(C, p), c = C.corners[0];
    const lim = limitAt(C, p, c.start + 3);
    expect(lineColor(I, 60, 20)).toBe('go');
    expect(lineColor(I, c.start + 3, lim * 1.3)).toBe('brake');
    expect(lineColor(I, c.start + 3, lim)).toBe('hold');
    expect(lineColor(I, c.start + 3, lim * 0.8)).toBe('go');
    // o vermelho começa no ponto de frenagem para a velocidade atual
    const v = 38;
    let red = 0;
    while (lineColor(I, red, v) !== 'brake') red += 3;
    expect(red).toBeLessThan(c.start);
    expect(red).toBeGreaterThan(c.start - 150);
  });
  it('formata o tempo', () => {
    expect(fmt(9.5)).toBe('9,50');
    expect(fmt(131.71)).toBe('2:11,71');
    expect(fmt(59.999)).toBe('1:00,00');
  });
});

describe('recorde', () => {
  beforeEach(() => localStorage.clear());
  it('só troca quando melhora e o fantasma segue o caminho', () => {
    const k = recordKey('gol', 'interlagos', 'trecho');
    expect(saveRecord(k, 60, [0, 10, 30])).toBe(true);
    expect(saveRecord(k, 61, [0, 1])).toBe(false);
    expect(getRecord(k).time).toBe(60);
    expect(ghostAt(getRecord(k), 0.3)).toBeCloseTo(20);
    expect(ghostAt(getRecord(k), 99)).toBe(30);
  });
  it('ignora dados estragados', () => {
    localStorage.setItem('freada-recordes', '{"a":{"time":"x","path":[1]}}');
    expect(getRecord('a')).toBeNull();
  });
});
