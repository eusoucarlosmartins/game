import { describe, it, expect } from 'vitest';
import { newMatch, step, FIELD, RULES, POWER_COOLDOWN } from '../src/sim.js';
import { aiInput, LEVELS } from '../src/ai.js';

const idle = { x: 0, y: 0 };
/** @param {any} m @param {number} s @param {(m: any) => [any, any]} [inp] */
function run(m, s, inp = () => [idle, idle]) {
  for (let t = 0; t < s; t += 1 / 60) step(m, inp(m), 1 / 60);
}
const mk = () => newMatch({ creature: 'faisca', name: 'Pai' }, { creature: 'gotinha', name: 'Filho' });

describe('partida', () => {
  it('começa com saída de bola e depois libera o jogo', () => {
    const m = mk();
    expect(m.phase).toBe('kickoff');
    run(m, RULES.kickoffDelay + 0.1);
    expect(m.phase).toBe('play');
  });

  it('o jogador vira para onde o joystick aponta e corre', () => {
    const m = mk();
    run(m, 2);
    const p = m.players[0];
    const y0 = p.y;
    run(m, 1, () => [{ x: 0, y: 1 }, idle]); // para baixo
    expect(p.y).toBeGreaterThan(y0 + 5);
    expect(Math.sin(p.a)).toBeGreaterThan(0.9);
  });

  it('chutar a bola para dentro do gol da direita marca para o lado 0', () => {
    const m = mk();
    run(m, 2);
    const p = m.players[0];
    Object.assign(p, { x: 80, y: 30, a: 0 });
    Object.assign(m.ball, { x: 84, y: 30, vx: 0, vy: 0 });
    step(m, [{ x: 0, y: 0, kick: true }, idle], 1 / 60);
    run(m, 1);
    expect(m.score[0]).toBe(1);
    expect(m.phase).not.toBe('play');
  });

  it('chute só sai se a bola estiver perto', () => {
    const m = mk();
    run(m, 2);
    const p = m.players[0];
    Object.assign(p, { x: 40, y: 30, a: 0 });
    Object.assign(m.ball, { x: 60, y: 30, vx: 0, vy: 0 });
    m.owner = -1;
    step(m, [{ x: 0, y: 0, kick: true }, idle], 1 / 60);
    expect(Math.abs(m.ball.vx)).toBeLessThan(1);
  });
  it('poderes: arrancada, bolha, chute de fogo e cipó', () => {
    const m = newMatch({ creature: 'faisca', name: 'A' }, { creature: 'gotinha', name: 'B' });
    run(m, 2);
    m.players[0].power = POWER_COOLDOWN;
    step(m, [{ x: 1, y: 0, power: true }, idle], 1 / 60);
    expect(m.players[0].dash).toBeGreaterThan(0);
    m.players[1].power = POWER_COOLDOWN;
    step(m, [idle, { x: 0, y: 0, power: true }], 1 / 60);
    expect(m.players[0].slow).toBeGreaterThan(0);

    const f = newMatch({ creature: 'brasinha', name: 'A' }, { creature: 'brotinho', name: 'B' });
    run(f, 2);
    const a = f.players[0];
    a.power = POWER_COOLDOWN;
    step(f, [{ x: 0, y: 0, power: true }, idle], 1 / 60);
    Object.assign(a, { x: 40, y: 30, a: 0 });
    Object.assign(f.ball, { x: 44, y: 30, vx: 0, vy: 0 });
    step(f, [{ x: 0, y: 0, kick: true }, idle], 1 / 60);
    expect(f.ball.vx).toBeGreaterThan(60); // chute de fogo
    const b = f.players[1];
    Object.assign(f.ball, { x: 50, y: 30, vx: 0, vy: 0 });
    Object.assign(b, { x: 70, y: 30 });
    b.power = POWER_COOLDOWN;
    step(f, [idle, { x: 0, y: 0, power: true }], 1 / 60);
    expect(f.ball.vx).toBeGreaterThan(20); // o cipó puxa para a direita
  });

  it('5 gols encerram a partida', () => {
    const m = mk();
    m.phase = 'play';
    m.score[1] = 4;
    Object.assign(m.ball, { x: -3, y: 30, vx: -10, vy: 0 });
    step(m, [idle, idle], 1 / 60);
    expect(m.score[1]).toBe(5);
    run(m, RULES.goalPause + 0.1);
    expect(m.phase).toBe('end');
    expect(m.winner).toBe(1);
  });

  it('tempo esgotado: quem estiver na frente vence; empate vira gol de ouro', () => {
    const m = mk();
    m.phase = 'play';
    m.clock = 0.01;
    m.score = [2, 1];
    step(m, [idle, idle], 1 / 60);
    expect(m.phase).toBe('end');
    expect(m.winner).toBe(0);
    const g = mk();
    g.phase = 'play';
    g.clock = 0.01;
    step(g, [idle, idle], 1 / 60);
    expect(g.phase).toBe('play');
    expect(g.golden).toBe(true);
    Object.assign(g.ball, { x: FIELD.w + 3, y: 30, vx: 10, vy: 0 });
    step(g, [idle, idle], 1 / 60);
    run(g, RULES.goalPause + 0.1);
    expect(g.winner).toBe(0);
  });
});

describe('computador', () => {
  it('o robô difícil faz gols num adversário parado (3 sorteios)', () => {
    let goals = 0;
    for (const start of [7, 77, 777]) {
      let seed = start;
      const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const m = mk();
      run(m, 90, (mm) => [aiInput(mm, 0, LEVELS[2], r), idle]);
      goals += m.score[0];
      expect(m.score[1]).toBe(0);
    }
    expect(goals).toBeGreaterThanOrEqual(5);
  });

  it('difícil ganha do fácil na maioria das partidas (trocando de lado)', () => {
    let wins = 0;
    for (let g = 0; g < 10; g++) {
      let seed = 1000 + g * 7919;
      const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const hard = g % 2; // o difícil joga em cada lado metade das vezes
      const m = mk();
      run(m, RULES.matchTime + 20, (mm) => [aiInput(mm, 0, LEVELS[hard === 0 ? 2 : 0], r), aiInput(mm, 1, LEVELS[hard === 1 ? 2 : 0], r)]);
      if (m.score[hard] > m.score[1 - hard]) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(7);
  });
});

describe('mira assistida', () => {
  it('chute torto perto do gol é puxado para dentro; chute certo não muda', async () => {
    const { kickAim } = await import('../src/sim.js');
    const p = /** @type {any} */ ({ side: 0, a: 0 });
    expect(kickAim(p, { x: 88, y: 30 })).toBe(0); // já vai entrar
    p.a = -0.5; // passaria por cima da trave
    const a = kickAim(p, { x: 85, y: 30 });
    expect(a).toBeGreaterThan(-0.5);
    p.a = Math.PI; // de costas: nada
    expect(kickAim(p, { x: 85, y: 30 })).toBe(Math.PI);
    p.a = -0.5; // longe: nada
    expect(kickAim(p, { x: 30, y: 30 })).toBe(-0.5);
  });
});

describe('domínio de bola', () => {
  /** Partida já rolando, lado 0 com a bola. */
  function owned() {
    const m = mk();
    run(m, 2);
    const p = m.players[0];
    Object.assign(p, { x: 40, y: 30, a: 0, vx: 0, vy: 0 });
    Object.assign(m.players[1], { x: 90, y: 10 });
    Object.assign(m.ball, { x: 43, y: 30, vx: 0, vy: 0 });
    step(m, [idle, idle], 1 / 60);
    return m;
  }

  it('encostar na bola solta deixa ela colada no pé', () => {
    const m = owned();
    expect(m.owner).toBe(0);
    run(m, 1, () => [{ x: 1, y: 0 }, idle]);
    const p = m.players[0];
    expect(Math.hypot(m.ball.x - p.x, m.ball.y - p.y)).toBeCloseTo(4.2, 1);
    expect(m.ball.x).toBeGreaterThan(p.x);
  });

  it('dá para girar 180° e 360° com a bola sem perder', () => {
    const m = owned();
    const p = m.players[0];
    run(m, 0.4, () => [{ x: -1, y: 0 }, idle]); // meia-volta
    expect(m.owner).toBe(0);
    expect(m.ball.x).toBeLessThan(p.x); // a bola veio junto para o outro lado
    // 360°: joystick dá uma volta inteira em 0,8 s
    let t = 0;
    run(m, 0.8, () => { t += 1 / 60; const a = Math.PI + (t / 0.8) * Math.PI * 2; return [{ x: Math.cos(a), y: Math.sin(a) }, idle]; });
    expect(m.owner).toBe(0);
    expect(Math.hypot(m.ball.x - p.x, m.ball.y - p.y)).toBeCloseTo(4.2, 1);
  });

  it('o chute sai para onde o joystick aponta', () => {
    const m = owned();
    step(m, [{ x: 0, y: -1, kick: true }, idle], 1 / 60); // virado para a direita, chuta para cima
    expect(m.owner).toBe(-1);
    expect(m.ball.vy).toBeLessThan(-40);
    expect(Math.abs(m.ball.vx)).toBeLessThan(5);
    // sem joystick: chuta para onde está virado
    const n = owned();
    step(n, [{ x: 0, y: 0, kick: true }, idle], 1 / 60);
    expect(n.ball.vx).toBeGreaterThan(40);
  });

  it('quem chuta não domina a própria bola de volta na hora', () => {
    const m = owned();
    step(m, [{ x: 1, y: 0, kick: true }, idle], 1 / 60);
    run(m, 0.1, () => [{ x: 1, y: 0 }, idle]);
    expect(m.owner).toBe(-1);
  });

  it('o rival chegando pela frente rouba a bola', () => {
    const m = owned();
    run(m, 0.6); // passa a proteção de quem acabou de dominar
    const b = m.ball;
    Object.assign(m.players[1], { x: b.x + 3, y: b.y, vx: 0, vy: 0 });
    step(m, [idle, idle], 1 / 60);
    expect(m.owner).toBe(1);
  });

  it('a bolha da Gotinha faz o rival soltar a bola', () => {
    const m = newMatch({ creature: 'faisca', name: 'A' }, { creature: 'gotinha', name: 'B' });
    run(m, 2);
    Object.assign(m.players[0], { x: 40, y: 30, a: 0 });
    Object.assign(m.ball, { x: 43, y: 30, vx: 0, vy: 0 });
    step(m, [idle, idle], 1 / 60);
    expect(m.owner).toBe(0);
    m.players[1].power = POWER_COOLDOWN;
    step(m, [idle, { x: 0, y: 0, power: true }], 1 / 60);
    expect(m.owner).toBe(-1);
    expect(m.players[0].slow).toBeGreaterThan(0);
  });

  it('entrar no gol com a bola no pé vale gol', () => {
    const m = owned();
    Object.assign(m.players[0], { x: 92, y: 30, a: 0 });
    run(m, 1.5, () => [{ x: 1, y: 0 }, idle]);
    expect(m.score[0]).toBe(1);
  });

  it('bola de fogo não dá para dominar', () => {
    const m = mk();
    run(m, 2);
    Object.assign(m.players[1], { x: 60, y: 30 });
    Object.assign(m.ball, { x: 50, y: 30, vx: 70, vy: 0, fire: 1 });
    run(m, 0.3);
    expect(m.owner).toBe(-1);
  });
});
