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

/** @param {number} li */
function playLevel(li) {
  const g = newGame(li);
  const W = g.W;
  const exitSide = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: W.exit.x + dx + 0.5, y: W.exit.y + dy + 0.5 }))
    .find((p) => p.x > 0 && p.y > 0 && p.x < W.w && p.y < W.h && !solid(W, Math.floor(p.x), Math.floor(p.y)));
  const blk = (/** @type {number} */ tx, /** @type {number} */ ty) => solid(W, tx, ty) && !(g.hasKey && W.tiles[ty][tx] === 'D');
  let t = 0, route = [], repath = 0;
  /** @type {{x:number,y:number} | null} */
  let flee = null;
  const dt = 1 / 60;
  while (t < 400 && !g.won) {
    t += dt;
    const todo = [...W.keys.filter((_, i) => !g.keysTaken[i]), ...W.notes.filter((_, i) => !g.notes[i]), ...W.gears.filter((_, i) => !g.gears[i])];
    const options = todo.map((p) => ({ p, r: path(W, g.hero, p, blk) })).filter((o) => o.r.length).sort((a, b) => a.r.length - b.r.length);
    let target = options.length ? options[0].p : exitSide;
    const chaser = g.monsters.find((m) => m.state === 'chase');
    if (chaser && !flee) {
      const r = path(W, g.hero, target, blk);
      const blocked = r.slice(0, 8).some((q) => Math.hypot(q.x - chaser.x, q.y - chaser.y) < 2.2);
      if (blocked) {
        // foge: casa alcançável (até 10 passos) mais longe do monstro em passos
        // de caminho (assim não se enfia num canto sem saída)
        const far = distMap(W, chaser, blk);
        const mine = distMap(W, g.hero, blk);
        let best = null, bd = -1;
        for (let y = 1; y < W.h - 1; y++) for (let x = 1; x < W.w - 1; x++) {
          const i = y * W.w + x;
          if (mine[i] < 0 || mine[i] > 10 || far[i] < 0) continue;
          const score = far[i] - mine[i] * 0.3;
          if (score > bd) { bd = score; best = { x: x + 0.5, y: y + 0.5 }; }
        }
        flee = best;
        repath = 0;
      }
    }
    if (flee && (!chaser || Math.hypot(flee.x - g.hero.x, flee.y - g.hero.y) < 0.3)) { flee = null; repath = 0; }
    if (flee) target = flee;
    repath -= dt;
    if (repath <= 0) { route = path(W, g.hero, target, blk); repath = 0.2; }
    const next = route[0] || target;
    let dx = next.x - g.hero.x, dy = next.y - g.hero.y;
    if (Math.hypot(dx, dy) < 0.15) route.shift();
    const d = Math.hypot(dx, dy) || 1;
    step(g, { x: dx / d, y: dy / d, run: !!chaser }, dt);
    if (g.events.some((e) => e.e === 'caught')) { flee = null; repath = 0; }
    g.events.length = 0;
    if (!options.length && context(g) === 'porta') solve(g);
  }
  return { won: g.won, time: Math.round(t), caught: g.caught };
}

describe('robô jogador termina todas as fases', () => {
  LEVELS.forEach((L, i) => {
    it(`${i + 1}. ${L.name}`, () => {
      const r = playLevel(i);
      expect(r.won, JSON.stringify(r)).toBe(true);
      expect(r.time).toBeLessThan(300);
      expect(r.caught).toBeLessThanOrEqual(5);
    });
  });
});
