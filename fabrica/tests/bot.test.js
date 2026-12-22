// Robô jogador: faz o que uma criança faria. Vai pelo caminho mais curto até
// cada cartão, bilhete e engrenagem, depois até a porta. Se um monstro está
// perseguindo e está no caminho, foge correndo para longe dele; se não está
// no caminho, segue correndo. Serve para conferir que cada fase dá para
// terminar sem ser pego o tempo todo.
import { describe, it, expect } from 'vitest';
import { LEVELS } from '../src/levels.js';
import { newGame, step, context, solve } from '../src/sim.js';
import { path, solid } from '../src/world.js';

/** Distância em passos de uma posição até cada casa (-1 = inalcançável). */
function distMap(W, from, blk) {
  const d = new Int32Array(W.w * W.h).fill(-1);
  const s0 = Math.floor(from.y) * W.w + Math.floor(from.x);
  d[s0] = 0;
  const q = [s0];
  for (let i = 0; i < q.length; i++) {
    const c = q[i], cx = c % W.w, cy = (c - cx) / W.w;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + ox, ny = cy + oy, n = ny * W.w + nx;
      if (nx < 0 || ny < 0 || nx >= W.w || ny >= W.h || d[n] >= 0 || blk(nx, ny)) continue;
      d[n] = d[c] + 1;
      q.push(n);
    }
  }
  return d;
}

/** @param {number} li @param {number} seed */
function playLevel(li, seed) {
  const g = newGame(li, seed);
  const W = g.W;
  const exitSide = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: W.exit.x + dx + 0.5, y: W.exit.y + dy + 0.5 }))
    .find((p) => p.x > 0 && p.y > 0 && p.x < W.w && p.y < W.h && !solid(W, Math.floor(p.x), Math.floor(p.y)));
  const blk = (/** @type {number} */ tx, /** @type {number} */ ty) => solid(W, tx, ty) && !(g.hasKey && W.tiles[ty][tx] === 'D') && !(g.hasBlue && W.tiles[ty][tx] === 'Q');
  const beside = (/** @type {{x:number,y:number}} */ q) => [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: q.x + dx + 0.5, y: q.y + dy + 0.5 }))
    .find((p) => p.x > 0 && p.y > 0 && p.x < W.w && p.y < W.h && !solid(W, Math.floor(p.x), Math.floor(p.y)));
  let t = 0, route = [], repath = 0;
  /** @type {{x:number,y:number} | null} */
  let flee = null;
  const dt = 1 / 60;
  while (t < 900 && !g.won) {
    t += dt;
    const todo = [...W.keys.filter((_, i) => !g.keysTaken[i]), ...W.notes.filter((_, i) => !g.notes[i]), ...W.items.filter((_, i) => !g.items[i]), ...g.fuses.filter((f) => !f.taken), ...g.toys.filter((f) => !f.taken)];
    const options = todo.map((p) => ({ p, r: path(W, g.hero, p, blk) })).filter((o) => o.r.length).sort((a, b) => a.r.length - b.r.length);
    const last = !g.power && W.gen ? beside(W.gen) : exitSide;
    let target = options.length ? options[0].p : last;
    const chaser = g.monsters.find((m) => m.state === 'chase');
    if (chaser && !flee) {
      const r = path(W, g.hero, target, blk);
      const blocked = r.slice(0, 8).some((q) => Math.hypot(q.x - chaser.x, q.y - chaser.y) < 2.2);
      if (blocked) {
        // foge: casa alcançável (até 10 passos) mais longe do monstro em passos
        // de caminho (assim não se enfia num canto sem saída)
        const far = distMap(W, chaser, blk);
        const mine = distMap(W, g.hero, blk);
        const cands = [];
        for (let y = 1; y < W.h - 1; y++) for (let x = 1; x < W.w - 1; x++) {
          const i = y * W.w + x;
          if (mine[i] < 0 || mine[i] > 10 || far[i] < 0) continue;
          cands.push({ x: x + 0.5, y: y + 0.5, score: far[i] - mine[i] * 0.3 });
        }
        cands.sort((a, b) => b.score - a.score);
        // o caminho da fuga não pode passar pelo monstro
        const best = cands.slice(0, 40).find((c) => !path(W, g.hero, c, blk).some((q) => Math.hypot(q.x - chaser.x, q.y - chaser.y) < 1.8)) || null;
        flee = best;
        repath = 0;
      }
    }
    if (flee && (!chaser || Math.hypot(flee.x - g.hero.x, flee.y - g.hero.y) < 0.3)) { flee = null; repath = 0; }
    if (flee) target = flee;
    repath -= dt;
    if (repath <= 0) { route = path(W, g.hero, target, blk); repath = 0.2; }
    const next = route[0] || target;
    const dx = next.x - g.hero.x, dy = next.y - g.hero.y;
    if (Math.hypot(dx, dy) < 0.15) route.shift();
    const d = Math.hypot(dx, dy) || 1;
    step(g, { x: dx / d, y: dy / d, run: !!chaser, toy: !!chaser && Math.hypot(chaser.x - g.hero.x, chaser.y - g.hero.y) < 4, use: context(g) === 'gerador' && g.fuses.every((f) => f.taken) }, dt);
    if (g.events.some((e) => e.e === 'caught')) { flee = null; repath = 0; }
    g.events.length = 0;
    if (!options.length && g.power && context(g) === 'porta') solve(g);
  }
  return { won: g.won, time: Math.round(t), caught: g.caught, notes: g.notes.filter(Boolean).length, fuses: g.fuses.filter((f) => f.taken).length, power: g.power };
}

describe('robô jogador termina todas as fases', () => {
  LEVELS.forEach((L, i) => {
    it(`${i + 1}. ${L.name} (6 fábricas sorteadas)`, () => {
      // o robô é um jogador simples (não usa armário): basta ele vencer a
      // maioria dos sorteios para saber que a fase não está impossível
      const runs = [11, 22, 33, 44, 55, 66].map((seed) => playLevel(i, seed));
      const wins = runs.filter((r) => r.won);
      expect(wins.length, JSON.stringify(runs)).toBeGreaterThanOrEqual(4);
      for (const r of wins) expect(r.time).toBeLessThan(700);
      expect(wins.reduce((s2, r) => s2 + r.caught, 0) / wins.length).toBeLessThanOrEqual(8);
    });
  });
});
