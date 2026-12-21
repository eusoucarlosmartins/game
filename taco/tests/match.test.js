import { describe, it, expect } from 'vitest';
import { newMatch, throwBall, swing, cross, step, quality, crossTime, rng, predict } from '../src/match.js';
import { cpuThrow, cpuSwingTime, cpuShouldCross, LEVELS } from '../src/cpu.js';
import { VENUES, GROUNDS } from '../src/venues.js';

const team = (cpu, name = 'T') => ({ name, color: '#f00', players: /** @type {[string, string]} */ (['a', 'b']), cpu });

/** Partida inteira do computador contra o computador. */
export function autoplay(venue, l0 = 1, l1 = 1, seed = 1, gear = [{}, {}]) {
  const m = newMatch(venue, [{ ...team(l0 + 1, 'A'), gear: gear[0] }, { ...team(l1 + 1, 'B'), gear: gear[1] }], {}, seed);
  const r = rng(seed * 31 + 7);
  let swingAt = null;
  const tally = {};
  for (let k = 0; k < 60 * 60 * 20 && m.phase !== 'over'; k++) {
    const bat = LEVELS[m.bat ? l1 : l0], bowl = LEVELS[m.bat ? l0 : l1];
    if (m.phase === 'aim') { throwBall(m, cpuThrow(m, bowl, r)); swingAt = cpuSwingTime(m, bat, r); }
    if (m.phase === 'pitch' && swingAt !== null && m.pitch.t >= swingAt) swing(m);
    if (m.phase === 'play' && cpuShouldCross(m, bat)) cross(m);
    step(m, 1 / 60);
    for (const e of m.events) tally[e.e] = (tally[e.e] || 0) + 1;
    m.events.length = 0;
  }
  return { m, tally, minutes: m.t / 60 };
}

describe('rebatida no tempo certo', () => {
  it('janelas (metros entre a bola e o ponto ideal): perfeita, boa, fraca, para trás e errou', () => {
    expect(quality(0)).toBe('perfeita');
    expect(quality(0.9)).toBe('boa');
    expect(quality(1.3)).toBe('fraca');
    expect(quality(1.6)).toBe('errou'); // cedo demais
    expect(quality(-0.7)).toBe('boa');
    expect(quality(-1.2)).toBe('para-tras'); // tarde: raspa e vai para trás
    expect(quality(-1.5)).toBe('errou'); // a bola já passou da casinha
    expect(quality(0.6, 1.3)).toBe('perfeita'); // pegada melhorada aumenta a janela
  });
  it('bater no instante ideal rebate forte; não bater deixa a bola na casinha', () => {
    const m = newMatch('quintal', [team(0), team(1)]);
    throwBall(m, { aimX: 0, power: 0.7 });
    while (m.phase === 'pitch' && m.pitch.t < m.pitch.tIdeal) step(m, 1 / 120);
    swing(m);
    for (let k = 0; k < 10 && m.phase === 'pitch'; k++) step(m, 1 / 120);
    expect(m.phase).toBe('play');
    expect(m.pitch.quality).toBe('perfeita');
    expect(Math.hypot(m.ball.vx, m.ball.vy, m.ball.vz)).toBeGreaterThan(11);

    const n = newMatch('quintal', [team(0), team(1)]);
    throwBall(n, { aimX: 0, power: 0.7 });
    let bowled = false;
    for (let k = 0; k < 600 && n.phase === 'pitch'; k++) { step(n, 1 / 120); if (n.events.some((e) => e.e === 'bowled')) bowled = true; }
    expect(bowled).toBe(true);
    expect(n.swapNext).toBe(true);
  });
  it('bola aberta passa longe da casinha: sem rebater, não derruba', () => {
    const m = newMatch('quintal', [team(0), team(1)]);
    throwBall(m, { aimX: 1.2, power: 0.6 });
    for (let k = 0; k < 600 && m.phase === 'pitch'; k++) step(m, 1 / 120);
    expect(m.events.some((e) => e.e === 'bowled')).toBe(false);
    expect(m.swapNext).toBe(false);
  });
  it('cedo puxa para um lado, tarde para o outro', () => {
    const side = (d) => {
      const m = newMatch('praca', [team(0), team(1)], {}, 3);
      throwBall(m, { aimX: 0, power: 0.6 });
      while (m.phase === 'pitch' && m.pitch.t < m.pitch.tIdeal + d) step(m, 1 / 240);
      swing(m);
      for (let k = 0; k < 120 && m.phase === 'pitch'; k++) step(m, 1 / 240);
      return m.ball.vx;
    };
    expect(Math.sign(side(-0.08))).not.toBe(Math.sign(side(0.08)));
  });
  it('curva: a bola sai torta e volta para a mira', () => {
    const m = newMatch('quintal', [team(0), team(1)]);
    throwBall(m, { aimX: 0, power: 0.6, effect: 'curva-dir' });
    const vx0 = m.ball.vx;
    expect(vx0).toBeLessThan(0);
    expect(Math.abs(m.pitch.contact.x)).toBeLessThan(0.25);
  });
});

describe('chão e obstáculos', () => {
  it('a mesma bola rola longe no asfalto e para logo na areia', () => {
    const roll = (venue) => {
      const m = newMatch(venue, [team(0), team(1)]);
      Object.assign(m.ball, { x: 0, y: 3, z: 0, vx: 0, vy: 8, vz: 0, hit: true });
      const p = predict(m, 10);
      return p[p.length - 1].y - 3;
    };
    expect(roll('rua')).toBeGreaterThan(roll('quintal'));
    expect(roll('quintal')).toBeGreaterThan(roll('praia'));
    expect(GROUNDS.areia.roll).toBeGreaterThan(GROUNDS.asfalto.roll);
  });
  it('quebrar a janela tira pontos de quem rebateu e encerra a jogada', () => {
    const m = newMatch('rua', [team(0), team(1)]);
    m.score[0] = 6;
    m.phase = 'play';
    const w = m.V.obstacles.find((o) => o.id === 'janela1');
    Object.assign(m.ball, { x: w.x + 2, y: w.y, z: 1.5, vx: -12, vy: 0, vz: 1, hit: true });
    for (let k = 0; k < 60 && m.phase === 'play'; k++) step(m, 1 / 60);
    expect(m.score[0]).toBe(2);
    expect(m.phase).toBe('dead');
  });
  it('perca: bola no mar é ponto para quem rebateu (+4), ou vitória se combinado', () => {
    const m = newMatch('praia', [team(0), team(1)]);
    m.phase = 'play';
    Object.assign(m.ball, { x: 14, y: 5, z: 0.5, vx: 15, vy: 0, vz: 0, hit: true });
    for (let k = 0; k < 120 && m.phase === 'play'; k++) step(m, 1 / 60);
    expect(m.score[0]).toBe(4);
    expect(m.phase).toBe('dead');
    const n = newMatch('quintal', [team(0), team(1)], { perca: 0 });
    n.phase = 'play';
    Object.assign(n.ball, { x: 0, y: n.V.L + n.V.D - 0.5, z: 4, vx: 0, vy: 10, vz: 2, hit: true });
    for (let k = 0; k < 60 && n.phase === 'play'; k++) step(n, 1 / 60);
    expect(n.phase).toBe('over');
    expect(n.winner).toBe(0);
  });
  it('arremesso forte e no verde é mais difícil de rebater', () => {
    const win = (power, perfect) => { const m = newMatch('quintal', [team(0), team(1)]); throwBall(m, { aimX: 0, power, perfect }); return m.pitch.hard; };
    expect(win(1, true)).toBeLessThan(win(1, false));
    expect(win(1, false)).toBeLessThan(win(0.3, false));
    // a mesma batida meio torta vira "fraca" em vez de "boa" contra a bola difícil
    expect(quality(0.9, 1)).toBe('boa');
    expect(quality(0.9, win(1, true))).not.toBe('boa');
  });
  it('balde é só obstáculo: a bola bate e não dá ponto (como na rua)', () => {
    const m = newMatch('quintal', [team(0), team(1)]);
    m.phase = 'play';
    const o = m.V.obstacles.find((q) => q.id === 'balde');
    Object.assign(m.ball, { x: o.x, y: o.y - 1, z: 0.2, vx: 0, vy: 4, vz: 0, hit: true });
    for (let k = 0; k < 60 && m.phase === 'play'; k++) step(m, 1 / 60);
    expect(m.score[0]).toBe(0);
  });
  it('longe demais pelo alto é perca (+4); rasteira para na beirada e não vale', () => {
    const m = newMatch('rua', [team(0), team(1)]);
    m.phase = 'play';
    m.fielders.forEach((f) => { f.x = 6; f.y = -20; });
    Object.assign(m.ball, { x: 0, y: m.V.L + m.V.D - 1, z: 2, vx: 0, vy: 10, vz: 2, hit: true });
    for (let k = 0; k < 60 && m.phase === 'play'; k++) step(m, 1 / 60);
    expect(m.score[0]).toBe(4);
    const n = newMatch('rua', [team(0), team(1)]);
    n.phase = 'play';
    n.fielders.forEach((f) => { f.x = 6; f.y = -20; });
    Object.assign(n.ball, { x: 0, y: n.V.L + n.V.D - 1, z: 0, vx: 0, vy: 10, vz: 0, hit: true });
    for (let k = 0; k < 30 && n.phase === 'play'; k++) step(n, 1 / 60);
    expect(n.score[0]).toBe(0);
  });
});

describe('corrida e pegada', () => {
  it('cruzar completa vale 2; derrubada no meio da cruzada troca', () => {
    const m = newMatch('praca', [team(0), team(1)]);
    m.phase = 'play';
    Object.assign(m.ball, { x: 0, y: 30, z: 0, vx: 0, vy: 0, vz: 0, hit: true, still: true });
    m.fielders.forEach((f) => { f.x = 11; f.y = 30; });
    cross(m);
    for (let t = 0; t < crossTime(m) + 0.05; t += 1 / 60) step(m, 1 / 60);
    expect(m.score[0]).toBe(2);
    // agora o arremesso volta rápido enquanto cruzam de novo: derrubou
    const n = newMatch('praca', [team(0), team(1)]);
    n.phase = 'play';
    Object.assign(n.ball, { x: 0.5, y: 1.5, z: 0, vx: 0, vy: 0, vz: 0, hit: true, still: true });
    n.fielders[0].x = 0.5; n.fielders[0].y = 1.6;
    cross(n);
    for (let k = 0; k < 120 && n.phase === 'play'; k++) step(n, 1 / 60);
    expect(n.swapNext).toBe(true);
    expect(n.score[0]).toBe(0);
  });
  it('quem pega no ar troca quem rebate (quase sempre)', () => {
    let caught = 0;
    for (let s = 1; s <= 10; s++) {
      const m = newMatch('quintal', [team(0), team(2)], {}, s);
      m.phase = 'play';
      const f = m.fielders[0];
      Object.assign(m.ball, { x: f.x, y: f.y - 3, z: 2, vx: 0, vy: 4, vz: 0, hit: true });
      for (let k = 0; k < 120 && m.phase === 'play'; k++) step(m, 1 / 60);
      if (m.swapNext) caught++;
    }
    expect(caught).toBeGreaterThanOrEqual(6);
  });
});

describe('partidas inteiras (computador x computador)', () => {
  for (const V of VENUES) {
    it(`${V.name}: termina, com rebatidas, cruzadas e trocas, em poucos minutos`, () => {
      const { m, tally, minutes } = autoplay(V.id, 1, 1, 4);
      expect(m.phase).toBe('over');
      expect(Math.max(...m.score)).toBeGreaterThanOrEqual(m.rules.target);
      expect(tally.hit || 0).toBeGreaterThan(3);
      expect(tally.cross || 0).toBeGreaterThan(2);
      expect(tally.swap || 0).toBeGreaterThan(0);
      expect(minutes).toBeLessThan(15);
    }, 60000);
  }
  it('difícil ganha do fácil na maioria', () => {
    let wins = 0;
    for (let s = 1; s <= 8; s++) {
      const hardFirst = s % 2;
      const { m } = autoplay(VENUES[s % 4].id, hardFirst ? 2 : 0, hardFirst ? 0 : 2, s);
      if (m.winner === (hardFirst ? 0 : 1)) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(6);
  }, 120000);
});
