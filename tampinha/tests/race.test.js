import { describe, it, expect } from 'vitest';
import { TRACKS, SURFACES } from '../src/tracks.js';
import { buildTrack, nearest, onTrack, pointAt, surfaceAt } from '../src/track.js';
import { newRace, flick, step, simulate, goal, CAP, checkpointsFor, standings } from '../src/race.js';
import { newMeter, updateMeter, tapMeter, METER } from '../src/meter.js';
import { bestShot, cpuShot, LEVELS } from '../src/ai.js';
import { rng } from '../src/race.js';

const racers = (n) => Array.from({ length: n }, (_, i) => ({ name: `J${i}`, color: '#f00', emblem: '⭐' }));
/** @param {any} R */
const settle = (R) => { for (let k = 0; k < 1200 && R.phase === 'moving'; k++) step(R, 1 / 60); };

describe('pistas', () => {
  for (const def of TRACKS) {
    it(`${def.name}: pista fechada, larga o bastante e sem se encostar`, () => {
      const T = buildTrack(def);
      expect(T.length).toBeGreaterThan(60);
      // a pista não pode passar perto dela mesma (senão vira atalho)
      const step = 0.7;
      for (let s = 0; s < T.length; s += step) {
        const p = pointAt(T, s);
        for (let s2 = 0; s2 < T.length; s2 += step) {
          const gap = Math.min(Math.abs(s2 - s), T.length - Math.abs(s2 - s));
          if (gap < def.width * 3) continue;
          const q = pointAt(T, s2);
          expect(Math.hypot(p.x - q.x, p.y - q.y), `${def.id} em ${s.toFixed(0)} e ${s2.toFixed(0)}`).toBeGreaterThan(def.width + 1.2);
        }
      }
    });
    it(`${def.name}: largada dentro da pista e todas as tampinhas cabem`, () => {
      const R = newRace(def, racers(4));
      for (const c of R.caps) expect(onTrack(R.T, c.x, c.y, CAP.r)).toBe(true);
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(Math.hypot(R.caps[i].x - R.caps[j].x, R.caps[i].y - R.caps[j].y)).toBeGreaterThanOrEqual(CAP.r * 2);
    });
    it(`${def.name}: pedrinhas e poças ficam na pista`, () => {
      const T = buildTrack(def);
      for (const s of def.stones || []) expect(nearest(T, s.x, s.y).dist).toBeLessThan(T.half);
      for (const p of def.patches || []) expect(nearest(T, p.x, p.y).dist).toBeLessThan(T.half + 0.5);
    });
  }
});

describe('física', () => {
  it('quanto mais atrito, menos a tampinha anda (mesma força)', () => {
    const d = {};
    for (const surface of ['asfalto', 'barro', 'grama', 'lama']) {
      const def = /** @type {any} */ ({ ...TRACKS[0], surface, patches: [], stones: [], width: 400 });
      const R = newRace(def, racers(1));
      const x0 = R.caps[0].x, y0 = R.caps[0].y;
      flick(R, 0, 0.6);
      settle(R);
      d[surface] = Math.hypot(R.caps[0].x - x0, R.caps[0].y - y0);
    }
    expect(d.asfalto).toBeGreaterThan(d.barro);
    expect(d.barro).toBeGreaterThan(d.grama);
    expect(d.grama).toBeGreaterThan(d.lama);
    // fórmula do atrito constante: d = v²/(2a)
    expect(d.asfalto).toBeCloseTo((0.6 * CAP.vmax) ** 2 / (2 * SURFACES.asfalto.friction), 0);
  });
  it('força máxima no asfalto sai da pista na primeira curva; força certa não sai', () => {
    const R = newRace(TRACKS[0], racers(1));
    const c = R.caps[0];
    const ahead = pointAt(R.T, c.s + 8);
    const ang = Math.atan2(ahead.y - c.y, ahead.x - c.x);
    expect(simulate(R, ang, 1).out).toBe(true);
    const b = bestShot(R);
    const r = simulate(R, b.angle, b.power);
    expect(r.out).toBe(false);
    expect(r.gain).toBeGreaterThan(4);
  });
  it('antes da 1ª bandeirinha, quem sai da pista volta para a largada', () => {
    const R = newRace(TRACKS[0], racers(2));
    const c = R.caps[0];
    const from = { x: c.x, y: c.y };
    flick(R, R.T.startDir - Math.PI / 2, 1); // atravessado, para fora (longe da outra tampinha)
    settle(R);
    expect(R.events.some((e) => e.e === 'out')).toBe(true);
    expect(c.x).toBeCloseTo(from.x);
    expect(c.y).toBeCloseTo(from.y);
    expect(R.turn).toBe(1);
  });
  it('cada pista tem bandeirinhas espalhadas (pelo menos 2)', () => {
    for (const def of TRACKS) {
      const T = buildTrack(def);
      const cps = checkpointsFor(T);
      expect(cps.length).toBeGreaterThanOrEqual(2);
      for (let k = 1; k < cps.length; k++) expect(cps[k].s - cps[k - 1].s).toBeGreaterThan(10);
    }
  });
  it('quem passou de uma bandeirinha e depois sai da pista volta para ela, não para a largada', () => {
    const R = newRace(TRACKS[3], racers(1));
    const c = R.caps[0];
    const cp1 = R.checkpoints[0];
    // coloca a tampinha logo depois da 1ª bandeirinha, parada, e encerra a jogada
    const p = pointAt(R.T, cp1.s + 1.5);
    Object.assign(c, { x: p.x, y: p.y, s: cp1.s + 1.5, progress: cp1.s + 1.5 });
    flick(R, 0, 0.0001);
    settle(R);
    expect(c.cpN).toBe(1);
    expect(R.events.some((e) => e.e === 'checkpoint')).toBe(true);
    // agora anda mais um pouco e sai da pista pela lateral
    const q = pointAt(R.T, cp1.s + 6);
    Object.assign(c, { x: q.x, y: q.y, s: cp1.s + 6, progress: cp1.s + 6 });
    flick(R, q.a + Math.PI / 2, 1);
    settle(R);
    expect(R.events.some((e) => e.e === 'out')).toBe(true);
    expect(Math.hypot(c.x - cp1.x, c.y - cp1.y)).toBeLessThan(2.3);
    expect(c.progress).toBeCloseTo(cp1.s, 0);
  });
  it('duas tampinhas voltando para a mesma bandeirinha não ficam uma em cima da outra', () => {
    const R = newRace(TRACKS[0], racers(2));
    const [a, b] = R.caps;
    flick(R, R.T.startDir + Math.PI / 2, 1); // a 1ª bate na 2ª e as duas podem sair
    settle(R);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(CAP.r * 2 - 0.01);
  });
  it('batida: a tampinha parada é empurrada e quem bateu perde velocidade', () => {
    const def = { ...TRACKS[0], width: 400, patches: [], stones: [] };
    const R = newRace(def, racers(2));
    const [a, b] = R.caps;
    Object.assign(a, { x: 0, y: 0, progress: 10 }); Object.assign(b, { x: 3, y: 0, progress: 13 });
    flick(R, 0, 0.5);
    settle(R);
    expect(b.x).toBeGreaterThan(4);
    expect(a.x).toBeLessThan(b.x);
    expect(R.events.some((e) => e.e === 'hit')).toBe(true);
  });
  it('pedrinha faz quicar', () => {
    const def = { ...TRACKS[1], width: 400, patches: [] };
    const R = newRace(def, racers(1));
    const s = def.stones[0];
    Object.assign(R.caps[0], { x: s.x - 4, y: s.y });
    flick(R, 0, 0.6);
    settle(R);
    expect(R.events.some((e) => e.e === 'stone')).toBe(true);
    expect(R.caps[0].x).toBeLessThan(s.x);
  });
  it('na lama a tampinha atola rápido', () => {
    const T = buildTrack(TRACKS[2]);
    const p = TRACKS[2].patches[0];
    expect(surfaceAt(T, p.x, p.y).friction).toBe(SURFACES.lama.friction);
  });
  it('nunca atravessa a lateral em alta velocidade sem ser pega (sem atalho)', () => {
    for (const def of TRACKS) {
      const R0 = newRace(def, racers(1));
      for (let k = 0; k < 24; k++) {
        const r = simulate(R0, (k / 24) * Math.PI * 2, 1, k);
        if (!r.out) expect(r.gain).toBeLessThan(25);
      }
    }
  });
});

describe('barra de força (acertar no verde)', () => {
  it('3 toques: começa, escolhe a força, para a agulha', () => {
    const m = newMeter();
    tapMeter(m);
    for (let i = 0; i < 70; i++) updateMeter(m, 1 / 60);
    tapMeter(m);
    expect(m.power).toBeGreaterThan(0.4);
    expect(m.phase).toBe('accuracy');
    while (m.needle > 0.01) updateMeter(m, 1 / 240);
    expect(tapMeter(m)).toBe(true);
    expect(m.hit).toBe('perfeito');
    expect(m.dev).toBe(0);
  });
  it('fora do verde sai torto, para o lado certo; esquecer de tocar sai bem torto', () => {
    const m = newMeter();
    tapMeter(m); updateMeter(m, 0.5); tapMeter(m);
    m.needle = 0.3; tapMeter(m);
    expect(m.dev).toBeGreaterThan(0.3);
    const n = newMeter();
    tapMeter(n); updateMeter(n, 0.5); tapMeter(n);
    for (let i = 0; i < 600 && n.phase !== 'done'; i++) updateMeter(n, 1 / 60);
    expect(n.phase).toBe('done');
    expect(n.dev).toBeLessThan(-0.3);
  });
  it('força alta deixa a agulha mais rápida', () => {
    const speed = (p) => { const m = newMeter(); m.phase = 'accuracy'; m.power = p; m.needle = p; updateMeter(m, 0.1); return p - m.needle; };
    expect(speed(0.95)).toBeGreaterThan(speed(0.3));
  });
  it('dá tempo de acertar o verde: a agulha passa pelo verde em pelo menos 0,2 s (força média)', () => {
    const m = newMeter(); m.phase = 'accuracy'; m.power = 0.6; m.needle = METER.green;
    let t = 0;
    while (m.needle > -METER.green && m.phase === 'accuracy') { updateMeter(m, 1 / 240); t += 1 / 240; }
    expect(t).toBeGreaterThan(0.2);
    // e a barra de força leva uns 2 segundos para subir de 0 a 100%
    expect(METER.period).toBeGreaterThanOrEqual(2);
  });
  it('modo fácil tem o verde maior', () => {
    expect(newMeter(true).green).toBeGreaterThan(newMeter().green);
    expect(METER.green).toBeGreaterThan(0);
  });
});

describe('computador', () => {
  for (const def of TRACKS) {
    it(`${def.name}: o computador difícil termina a corrida em poucas jogadas`, () => {
      const R = newRace(def, [{ name: 'cpu', color: '#000', emblem: '⭐', cpu: 3 }]);
      const r = rng(5);
      let outs = 0;
      for (let shot = 0; shot < 60 && R.phase !== 'end'; shot++) {
        const s = cpuShot(R, LEVELS[2], r);
        flick(R, s.angle, s.power, s.dev);
        settle(R);
        if (R.events.some((e) => e.e === 'back')) outs++;
        R.events.length = 0;
      }
      expect(R.phase).toBe('end');
      expect(R.caps[0].progress).toBeGreaterThanOrEqual(goal(R));
      expect(R.caps[0].shots).toBeLessThan(30);
      expect(outs).toBeLessThan(R.caps[0].shots / 2);
    }, 60000);
  }
  it('vários jogadores revezam a vez e o primeiro a completar a volta vence', () => {
    const R = newRace(TRACKS[3], racers(3));
    const r = rng(9);
    const order = [];
    for (let k = 0; k < 200 && R.phase !== 'end'; k++) {
      order.push(R.turn);
      const s = cpuShot(R, LEVELS[1], r);
      flick(R, s.angle, s.power, s.dev);
      settle(R);
    }
    expect(order.slice(0, 6)).toEqual([0, 1, 2, 0, 1, 2]);
    expect(R.phase).toBe('end');
    expect(R.caps[R.winner].progress).toBeGreaterThanOrEqual(goal(R));
  }, 60000);
});

describe('chegada: a corrida continua até as pessoas chegarem', () => {
  it('o computador que chega primeiro não encerra; a pessoa ainda joga e fica com a sua colocação', () => {
    const R = newRace(TRACKS[3], [{ name: 'eu', color: '#f00', emblem: '⭐' }, { name: 'cpu', color: '#000', emblem: '🤖', cpu: 3 }]);
    R.until = 'humans';
    // o computador está quase chegando; a pessoa, longe
    const g = goal(R);
    R.caps[1].progress = g - 0.01;
    R.caps[0].progress = 10;
    // vez da pessoa (fraquinho), depois o computador cruza
    flick(R, R.caps[0].s, 0.05);
    settle(R);
    flick(R, 0, 0.05);
    R.caps[1].progress = g + 0.5; // cruzou
    settle(R);
    expect(R.caps[1].done).toBe(true);
    expect(R.phase).toBe('aim');
    expect(R.turn).toBe(0); // a pessoa continua jogando
    expect(R.order).toEqual([1]);
    // a pessoa chega: agora acaba, em 2º
    R.caps[0].progress = g + 0.1;
    flick(R, 0, 0.05);
    settle(R);
    expect(R.phase).toBe('end');
    expect(R.order).toEqual([1, 0]);
    expect(standings(R).map((o) => o.i)).toEqual([1, 0]);
  });
  it('depois, o computador que falta é simulado até chegar', async () => {
    const { finishRest } = await import('../src/race.js');
    const R = newRace(TRACKS[0], [{ name: 'eu', color: '#f00', emblem: '⭐' }, { name: 'cpu', color: '#000', emblem: '🤖', cpu: 3 }, { name: 'cpu2', color: '#00f', emblem: '🚀', cpu: 3 }]);
    R.until = 'humans';
    R.caps[0].done = true; R.order = [0]; R.winner = 0; R.phase = 'end';
    const r = rng(3);
    finishRest(R, (Q) => cpuShot(Q, LEVELS[2], r, true));
    expect(R.caps.every((c) => c.done)).toBe(true);
    expect(R.order.length).toBe(3);
    expect(R.order[0]).toBe(0);
  }, 60000);
});

describe('efeito (curva) pela posição no verde', () => {
  it('lado esquerdo do verde dá curva para a esquerda, direito para a direita, meio reto', () => {
    const at = (needle) => { const m = newMeter(); m.phase = 'accuracy'; m.power = 0.5; m.needle = needle; tapMeter(m); return m; };
    expect(at(0).curl).toBe(0);
    expect(at(0).hit).toBe('perfeito');
    expect(at(-METER.green * 0.95).curl).toBeLessThan(-0.8);
    expect(at(-METER.green * 0.95).hit).toBe('curva-esq');
    expect(at(METER.green * 0.95).curl).toBeGreaterThan(0.8);
    expect(at(METER.green * 0.95).dev).toBe(0);
    expect(at(METER.green * 2).curl).toBe(0); // fora do verde: torto, sem efeito
  });
  it('a tampinha faz uma curva suave para o lado do efeito', () => {
    const lateral = (curl) => {
      const def = /** @type {any} */ ({ ...TRACKS[0], width: 400, patches: [], stones: [] });
      const R = newRace(def, racers(1));
      const c = R.caps[0];
      const x0 = c.x, y0 = c.y;
      flick(R, 0, 0.7, 0, curl); // para a direita da tela (eixo x)
      settle(R);
      return { side: c.y - y0, fwd: c.x - x0 };
    };
    const straight = lateral(0), left = lateral(-1), right = lateral(1);
    expect(Math.abs(straight.side)).toBeLessThan(0.05);
    expect(left.side).toBeLessThan(-1); // y para cima = esquerda de quem vai para a direita
    expect(right.side).toBeGreaterThan(1);
    expect(left.fwd).toBeGreaterThan(straight.fwd * 0.8);
  });
});

describe('largada', () => {
  it('6 tampinhas largam sem se encostar, em todas as pistas', () => {
    for (const def of TRACKS) {
      const R = newRace(def, racers(6));
      for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
        const a = R.caps[i], b = R.caps[j];
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1.2);
      }
    }
  });
  it('na área da largada a tampinha passa pela outra sem bater', () => {
    const R = newRace({ ...TRACKS[0], patches: [], stones: [] }, racers(2));
    flick(R, R.caps[0].from ? Math.atan2(R.caps[1].y - R.caps[0].y, R.caps[1].x - R.caps[0].x) : 0, 0.4);
    settle(R);
    expect(R.events.some((e) => e.e === 'hit')).toBe(false);
  });
});
