// Testes críticos de física: invariantes que nunca podem quebrar,
// independente de input maluco, taxa de quadros ou criatura escolhida.
import { describe, it, expect } from 'vitest';
import { newMatch, step, FIELD, CORNER } from '../src/sim.js';
import { aiInput, LEVELS } from '../src/ai.js';
import { CREATURES } from '../src/creatures.js';
import { snapshot, smooth } from '../src/sync.js';

/** Gerador determinístico. @param {number} seed */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** @param {() => number} r */
const chaos = (r) => () => ({ x: r() * 2 - 1, y: r() * 2 - 1, kick: r() < 0.08, power: r() < 0.01 });
const finite = (/** @type {number[]} */ ...v) => v.every(Number.isFinite);

/** Dentro do campo (com tolerância), considerando cantos arredondados e a boca do gol. */
function inside(o, r, tol = 0.6) {
  const inMouth = o.y > FIELD.goalTop - tol && o.y < FIELD.goalBottom + tol;
  if (o.y < r - tol || o.y > FIELD.h - r + tol) return false;
  if (!inMouth && (o.x < r - tol || o.x > FIELD.w - r + tol)) return false;
  // cantos
  for (const [cx, cy] of [[CORNER, CORNER], [FIELD.w - CORNER, CORNER], [CORNER, FIELD.h - CORNER], [FIELD.w - CORNER, FIELD.h - CORNER]]) {
    const inCornerBox = (o.x < CORNER ? cx === CORNER : o.x > FIELD.w - CORNER ? cx !== CORNER : false)
      && (o.y < CORNER ? cy === CORNER : o.y > FIELD.h - CORNER ? cy !== CORNER : false);
    if (inCornerBox && Math.hypot(o.x - cx, o.y - cy) > CORNER - r + tol) return false;
  }
  return true;
}

describe('física — invariantes sob caos', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    it(`semente ${seed}: 3 min de input aleatório sem NaN, sem sair do campo`, () => {
      const r = rng(seed);
      const c0 = CREATURES[seed % 4].id, c1 = CREATURES[(seed + 1) % 4].id;
      const m = newMatch({ creature: c0, name: 'A' }, { creature: c1, name: 'B' });
      const i0 = chaos(r), i1 = chaos(r);
      let maxBall = 0;
      for (let f = 0; f < 60 * 180 && m.phase !== 'end'; f++) {
        step(m, [i0(), i1()], 1 / 60);
        const b = m.ball;
        expect(finite(b.x, b.y, b.vx, b.vy)).toBe(true);
        maxBall = Math.max(maxBall, Math.hypot(b.vx, b.vy));
        if (m.phase === 'play') {
          // a bola só sai pela boca do gol
          if (b.x < 0 || b.x > FIELD.w) expect(b.y > FIELD.goalTop - 2 && b.y < FIELD.goalBottom + 2).toBe(true);
          else expect(inside(b, 1.5, 1)).toBe(true);
        }
        for (const p of m.players) {
          expect(finite(p.x, p.y, p.a, p.v)).toBe(true);
          expect(p.x >= 0 && p.x <= FIELD.w && p.y >= 0 && p.y <= FIELD.h).toBe(true);
          expect(p.power).toBeGreaterThanOrEqual(0);
        }
        // placar nunca regride e nunca passa do limite
        expect(m.score[0] + m.score[1]).toBeLessThanOrEqual(9);
      }
      // velocidade da bola limitada (chute de fogo + embalo da corrida)
      expect(maxBall).toBeLessThan(110);
    });
  }

  it('jogadores nunca se atravessam (separação após colisão)', () => {
    const m = newMatch({ creature: 'faisca', name: 'A' }, { creature: 'faisca', name: 'B' });
    for (let f = 0; f < 60 * 20; f++) {
      // um vai direto contra o outro
      const [a, b] = m.players;
      const t0 = { x: b.x - a.x, y: b.y - a.y }, t1 = { x: a.x - b.x, y: a.y - b.y };
      step(m, [t0, t1], 1 / 60);
      if (m.phase === 'play') expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2.4 * 2 * 0.8);
    }
  });

  it('bola rápida não atravessa a trave/linha de fundo fora do gol (tunneling)', () => {
    const m = newMatch({ creature: 'faisca', name: 'A' }, { creature: 'faisca', name: 'B' });
    m.phase = 'play';
    for (const y of [5, 12, 18, 42, 48, 55]) {
      m.ball.x = FIELD.w - 6; m.ball.y = y; m.ball.vx = 140; m.ball.vy = 0;
      const before = m.score[0];
      for (let f = 0; f < 30; f++) step(m, [{ x: 0, y: 0 }, { x: 0, y: 0 }], 1 / 30);
      expect(m.score[0]).toBe(before);
      expect(m.ball.x).toBeLessThanOrEqual(FIELD.w);
    }
  });

  it('a bola perde velocidade sozinha (atrito) e não ganha energia quicando', () => {
    const m = newMatch({ creature: 'faisca', name: 'A' }, { creature: 'faisca', name: 'B' });
    m.phase = 'play';
    m.players[0].x = -50; m.players[1].x = -50; // fora do caminho
    m.ball.x = 50; m.ball.y = 10; m.ball.vx = 0; m.ball.vy = -40;
    let prev = 40;
    for (let f = 0; f < 240; f++) {
      step(m, [{ x: 0, y: 0 }, { x: 0, y: 0 }], 1 / 60);
      const sp = Math.hypot(m.ball.vx, m.ball.vy);
      expect(sp).toBeLessThanOrEqual(prev + 1e-6);
      prev = sp;
    }
    expect(prev).toBeLessThan(15);
  });
});

describe('física — independência da taxa de quadros', () => {
  /** @param {number} dt */
  function ride(dt) {
    const m = newMatch({ creature: 'faisca', name: 'A' }, { creature: 'gotinha', name: 'B' });
    for (let t = 0; t < 4; t += dt) step(m, [{ x: 0, y: 1 }, { x: 0, y: 0 }], dt);
    return m.players[0];
  }
  it('30, 60 e 120 fps levam o jogador quase ao mesmo lugar', () => {
    const a = ride(1 / 30), b = ride(1 / 60), c = ride(1 / 120);
    expect(Math.abs(a.y - b.y)).toBeLessThan(1.5);
    expect(Math.abs(c.y - b.y)).toBeLessThan(1.5);
    expect(Math.abs(a.x - c.x)).toBeLessThan(1.5);
  });
  /** @param {number} dt */
  function roll(dt) {
    const m = newMatch({ creature: 'faisca', name: 'A' }, { creature: 'gotinha', name: 'B' });
    m.phase = 'play'; m.players[0].x = -50; m.players[1].x = -50;
    m.ball.x = 20; m.ball.y = 30; m.ball.vx = 30; m.ball.vy = 0;
    for (let t = 0; t < 1.5; t += dt) step(m, [{ x: 0, y: 0 }, { x: 0, y: 0 }], dt);
    return m.ball;
  }
  it('bola rolando para quase no mesmo ponto em 30 e 120 fps', () => {
    expect(Math.abs(roll(1 / 30).x - roll(1 / 120).x)).toBeLessThan(1.5);
  });
});

describe('equilíbrio das criaturas (CPU x CPU)', () => {
  it('nenhuma criatura vence mais de 70% nem menos de 30% (48 partidas)', () => {
    const lvl = LEVELS[2];
    /** @type {Record<string, {w:number, g:number}>} */
    const tally = {};
    for (const c of CREATURES) tally[c.id] = { w: 0, g: 0 };
    let seed = 10;
    for (let round = 0; round < 4; round++) for (const a of CREATURES) for (const b of CREATURES) {
      if (a.id === b.id) continue;
      const r = rng(seed++);
      const m = newMatch({ creature: a.id, name: 'A' }, { creature: b.id, name: 'B' });
      for (let f = 0; f < 60 * 150 && m.phase !== 'end'; f++) step(m, [aiInput(m, 0, lvl, r), aiInput(m, 1, lvl, r)], 1 / 60);
      tally[a.id].g++; tally[b.id].g++;
      if (m.winner === 0) tally[a.id].w++;
      else if (m.winner === 1) tally[b.id].w++;
    }
    for (const id in tally) {
      expect(tally[id].w / tally[id].g).toBeLessThanOrEqual(0.7);
      expect(tally[id].w / tally[id].g).toBeGreaterThanOrEqual(0.3);
    }
  }, 60000);
});

describe('rede — retrato e suavização', () => {
  it('o retrato é pequeno e o convidado converge para o estado do anfitrião', () => {
    const host = newMatch({ creature: 'faisca', name: 'Pai' }, { creature: 'brotinho', name: 'Filho' });
    const guest = newMatch({ creature: 'faisca', name: 'Pai' }, { creature: 'brotinho', name: 'Filho' });
    const r = rng(9);
    for (let f = 0; f < 60 * 20; f++) {
      step(host, [aiInput(host, 0, LEVELS[1], r), aiInput(host, 1, LEVELS[1], r)], 1 / 60);
      if (f % 3 === 0) {
        const s = JSON.parse(JSON.stringify(snapshot(host)));
        expect(JSON.stringify(s).length).toBeLessThan(400);
        smooth(guest, s, 1 / 20);
      }
    }
    expect(guest.score).toEqual(host.score);
    expect(Math.hypot(guest.ball.x - host.ball.x, guest.ball.y - host.ball.y)).toBeLessThan(15);
  });
});
