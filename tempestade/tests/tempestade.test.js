import { describe, it, expect } from 'vitest';
import * as W from '../src/world.js';
import { LEVELS, DT, newGame, step, pilot, retry, result, speed, lead } from '../src/sim.js';

/** @param {any} level @param {any} drive @param {number} [secs] */
function play(level, drive, secs = 240) {
  const R = newGame(level), log = [];
  for (let i = 0; i < secs / DT && R.phase !== 'chegou' && R.phase !== 'pego'; i++) { step(R, drive(R, i)); for (const e of R.events) log.push({ ...e, t: R.time, s: R.t.s }); R.events = []; }
  return { R, log };
}
const until = (R, input, secs) => { for (let i = 0; i < secs / DT; i++) step(R, input); return R; };
const moving = (s, v, off = 0) => { const R = newGame('normal'), p = W.at(s, off); R.phase = 'corre'; R.job = 2; R.carrying = true; Object.assign(R.t, { x: p.x, z: p.z, yaw: p.a, y: W.ground(s, off).y + 0.3, s, off, vx: Math.cos(p.a) * v, vz: Math.sin(p.a) * v }); R.storm = s - 200; return R; };

describe('percurso', () => {
  it('localizar é o inverso de posicionar', () => {
    for (let s = 5; s < W.LENGTH - 5; s += 17) for (const off of [-8, 0, 6]) {
      const p = W.at(s, off), q = W.locate(p.x, p.z, s + 6);
      expect(q.s).toBeCloseTo(s, 0); expect(q.off).toBeCloseTo(off, 0);
    }
  });
  it('a estrada não passa por cima dela mesma', () => {
    for (let i = 0; i < W.PTS.length; i += 5) for (let j = i + 60; j < W.PTS.length; j += 5) expect(Math.hypot(W.PTS[i].x - W.PTS[j].x, W.PTS[i].z - W.PTS[j].z)).toBeGreaterThan(40);
  });
  it('entregas e obstáculos ficam dentro da pista, e sobra sempre passagem', () => {
    for (const j of W.JOBS) for (const p of [j.from, j.to]) expect(Math.abs(p.off)).toBeLessThan(W.half(p.s));
    for (let s = 20; s < W.LENGTH - 30; s += 2) {
      const w = W.half(s) - 1; let free = 0, best = 0;
      for (let o = -w; o <= w; o += 0.25) { const hit = W.near(s, 4, 4).some((b) => b.hard && Math.abs(b.off - o) < Math.max(b.hw, Math.abs(Math.sin(b.a - W.pose(b.s).a)) * b.hl) + 0.8); free = hit ? 0 : free + 0.25; best = Math.max(best, free); }
      expect(best, `s=${s}`).toBeGreaterThan(2.5);
    }
  });
});

describe('triciclo', () => {
  it('acelera, tem velocidade máxima e freia em distância razoável', () => {
    const R = until(moving(1640, 0), { steer: 0, gas: 1, brake: false }, 3);
    expect(speed(R)).toBeGreaterThan(20);
    const B = moving(660, 30), from = B.t.s;
    until(B, { steer: 0, gas: 0, brake: true }, 2);
    expect(speed(B)).toBeLessThan(1);
    expect(B.t.s - from).toBeGreaterThan(12); expect(B.t.s - from).toBeLessThan(40);
  });
  it('parado no plano, fica parado e quieto', () => {
    const R = until(moving(650, 0), { steer: 0, gas: 0, brake: false }, 4);
    expect(Math.abs(speed(R))).toBeLessThan(0.1); expect(Math.abs(R.t.vy)).toBeLessThan(0.05); expect(R.t.air).toBe(false);
  });
  it('vira para o lado certo, e derrapar vira mais fechado e dá turbo', () => {
    const a = until(moving(640, 22), { steer: 0.8, gas: 1, brake: false }, 0.5), b = moving(640, 22);
    expect(a.t.yaw).toBeGreaterThan(W.pose(640).a + 0.1);
    until(b, { steer: 0.8, gas: 1, brake: true }, 0.5);
    expect(b.t.drift).toBe(true); expect(b.t.yaw).toBeGreaterThan(a.t.yaw);
    until(b, { steer: -0.6, gas: 1, brake: true }, 0.6); b.events = [];
    until(b, { steer: 0, gas: 1, brake: false }, 0.05);
    expect(b.events.some((e) => e.e === 'turbo')).toBe(true);
  });
  it('pula o buraco pela rampa correndo; devagar cai na água e volta para a pista', () => {
    for (const s of [1760, 1950]) {
      const R = moving(s, 27, 1.4); let air = 0;
      for (let i = 0; i < 3 / DT; i++) { step(R, { ...pilot(R), gas: 1 }); air = Math.max(air, R.t.airTime); }
      expect(R.phase).toBe('corre'); expect(air).toBeGreaterThan(0.6);
    }
    const S = moving(1775, 6, 1.4);
    for (let i = 0; i < 5 / DT && S.phase !== 'resgate'; i++) step(S, { steer: 0, gas: speed(S) < 6 ? 0.5 : 0, brake: false });
    expect(S.phase).toBe('resgate');
    until(S, { steer: 0, gas: 0, brake: false }, 2);
    expect(S.phase).toBe('corre'); expect(S.t.s).toBeLessThan(1780); expect(S.t.y).toBeGreaterThan(0);
  });
  it('a tábua do lado deixa atravessar devagar', () => {
    const R = moving(1770, 7, -4.8);
    for (let i = 0; i < 7 / DT; i++) { const p = W.at(R.t.s + 5, -4.8), d = Math.atan2(p.z - R.t.z, p.x - R.t.x) - R.t.yaw; step(R, { steer: Math.atan2(Math.sin(d), Math.cos(d)) * 3, gas: speed(R) < 7 ? 0.5 : 0, brake: false }); }
    expect(R.phase).toBe('corre'); expect(R.t.s).toBeGreaterThan(1805);
  });
  it('nunca atravessa mureta, contêiner nem o chão, com comandos malucos', () => {
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let run = 0; run < 6; run++) {
      const R = moving(610 + run * 280, 25); let I = { steer: 0, gas: 1, brake: false };
      for (let i = 0; i < 20 / DT; i++) {
        if (i % 40 === 0) I = { steer: rnd() * 2 - 1, gas: rnd() < 0.8 ? 1 : 0, brake: rnd() < 0.25 };
        step(R, I); R.storm = R.t.s - 200;
        const t = R.t;
        for (const v of [t.x, t.y, t.z, t.vx, t.vy, t.vz, t.yaw, t.pitch, t.roll]) expect(Number.isFinite(v)).toBe(true);
        if (R.phase !== 'corre') continue;
        if (t.s > 600) expect(Math.abs(t.off)).toBeLessThan(W.half(t.s));
        const g = W.ground(t.s, t.off);
        if (g.floor !== 'agua') expect(t.y).toBeGreaterThan(g.y - 0.4);
        for (const o of W.near(t.s, 4, 4)) if (o.hard && t.y < o.y + o.h - 0.5) { const c = Math.cos(o.a), n = Math.sin(o.a), dx = t.x - o.x, dz = t.z - o.z; expect(Math.abs(dx * c + dz * n) < o.hl - 0.1 && Math.abs(-dx * n + dz * c) < o.hw - 0.1).toBe(false); }
        expect(Math.hypot(t.vx, t.vz)).toBeLessThan(50);
      }
    }
  });
});

describe('partida', () => {
  it('piloto bom vence nos três níveis e faz as 3 entregas', () => {
    for (const k of /** @type {const} */ (['facil', 'normal', 'dificil'])) {
      const { R, log } = play(k, (r) => pilot(r, 1));
      process.stdout.write(`BOM ${k} ${R.phase} ${R.time.toFixed(1)}s cargas ${R.done.map((d) => d.cargo)} estrelas ${result(R).stars} vantagem ${lead(R).toFixed(0)} | ${log.filter((e) => !['vai', 'pousa'].includes(e.e)).map((e) => `${e.e}${e.v ? e.v.toFixed(0) : ''}@${e.s.toFixed(0)}`).join(' ')}\n`);
      expect(R.phase).toBe('chegou'); expect(R.done).toHaveLength(3);
    }
  });
  it('piloto lento: passa no fácil, e no difícil a tempestade pega', () => {
    for (const k of /** @type {const} */ (['facil', 'normal', 'dificil'])) { const { R } = play(k, (r) => pilot(r, 0.15)); process.stdout.write(`LENTO ${k} ${R.phase} ${R.time.toFixed(1)}s s=${R.t.s.toFixed(0)}\n`); if (k === 'facil') expect(R.phase).toBe('chegou'); if (k === 'dificil') expect(R.phase).toBe('pego'); }
  });
  it('parado, a tempestade pega; dá para continuar do último ponto', () => {
    const { R } = play('normal', (r) => (r.t.s < 700 ? pilot(r) : { steer: 0, gas: 0, brake: true }));
    expect(R.phase).toBe('pego'); expect(result(R).stars).toBe(0);
    retry(R);
    expect(lead(R)).toBeCloseTo(LEVELS.normal.gap, 0); expect(R.t.s).toBeGreaterThan(500); expect(R.done).toHaveLength(1);
    for (let i = 0; i < 200 / DT && R.phase !== 'chegou'; i++) { step(R, pilot(R)); if (R.phase === 'pego') break; }
    expect(R.phase).toBe('chegou');
  });
  it('bater e cair estraga a carga; passar longe perde a entrega, mas o jogo segue', () => {
    const R = moving(1690, 0); R.cargo = 100; const o = W.THINGS.find((t) => t.kind === 'caixa' && t.s > 1680);
    const H = moving(o.s - 6, 25, o.off); until(H, { steer: 0, gas: 1, brake: false }, 0.5);
    expect(H.broken.has(o.id)).toBe(true); expect(H.cargo).toBeLessThan(100);
    const M = moving(752, 20, -7); M.job = 1; M.carrying = false; until(M, { steer: 0, gas: 1, brake: false }, 1);
    expect(M.lost).toEqual(['remedio']); expect(M.job).toBe(2);
  });
});

describe('encostado', () => {
  it('na mureta, na duna ou na lateral da plataforma, só acelerar já tira o triciclo dali', () => {
    const stuck = [];
    for (const [from, to, off] of /** @type {[number, number, (s: number) => number][]} */ ([[640, 1290, (s) => W.half(s) - 0.9], [60, 560, (s) => W.half(s)], [845, 905, () => -1.2]])) for (let s = from; s < to; s += 10) for (const side of off(s) < 0 ? [1] : [-1, 1]) for (const turn of [0, 0.4, 0.9, 1.5]) {
      const R = newGame('facil'), o = side * off(s), p = W.at(s, o), into = off(s) < 0 ? -1 : side; R.phase = 'corre';
      if (W.near(s, 4, 4).some((t) => t.hard && Math.abs(t.off - o) < 4)) continue;
      Object.assign(R.t, { x: p.x, z: p.z, yaw: p.a + into * turn, s, off: o, y: W.ground(s, o).y + 0.32 });
      for (let i = 0; i < 6 / DT; i++) { R.storm = -9999; step(R, { steer: 0, gas: 1, brake: false }); }
      if (Math.hypot(R.t.x - p.x, R.t.z - p.z) < 8) stuck.push(`${s} ${o.toFixed(1)} ${turn}`);
    }
    expect(stuck).toEqual([]);
  });
  it('nem o nariz nem as rodas entram na mureta, na plataforma ou nos contêineres', () => {
    let worst = 0, where = '', k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
    const see = (/** @type {number} */ v, /** @type {string} */ w) => { if (v > worst) { worst = v; where = w; } };
    for (let run = 0; run < 60; run++) {
      const s0 = run % 3 ? 640 + rnd() * 1100 : 850 + rnd() * 50, R = newGame('facil'), p = W.at(s0, run % 3 ? 0 : 1); R.phase = 'corre'; R.job = 2;
      Object.assign(R.t, { x: p.x, z: p.z, yaw: p.a, s: s0, off: run % 3 ? 0 : 1, y: W.ground(s0, 0).y + 0.32 }); let I = { steer: 0, gas: 1, brake: false };
      for (let i = 0; i < 10 / DT; i++) {
        if (i % 50 === 0) I = { steer: rnd() * 2 - 1, gas: rnd() < 0.85 ? 1 : 0, brake: rnd() < 0.2 };
        R.storm = -9999; step(R, I); const t = R.t;
        if (i % 6 || R.phase !== 'corre' || t.s > 1770) continue;
        for (const [a, b] of [[1.5, 0], [-0.75, 0.74], [-0.75, -0.74], [-1.38, 0]]) {
          const x = t.x + Math.cos(t.yaw) * a - Math.sin(t.yaw) * b, z = t.z + Math.sin(t.yaw) * a + Math.cos(t.yaw) * b, q = W.locate(x, z, t.s);
          if (q.s > 640) see(Math.abs(q.off) - W.half(q.s) + 0.15, `mureta ${q.s.toFixed()}`);
          if (q.s > 850 && q.s < 921 && t.y < W.road(t.s, t.off) + 0.6) see(2.6 - Math.abs(q.off + 4.6), `plataforma ${q.s.toFixed()}`);
          for (const o of W.near(q.s, 5, 5)) if (o.kind === 'container' && t.y < o.y + 1.5) { const c = Math.cos(o.a), n = Math.sin(o.a), dx = x - o.x, dz = z - o.z; see(Math.min(o.hl - Math.abs(dx * c + dz * n), o.hw - Math.abs(-dx * n + dz * c)), `contêiner ${q.s.toFixed()}`); }
        }
      }
    }
    expect(worst, where).toBeLessThan(0.2);
  });
});
