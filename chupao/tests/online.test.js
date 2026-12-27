import { describe, it, expect } from 'vitest';
import * as G from '../src/sim.js';
import { newFeed, snapshot, apply, obey, inputMsg, cleanName, PREFIX } from '../src/online.js';
import { play } from './bot.js';

const wire = (x) => JSON.parse(JSON.stringify(x));
const pair = (place, f) => { const A = G.newGame(3, 0, place); play(A, (s) => s.left < s.T.total * f); return { A, B: G.unpack(wire(G.pack(A))), feed: newFeed(A) }; };

describe('dupla no mesmo areal', () => {
  it('a visita vê o mesmo terreno, dinheiro e frota, com mensagens pequenas', () => {
    const { A, B, feed } = pair('areal', 0.6); let max = 0, sum = 0, n = 0;
    for (let i = 0; i < 600; i++) {
      G.step(A);
      if (i % 2 === 0) { const m = wire(snapshot(A, feed, { x: 3, z: 4 }, A.events.splice(0))), size = JSON.stringify(m).length; max = Math.max(max, size); sum += size; n++; expect(apply(B, m)).toEqual({ x: 3, z: 4 }); }
    }
    const worst = Math.max(...A.T.inside.map((k) => Math.abs(A.T.h[k] - B.T.h[k])));
    process.stdout.write(`REDE maior ${max} bytes, media ${(sum / n * 5 / 1024).toFixed(1)} KB/s, erro ${worst.toFixed(2)} m\n`);
    expect(worst).toBeLessThan(0.4); expect(max).toBeLessThan(14000);
    expect(B.money).toBeCloseTo(A.money, -3); expect(B.units.map((u) => u.k)).toEqual(A.units.map((u) => u.k)); expect(B.own).toEqual(A.own);
  });
  it('a visita cava, vende, compra e dirige; cada um na sua máquina', () => {
    const S = G.newGame(3); S.money = 1e6; S.nextCard = 1e9;
    obey(S, { t: 'buy', id: 'retro' }); obey(S, { t: 'buy', id: 'retro' });
    expect(S.own.retro).toBe(2); expect(S.events.at(-1).who).toBe(2);
    G.drive(S, 1, S.units[0]);
    expect(obey(S, wire(inputMsg({ x: 2, z: 5 }, 1)))).toEqual({ finger: { x: 2, z: 5 } });
    expect(S.units.map((u) => u.drive)).toEqual([1, 2]);
    obey(S, inputMsg(null, 0)); expect(S.units[0].drive).toBe(1); // não rouba a do outro
    obey(S, inputMsg(null, -1)); expect(S.units[1].drive).toBe(0);
    S.raw = 5; const m = S.money; obey(S, { t: 'sell' }); expect(S.money).toBeGreaterThan(m);
  });
  it('mensagem estranha não quebra nem dá vantagem', () => {
    const S = G.newGame(3), money = S.money;
    for (const m of [null, 1, 'x', {}, { t: 'buy', id: '__proto__' }, { t: 'buy' }, { t: 'in', f: [1e9, 0], u: 99 }, { t: 'in', f: ['a', {}], u: 'x' }, { t: 'in', f: [NaN, 1], u: -5 }]) { const r = obey(S, m); if (r) expect(r.finger).toBeNull(); }
    expect(S.money).toBe(money); expect(S.units).toHaveLength(0);
    for (const m of [null, {}, { n: [], l: [] }, { n: ['a', null, NaN], l: [99, -1, 'x'], c: [99999, 1, -1, 2, 0, 'q'], u: [1, ['x'], ['retro', 'a', 1e9]], h: [null, ['kombi', 'zz', 9]], card: { type: 'x' }, ev: [null, { e: 'hack' }, { e: 'find', id: 999 }] }]) apply(S, m);
    expect(S.tool).toBeLessThan(7); expect(S.units).toHaveLength(1); expect(S.units[0].z).toBe(97); expect(S.card).toBeNull();
    expect(S.events.filter((e) => e.e === 'hack')).toHaveLength(0); expect(S.finds[S.events.at(-1).id]).toBeTruthy();
    for (const k of S.T.inside) expect(Number.isFinite(S.T.h[k])).toBe(true);
    expect(cleanName('  <b>Um nome bem comprido</b> ')).toHaveLength(12); expect(PREFIX).toContain('chupao');
  });
  it('o fim chega para os dois', () => {
    const { A, B, feed } = pair('rio', 0.002); play(A, () => false);
    expect(A.over).toBe(true); apply(B, wire(snapshot(A, feed, null, A.events)));
    expect(B.over).toBe(true);
  }, 20000);
});
