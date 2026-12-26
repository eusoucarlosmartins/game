import { describe, it, expect } from 'vitest';
import { buildCircuit } from '../src/track.js';
import { course, driver, newRace, step, total, ranking, DT } from '../src/sim.js';
import { newDrag, stepDrag } from '../src/drag.js';
import { startMsg, readStart, posMsg, readPos, readDone, cleanName, pedalForce } from '../src/online.js';
import { peerId } from '../../futebol/src/net.js';

const C = course(buildCircuit('interlagos'), 'trecho');
const wire = (m) => JSON.parse(JSON.stringify(m));

describe('pedal com meia força', () => {
  it('em cima é tudo, embaixo diminui até 30%', () => {
    expect(pedalForce(10, 0, 100)).toBe(1);
    expect(pedalForce(50, 0, 100)).toBe(1);
    expect(pedalForce(80, 0, 100)).toBeGreaterThan(0.5);
    expect(pedalForce(80, 0, 100)).toBeLessThan(0.8);
    expect(pedalForce(300, 0, 100)).toBe(0.3);
  });
  it('meia força acelera e freia menos', () => {
    const v = (key, amt, from) => {
      const R = newRace(C, [driver('gol', 'eu', true)], 0), me = R.drivers[0];
      me.v = from; me[key] = true; me[`${key}Amt`] = amt;
      for (let i = 0; i < 1.5 / DT; i++) step(R);
      return me.v;
    };
    expect(v('gas', 0.5, 15)).toBeLessThan(v('gas', 1, 15));
    expect(v('brake', 0.5, 35)).toBeGreaterThan(v('brake', 1, 35) + 2);
  });
  it('existe uma força que segura a velocidade no meio da curva', () => {
    const after = (amt) => {
      const R = newRace(C, [driver('gol', 'eu', true)], 0), me = R.drivers[0], c = C.corners[0];
      me.s = c.start; me.v = 20; me.gas = true; me.gasAmt = amt; me.thr = amt;
      for (let i = 0; i < 1 / DT; i++) step(R);
      return me.v;
    };
    expect(after(0.3)).toBeLessThan(20);
    expect(after(0.7)).toBeGreaterThan(20);
  });
});

describe('online', () => {
  it('a largada chega igual e dados estranhos são recusados', () => {
    const m = wire(startMsg({ mode: 'circuito', car: 'cup', track: 'monza', len: 'volta' }, 3.7));
    expect(readStart(m)).toEqual({ conf: { mode: 'circuito', car: 'cup', track: 'monza', len: 'volta' }, lights: 3.7 });
    expect(readStart({ ...m, car: '<img>' })).toBeNull();
    expect(readStart({ ...m, track: 'x' })).toBeNull();
    expect(readStart({ ...m, lights: 'oi' }).lights).toBe(3.5);
    expect(cleanName('  um nome comprido demais ')).toHaveLength(12);
    expect(cleanName(null)).toBe('Jogador');
  });
  it('salas de jogos diferentes não se misturam', () => {
    expect(peerId('1234', 'a-')).toBe('a-1234');
    expect(peerId('1234')).not.toBe('a-1234');
  });
  it('dois aparelhos com atraso de 120 ms veem o outro carro perto do lugar certo', () => {
    const make = () => {
      const me = driver('gol', 'eu', false, { early: 20, lazy: 10 }), o = driver('gol', 'outro');
      o.remote = true;
      return newRace(C, [me, o], 0);
    };
    const A = make(), B = make();
    B.drivers[0].skill = { early: 60, lazy: 30 };
    const post = []; // [quando chega, para quem, mensagem]
    let worst = 0, back = 0;
    for (let k = 0; k < 60 * 120 && !(A.drivers[0].done && B.drivers[0].done); k++) {
      if (k % 4 === 0) { post.push([k + 7, B, wire(posMsg(A.drivers[0]))], [k + 7, A, wire(posMsg(B.drivers[0]))]); }
      while (post.length && post[0][0] <= k) { const [, to, m] = post.shift(); readPos(to.drivers[1], m); }
      const before = A.drivers[1].s;
      step(A); step(B);
      back = Math.max(back, before - A.drivers[1].s);
      if (!B.drivers[0].done) worst = Math.max(worst, Math.abs(A.drivers[1].s - B.drivers[0].s));
    }
    expect(worst).toBeLessThan(12);
    expect(back).toBe(0); // nunca anda para trás
    readDone(A.drivers[1], total(B.drivers[0])); readDone(B.drivers[1], total(A.drivers[0]));
    // os dois aparelhos concordam em quem ganhou
    expect(ranking(A)[0]).toBe(A.drivers[0]);
    expect(ranking(B)[0]).toBe(B.drivers[1]);
  });
  it('quem desiste fica em último, mesmo estando na frente', () => {
    const o = driver('gol', 'outro'); o.remote = true; o.s = 900;
    const R = newRace(C, [driver('gol', 'eu', true), o], 0);
    readDone(o, null);
    expect(o.gaveUp).toBe(true);
    expect(ranking(R)[0]).toBe(R.drivers[0]);
  });
  it('mensagem quebrada não mexe no carro', () => {
    const o = driver('gol', 'outro');
    readPos(o, { s: 'x' });
    expect(o.net).toBeNull();
  });
  it('na arrancada, o carro do outro só anda com as mensagens dele', () => {
    const D = newDrag('gol', 'facil', () => 0.5);
    D.lights = 0; D.bot.ai = null; D.bot.remote = true;
    for (let i = 0; i < 60; i++) stepDrag(D);
    expect(D.bot.s).toBe(0);
    readPos(D.bot, { s: 30, v: 20, a: 2 });
    for (let i = 0; i < 60; i++) stepDrag(D);
    expect(D.bot.s).toBeGreaterThan(35);
  });
});
