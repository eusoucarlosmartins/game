import { it, expect, describe } from 'vitest';
import { buildCircuit, CIRCUITS } from '../src/track.js';
import { course, driver, newRace, step, advice, brakeIn, total } from '../src/sim.js';

/** Piloto que só obedece à placa, com atraso de reação. */
function lap(track, car, { react = 0.25, gas = 1 } = {}) {
  const C = course(buildCircuit(track), 'volta'), R = newRace(C, [driver(car, 'eu', true)], 0), d = R.drivers[0], queue = [], n = Math.round(react * 60);
  for (let k = 0; !d.done && k < 60 * 400; k++) {
    queue.push(advice(C, R.ideals[0], d).act);
    const act = queue[Math.max(0, queue.length - 1 - n)];
    d.brake = act === 'brake'; d.gas = act === 'free' || act === 'soon' || act === 'gas'; d.gasAmt = gas;
    if (act === 'hold' && d.v < Math.sqrt(d.p.lat * C.corners[d.corner].radius) * 0.94) { d.gas = true; d.gasAmt = 0.4; }
    step(R);
  }
  return { d, R };
}
const CARS = ['kwid', 'gol', 'sandero', 'rally2', 'stock', 'cup'];

describe('ponto de freada', () => {
  for (const car of CARS) it(`${car}: quem obedece à placa faz todas as pistas sem escapar e nunca ouve que errou o ponto`, () => {
    let corners = 0, out = 0, slid = 0, wrong = 0, fast = 0, worst = 0, extra = 0;
    for (const t of CIRCUITS) for (const o of [{}, { react: 0.4 }, { react: 0.1, gas: 0.8 }]) {
      const { d, R } = lap(t.id, car, o);
      expect(d.done, t.id).toBe(true);
      for (const r of d.report) { corners++; out += Number(r.out); slid += Number(r.slid); wrong += Number(r.call === 'early' || r.call === 'late'); fast = Math.max(fast, -r.slow); worst = Math.max(worst, r.slow > 0 && r.call ? r.slow : 0); }
      if (!o.react) extra = Math.max(extra, total(d) / R.ideals[0].t.at(-1) - 1);
    }
    expect(out).toBe(0);
    expect(fast).toBeLessThan(6); // km/h acima do certo ao entrar
    expect(worst).toBeLessThan(20);
    expect(slid / corners).toBeLessThan(0.02);
    expect(wrong / corners).toBeLessThan(0.02);
    expect(extra).toBeLessThan(0.08);
  }, 30000);

  it('o ponto muda com a velocidade: mais rápido freia antes', () => {
    const C = course(buildCircuit('interlagos'), 'volta'), R = newRace(C, [driver('gol', 'x', true)], 0), I = R.ideals[0], p = R.drivers[0].p, s = C.corners[0].start - 160;
    expect(brakeIn(I, p, s, 42, false)).toBeLessThan(brakeIn(I, p, s, 34, false) - 10);
    expect(brakeIn(I, p, C.corners[0].start - 5, 42)).toBeLessThan(0);
    expect(brakeIn(I, p, 0, 10, false)).toBe(Infinity);
  });
  it('não reclama de entrar devagar quando o carro nem teria como chegar mais rápido', () => {
    const { d } = lap('interlagos', 'kwid', { react: 0.1 });
    for (const r of d.report) if (r.call === null) expect(r.slow).toBeLessThan(15);
  });
  it('julga cedo, no ponto e tarde pela velocidade real, e ignora um toque de leve', () => {
    const go = (when, tap = false) => {
      const C = course(buildCircuit('interlagos'), 'volta'), R = newRace(C, [driver('gol', 'x', true)], 0), d = R.drivers[0], v1 = Math.sqrt(d.p.lat * C.corners[0].radius);
      let on = false, k = 0, tapped = 0;
      while (d.corner === 0 && k++ < 9999) {
        const left = brakeIn(R.ideals[0], d.p, d.s, d.v);
        if (left <= when && d.v > v1) on = true;
        if (d.v <= v1 * 1.02 || d.s > C.corners[0].apex) on = false;
        d.brake = on || (tap && left < 80 && tapped++ < 8); d.gas = !d.brake && (d.s < C.corners[0].start - 40 || d.s > C.corners[0].apex);
        step(R);
      }
      return d.report[0];
    };
    expect(go(60).call).toBe('early'); expect(go(6).call).toBe('ok'); expect(go(-14).call).toBe('late'); expect(go(6, true).call).toBe('ok');
  });
});
