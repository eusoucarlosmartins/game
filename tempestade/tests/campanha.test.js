import { describe, it, expect, afterAll } from 'vitest';
import * as W from '../src/world.js';
import { DT, newGame, retry, step, pilot, result, progress, lead } from '../src/sim.js';
import { COUNT, stage, daily, marathon, ease, lengthOf } from '../src/courses.js';
import { tune, TREE, VEHICLES, STYLES } from '../src/garage.js';

/** @param {import('../src/courses.js').Stage} S @param {number} skill @param {import('../src/garage.js').Tuned} [tuned] @param {import('../src/sim.js').Level} [level] */
function run(S, skill, tuned = tune(), level = 'normal') {
  W.loadCourse(S.course);
  const R = newGame(level, { rules: ease(S.rules, level), tuned, goal: S.mission }); let near = 999, falls = 0;
  for (let i = 0; i < 420 / DT && R.phase !== 'chegou' && R.phase !== 'pego'; i++) { step(R, pilot(R, skill)); if (R.time > 15) near = Math.min(near, lead(R)); R.events = []; }
  falls = R.falls;
  return { R, near, falls, res: result(R) };
}
/** Árvore que alguém teria na fase n: um degrau a cada 4 fases, o quadriciclo na região 3 e o bugue na 6. */
const kitAt = (n) => { const o = ['motor1', 'pneu1', 'mola1', 'turbo1', 'lona1', 'motor2', 'pneu2', 'mola2', 'turbo2', 'motor3', 'pneu3', 'lona2', 'mola3', 'motor4', 'turbo3', 'pneu4', 'final', 'mola4', 'lona3', 'chuva']; return tune(o.slice(0, Math.floor(n / 4)), VEHICLES[n < 20 ? 0 : n < 50 ? 1 : 2]); };
afterAll(() => W.loadCourse(W.CLASSIC));

describe('percursos da campanha', () => {
  it('as 160 fases são inteiras: sem cruzar, com passagem livre e tudo no lugar', () => {
    for (const forte of [false, true]) for (let n = 0; n < COUNT; n++) {
      const S = stage(n, forte); W.loadCourse(S.course); const id = S.id;
      expect(W.LENGTH, id).toBeGreaterThan(1900); expect(W.LENGTH, id).toBe(lengthOf(S.course));
      for (let i = 0; i < W.PTS.length; i += 10) for (let j = i + 60; j < Math.min(W.PTS.length, i + 260); j += 10) expect(Math.hypot(W.PTS[i].x - W.PTS[j].x, W.PTS[i].z - W.PTS[j].z), id).toBeGreaterThan(60);
      for (const j of W.JOBS) for (const p of [j.from, j.to]) { expect(Math.abs(p.off), id).toBeLessThan(W.half(p.s) - 1.5); expect(W.ground(p.s, p.off).floor, `${id} ${p.s}`).not.toBe('agua'); }
      W.JOBS.forEach((j, i) => { expect(j.to.s - j.from.s, `${id} job ${i}`).toBeGreaterThan(60); if (i) expect(j.from.s, `${id} job ${i}`).toBeGreaterThan(W.JOBS[i - 1].to.s + 26); });
      for (let s = 20; s < W.LENGTH - 30; s += 3) {
        const w = W.half(s) - 1, hard = W.near(s, 4, 4).filter((b) => b.hard); if (!hard.length) continue; let open = 0, best = 0;
        for (let o = -w; o <= w; o += 0.25) { const hit = hard.some((b) => Math.abs(b.off - o) < Math.max(b.hw, Math.abs(Math.sin(b.a - W.pose(b.s).a)) * b.hl) + 0.8); open = hit ? 0 : open + 0.25; best = Math.max(best, open); }
        expect(best, `${id} s=${s}`).toBeGreaterThan(2.5);
      }
      for (const p of W.PIECES) expect(p.y, `${id} peça ${p.s}`).toBeGreaterThan(-1);
      expect(W.PIECES.length, id).toBeGreaterThan(50);
    }
  });
});

describe('estrelas durante a corrida', () => {
  it('o painel nunca contradiz o resultado', () => {
    for (let n = 0; n < 20; n++) { const S = stage(n); W.loadCourse(S.course); const R = newGame('normal', { rules: S.rules, goal: S.mission }); let lost = false, got = false, late = false;
      for (let i = 0; i < 420 / DT && R.phase !== 'chegou' && R.phase !== 'pego'; i++) { step(R, pilot(R, 0.6)); R.events = []; if (i % 20) continue; const p = progress(R); if (R.phase === 'corre') { lost ||= !p.task.ok; got ||= p.task.got; late ||= !p.time.ok; } }
      if (R.phase !== 'chegou') continue; const r = result(R);
      if (lost) expect(r.task, `${S.id} dada como perdida`).toBe(false); if (got) expect(r.task, `${S.id} dada como garantida`).toBe(true); if (late) expect(r.fast, S.id).toBe(false); }
  }, 60000);
});
describe('equilíbrio', () => {
  /** @param {number} from @param {number} to @param {(n: number) => import('../src/garage.js').Tuned} kit @param {boolean} [forte] */
  const failures = (from, to, kit, forte = false) => { const bad = []; for (let n = from; n < to; n++) { const S = stage(n, forte), a = run(S, 0.95, kit(n)); if (a.R.phase !== 'chegou') bad.push(`${S.id} ${a.R.t.s.toFixed(0)}/${W.LENGTH}`); } return bad; };
  it('metade da campanha termina com o triciclo de fábrica', () => { expect(failures(0, 40, () => tune())).toEqual([]); }, 60000);
  it('as fases finais terminam com as melhorias que dá para ter até ali', () => { expect(failures(40, COUNT, kitAt)).toEqual([]); }, 60000);
it('a segunda volta termina com a árvore dessa altura, continuando no máximo uma vez', () => {
    const bad = []; let again = 0;
    for (let n = 0; n < COUNT; n++) { const S = stage(n, true); W.loadCourse(S.course); const R = newGame('normal', { rules: S.rules, tuned: kitAt(79), goal: S.mission }); for (let i = 0; i < 600 / DT && R.phase !== 'chegou'; i++) { if (R.phase === 'pego') { if (R.tries) break; retry(R); again++; } step(R, pilot(R, 0.95)); R.events = []; } if (R.phase !== 'chegou') bad.push(S.id); }
    expect(bad).toEqual([]); expect(again).toBeLessThan(5);
  }, 60000);
  it('piloto mediano com as melhorias da época', () => {
    let secs = 0, coins = 0, all = 0; const st = [0, 0, 0, 0], out = [];
    for (let n = 0; n < COUNT; n++) { const S = stage(n), a = run(S, 0.55, kitAt(n)); secs += a.R.time; st[a.res.stars]++; coins += a.R.coins; all += W.PIECES.length; out.push(`${S.id}:${a.res.stars}${a.res.task ? 'm' : ''}${a.res.fast ? 't' : ''} ${a.R.time.toFixed(0)}/${S.rules.par}s perto${a.near.toFixed(0)} q${a.falls}`); }
    expect(st[0]).toBeLessThan(5); expect(st[3]).toBeLessThan(40);
    process.stdout.write(`MEDIO ${st} ${(secs / 60).toFixed(0)}min peças ${coins}/${all}\n${out.join('\n')}\n`);
  }, 120000);
});
