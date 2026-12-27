import { it, expect } from 'vitest';
import { newTraffic, pose, LENGTH } from '../src/traffic.js';

/** Cantos do veículo no chão. */
const corners = (c) => { const p = pose(c), [f, r] = LENGTH[c.k], w = c.k === 'trem' ? 1.8 : 1.6, s = Math.sin(p.yaw), o = Math.cos(p.yaw); return [[f, w], [f, -w], [-r, -w], [-r, w]].map(([a, b]) => [p.x + a * o + b * s, p.z - a * s + b * o]); };
/** Dois retângulos se tocam? (eixos separadores) */
const touch = (A, B) => { for (const P of [A, B]) for (let i = 0; i < 2; i++) { const nx = P[i + 1][1] - P[i][1], nz = P[i][0] - P[i + 1][0], a = A.map((q) => q[0] * nx + q[1] * nz), b = B.map((q) => q[0] * nx + q[1] * nz); if (Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a)) return false; } return true; };

it('21 caminhões e 5 trens: ninguém atravessa ninguém, ninguém volta cheio, a fila anda', () => {
  const T = newTraffic(), /** @type {{ k: string, stuck: number }[]} */ hauls = []; for (const [k, n] of /** @type {[string, number][]} */ ([['kombi', 5], ['toco', 5], ['truck', 5], ['carreta', 6], ['trem', 5]])) for (let i = 0; i < n; i++) hauls.push({ k, stuck: 0 });
  let hits = 0, turn = 0, side = 0, trips = 0, train = 0; const last = new Map();
  for (let i = 0; i < 18000; i++) {
    hauls[7].stuck = i > 3000 && i < 3400 ? 1 : 0;
    T.step(1 / 30, hauls, i % 4000 > 500); const cars = [...T.cars.values()];
    for (const c of cars) { const p = pose(c), o = last.get(c); if (o) { if (c.x > o.x + 1) { c.k === 'trem' ? train++ : trips++; expect(c.fill).toBe(0); } else { side = Math.max(side, Math.abs(p.z - o.z)); turn = Math.max(turn, Math.abs(p.yaw - o.yaw) % 6.283); if (c.k !== 'trem' && !c.gone && c.bay < 0) expect(c.fill).toBe(0); } } last.set(c, { x: c.x, z: p.z, yaw: p.yaw }); }
    if (i % 3 === 0) { const box = cars.filter((c) => c.x < 280).map(corners); for (let a = 0; a < box.length; a++) for (let b = 0; b < a; b++) if (touch(box[a], box[b])) hits++; }
  }
  process.stdout.write(`TRANSITO batidas ${hits}, viagens ${trips} caminhões e ${train} trens em 10 min, passo lateral ${side.toFixed(2)} m\n`);
  expect(hits).toBe(0); expect(side).toBeLessThan(0.5); expect(trips).toBeGreaterThan(120); expect(train).toBeGreaterThan(20);
});
