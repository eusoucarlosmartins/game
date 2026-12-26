import { describe, it, expect } from 'vitest';
import { newDrag, stepDrag, QUARTER, LAUNCH, SHIFT_ZONE } from '../src/drag.js';
import { DT } from '../src/sim.js';

/** Corre sozinho: rpm de largada e o giro em que troca. */
function run(car, launchRpm, shiftAt, holdLimiter = 0) {
  const D = newDrag(car, 'facil', () => 0.5);
  const me = D.me;
  while (D.lights > DT) { me.gas = me.rpm < launchRpm; stepDrag(D); }
  me.rpm = launchRpm; me.gas = true;
  let k = 0;
  while (!me.done && k++ < 60 * 60) {
    me.shift = me.rpm >= shiftAt && me.limiter >= holdLimiter;
    stepDrag(D);
  }
  return me;
}

describe('arrancada', () => {
  it('largada no giro certo e trocas na faixa: tudo "perfeita"', () => {
    const me = run('gol', 0.7, 0.93);
    expect(me.launch).toBe('perfeita');
    expect(me.shifts.length).toBeGreaterThanOrEqual(2);
    expect(me.shifts.every((s) => s.q === 'perfeita')).toBe(true);
    expect(me.s).toBeGreaterThanOrEqual(QUARTER);
  });
  it('o tempo do Gol 1.0 nos 402 m é de carro popular', () => {
    const t = run('gol', 0.7, 0.93).time;
    expect(t).toBeGreaterThan(16.5);
    expect(t).toBeLessThan(20.5);
  });
  it('giro alto demais patina, baixo demais afoga, e os dois perdem tempo', () => {
    const good = run('sandero', 0.7, 0.93), spin = run('sandero', 0.93, 0.93), bog = run('sandero', 0.3, 0.93);
    expect(spin.launch).toBe('patinou');
    expect(bog.launch).toBe('afogou');
    expect(spin.time).toBeGreaterThan(good.time + 0.15);
    expect(bog.time).toBeGreaterThan(good.time + 0.15);
  });
  it('trocar cedo demais ou segurar no corte de giro perde tempo', () => {
    const good = run('gol', 0.7, 0.93), early = run('gol', 0.7, 0.6), late = run('gol', 0.7, 0.999, 0.6);
    expect(early.shifts[0].q).toBe('cedo');
    expect(late.shifts[0].q).toBe('tarde');
    expect(early.time).toBeGreaterThan(good.time + 0.3);
    expect(late.time).toBeGreaterThan(good.time + 0.3);
  });
  it('sem trocar, o carro para de ganhar velocidade no corte da 1ª', () => {
    const D = newDrag('gol', 'facil', () => 0.5);
    D.lights = 0; D.me.rpm = 0.7; D.me.gas = true;
    for (let i = 0; i < 12 / DT; i++) stepDrag(D);
    expect(D.me.gear).toBe(1);
    expect(D.me.v).toBeLessThanOrEqual(D.me.p.tops[0] + 0.01);
  });
  it('demorar para acelerar conta como tempo de reação', () => {
    const D = newDrag('gol', 'facil', () => 0.5);
    D.lights = 0;
    for (let i = 0; i < 0.5 / DT; i++) stepDrag(D);
    D.me.gas = true;
    stepDrag(D);
    expect(D.me.reaction).toBeGreaterThan(0.4);
    expect(D.me.launch).toBe('afogou');
  });
  it('o adversário difícil ganha do fácil, e os carros de corrida são bem mais rápidos', () => {
    const time = (level, car) => {
      const D = newDrag(car, level, () => 0.5);
      let k = 0;
      while (!D.bot.done && k++ < 60 * 60) stepDrag(D);
      return D.bot.time;
    };
    expect(time('dificil', 'gol')).toBeLessThan(time('facil', 'gol'));
    expect(time('dificil', 'cup')).toBeLessThan(13);
    expect(LAUNCH[0]).toBeLessThan(LAUNCH[1]);
    expect(SHIFT_ZONE[0]).toBeLessThan(SHIFT_ZONE[1]);
  });
});
