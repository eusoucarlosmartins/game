import { describe, it, expect } from 'vitest';
import { newMatch, mpStep, answer, mpContext, doorNear, canSpot, worldFor, mpSnapshot, mpApply, MP, MP_MAP } from '../src/mp.js';
import { check } from '../src/sim.js';
import { path, solid } from '../src/world.js';

const idle = { x: 0, y: 0 };
/** @param {any} m @param {number} s @param {(m:any)=>[any,any]} [inp] */
function run(m, s, inp = () => [idle, idle]) { for (let t = 0; t < s; t += 1 / 60) mpStep(m, inp(m), 1 / 60); }

describe('pega-pega: mapa', () => {
  it('retangular, fechado, com saída e as duas largadas', () => {
    for (const row of MP_MAP) expect(row.length).toBe(MP_MAP[0].length);
    expect(MP_MAP.join('')).toContain('A');
    expect(MP_MAP.join('')).toContain('B');
    expect(MP_MAP.join('').split('E').length - 1).toBe(1);
  });
  it('sem portas abertas ninguém sai da primeira sala; com todas abertas, quem foge chega na saída', () => {
    const m = newMatch(1);
    const exitSide = { x: m.W.exit.x - 0.5, y: m.W.exit.y + 0.5 };
    expect(path(m.W, m.players[0], exitSide).length).toBe(0);
    m.players[0].open = m.doors.map(() => true);
    const W = worldFor(m, 0);
    expect(path(W, m.players[0], exitSide, (x, y) => solid(W, x, y)).length).toBeGreaterThan(0);
  });
  it('as portas trazem enigmas diferentes conforme o sorteio', () => {
    const set = new Set();
    for (let s = 1; s <= 200; s++) set.add(JSON.stringify(newMatch(s).riddles.map((r) => r.puzzle)));
    expect(set.size).toBeGreaterThan(150);
    for (let s = 1; s <= 50; s++) {
      const m = newMatch(s);
      for (const r of [...m.riddles, m.exit]) {
        expect(check(r.puzzle, r.puzzle.answer)).toBe(true);
        expect(r.question.length).toBeGreaterThan(8);
      }
    }
  });
});

describe('pega-pega: regras', () => {
  it('quem procura fica parado nos primeiros segundos', () => {
    const m = newMatch(3);
    const y0 = m.players[1].y;
    run(m, MP.hunterWait - 0.5, () => [idle, { x: 0, y: -1 }]);
    expect(m.players[1].y).toBe(y0);
    run(m, 1, () => [idle, { x: 0, y: -1 }]);
    expect(m.players[1].y).toBeLessThan(y0);
  });
  it('a porta abre só para quem resolveu', () => {
    const m = newMatch(4);
    const d = m.doors[0];
    Object.assign(m.players[0], { x: d.x - 0.5, y: d.y + 0.5 });
    expect(doorNear(m, 0)).toBe(0);
    expect(mpContext(m, 0)).toBe('porta');
    answer(m, 0, 0, true);
    expect(m.players[0].open[0]).toBe(true);
    expect(m.players[1].open[0]).toBe(false);
    run(m, 1, () => [{ x: 1, y: 0 }, idle]);
    expect(m.players[0].x).toBeGreaterThan(d.x + 0.5); // passou
    // o outro bate na porta
    Object.assign(m.players[1], { x: d.x - 0.5, y: d.y + 0.5 });
    m.t = MP.hunterWait;
    run(m, 1, () => [idle, { x: 1, y: 0 }]);
    expect(m.players[1].x).toBeLessThan(d.x);
  });
  it('errar o enigma trava por alguns segundos', () => {
    const m = newMatch(5);
    answer(m, 0, 0, false);
    expect(m.players[0].lock).toBeGreaterThan(0);
    expect(answer(m, 0, 0, true)).toBe(false);
    run(m, MP.lock + 0.1);
    expect(answer(m, 0, 0, true)).toBe(true);
  });
  it('quem procura pega encostando', () => {
    const m = newMatch(6);
    m.t = MP.hunterWait;
    Object.assign(m.players[1], { x: m.players[0].x + 1.5, y: m.players[0].y });
    run(m, 1, () => [idle, { x: -1, y: 0 }]);
    expect(m.phase).toBe('end');
    expect(m.winner).toBe(1);
  });
  it('escondido no armário não é pego encostando, mas é achado se procurarem no armário', () => {
    const m = newMatch(7);
    const L = m.W.lockers[0];
    Object.assign(m.players[0], { x: L.x, y: L.y });
    mpStep(m, [{ x: 0, y: 0, use: true }, idle], 1 / 60);
    expect(m.players[0].hidden).toBe(true);
    m.t = MP.hunterWait;
    Object.assign(m.players[1], { x: L.x + 0.3, y: L.y });
    run(m, 0.5);
    expect(m.phase).toBe('play');
    expect(canSpot(m, 1)).toBe(false);
    expect(mpContext(m, 1)).toBe('procurar');
    mpStep(m, [idle, { x: 0, y: 0, use: true }], 1 / 60);
    expect(m.winner).toBe(1);
  });
  it('quem foge vence resolvendo a saída; quem procura não usa a saída', () => {
    const m = newMatch(8);
    expect(answer(m, 1, -1, true)).toBe(false);
    expect(answer(m, 0, -1, true)).toBe(true);
    expect(m.winner).toBe(0);
  });
  it('tempo acabou: empate', () => {
    const m = newMatch(9);
    run(m, MP.time + 1);
    expect(m.winner).toBe(2);
  });
  it('só enxerga o outro perto e sem parede no meio', () => {
    const m = newMatch(10);
    Object.assign(m.players[0], { x: 3.5, y: 3.5 });
    Object.assign(m.players[1], { x: 5.5, y: 3.5 });
    expect(canSpot(m, 1)).toBe(true);
    Object.assign(m.players[1], { x: 9.5, y: 3.5 }); // atrás da parede/porta
    expect(canSpot(m, 1)).toBe(false);
  });
  it('o retrato da rede reproduz o estado no outro aparelho', () => {
    const a = newMatch(11), b = newMatch(11);
    answer(a, 0, 2, true);
    a.t = MP.hunterWait;
    run(a, 2, () => [{ x: 0, y: 1, run: true }, { x: 1, y: 0 }]);
    const s = JSON.parse(JSON.stringify(mpSnapshot(a)));
    for (let i = 0; i < 60; i++) mpApply(b, s, 1 / 60);
    expect(b.players[0].open[2]).toBe(true);
    expect(b.players[0].x).toBeCloseTo(a.players[0].x, 1);
    expect(b.players[1].y).toBeCloseTo(a.players[1].y, 1);
    expect(JSON.stringify(s).length).toBeLessThan(300);
  });
});
