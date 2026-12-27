import { describe, it, expect } from 'vitest';
import * as G from '../src/sim.js';
import { makeTerrain, remaining, wind, silt, relax, cell, N } from '../src/terrain.js';
import { PLACES } from '../src/places.js';
import { YARDS } from '../src/items.js';
import { play } from './bot.js';

const rich = (place) => { const S = G.newGame(3, 0, place); S.money = 1e9; S.nextCard = 1e9; return S; };
const run = (S, s) => { for (let i = 0; i < s * 10; i++) G.step(S); };
const until = (S, id, n) => { for (let i = 0; i < n; i++) expect(G.buy(S, id), id).toBe(true); };

for (const p of PLACES) it(`${p.name}: a partida inteira acaba, em bom tempo, sem espera longa e com os 12 achados`, () => {
  const S = G.newGame(3, 0, p.id), size = S.T.total, { gap } = play(S, () => false);
  process.stdout.write(`LUGAR ${p.id} ${Math.round(size)} m3 ${(S.time / 60).toFixed(1)} min espera ${gap.toFixed(0)}s achados ${S.finds.filter((f) => f.got).length} cheias ${S.floods}\n`);
  expect(p.finds).toHaveLength(12);
  expect(S.over).toBe(true);
  expect(S.time / 60).toBeGreaterThan(20);
  expect(S.time / 60).toBeLessThan(75);
  expect(gap).toBeLessThan(220);
  expect(S.finds.every((f) => f.got)).toBe(true);
  expect(S.T.level).toBeGreaterThanOrEqual(0); // sempre termina com água: lago, baía, canal ou oásis
}, 40000);

describe('cada lugar tem sua regra', () => {
  it('vento muda a duna de lugar sem criar nem sumir areia', () => {
    const T = makeTerrain(4, PLACES[3]), before = remaining(T), h = T.h.slice();
    for (let i = 0; i < 250; i++) { wind(T, 0.1); relax(T); }
    expect(remaining(T)).toBeCloseTo(before, -1);
    expect(Math.max(...T.h.map((v, k) => Math.abs(v - h[k])))).toBeGreaterThan(0.4);
  });
  it('o areal cresceu, mas o progresso guardado antes continua abrindo', () => {
    const T = makeTerrain(3), S = G.newGame(3), d = G.pack(S);
    expect(T.inside).toHaveLength(1528); // mesmas células: o arquivo antigo serve
    d.h = d.h.map((v, i) => (i % 2 ? v : 0)); delete d.total;
    const R = G.unpack(d); expect(R).not.toBeNull(); expect(R.left).toBeLessThan(S.left);
  });
  it('a cheia traz areia e aumenta o total', () => {
    const S = rich('rio'); until(S, 'yard', 5); until(S, 'licenca', 1); until(S, 'chupaorei', 3); until(S, 'trem', 3); until(S, 'sieve', 5); run(S, 200);
    const left = remaining(S.T), total = S.T.total, v = silt(S.T, 0.25);
    expect(v).toBeGreaterThan(50); expect(remaining(S.T)).toBeCloseTo(left + v, 0); expect(S.T.total).toBeCloseTo(total + v, 0);
    const R = G.unpack(JSON.parse(JSON.stringify(G.pack(S))));
    expect(R.T.total).toBeCloseTo(S.T.total, 0); expect(R.place.id).toBe('rio');
  });
  it('a maré sobe e desce na praia', () => {
    const S = rich('praia'); let lo = 9, hi = -9;
    for (let i = 0; i < 1200; i++) { G.step(S); lo = Math.min(lo, S.T.level); hi = Math.max(hi, S.T.level); }
    expect(hi - lo).toBeGreaterThan(1);
  });
  it('no deserto não se vende chupão; nos outros não se vende dragline', () => {
    const ids = (p) => G.shop(G.newGame(1, 0, p)).map((o) => o.id);
    expect(ids('deserto')).not.toContain('chupao6'); expect(ids('deserto')).toContain('dragline');
    expect(ids('rio')).toContain('chupao6'); expect(ids('rio')).not.toContain('dragline');
  });
  it('progresso antigo, sem lugar, abre no areal; lugar inventado também', () => {
    const d = G.pack(G.newGame(5)); delete d.place; delete d.total; delete d.floods;
    expect(G.unpack(d).place.id).toBe('areal');
    expect(G.unpack({ ...d, place: '__proto__' }).place.id).toBe('areal');
  });
});

describe('vender com um toque', () => {
  it('funciona com a frota cheia e cresce com o pátio', () => {
    const S = rich('areal'); until(S, 'yard', 2); until(S, 'kombi', 5); S.raw = 250;
    const sold = S.sold; expect(G.sellCart(S)).toBeGreaterThan(0);
    expect(S.sold - sold).toBeCloseTo(YARDS[2].cart, 5); expect(YARDS[2].cart).toBeGreaterThan(YARDS[0].cart);
  });
  it('cada pessoa tem o seu carrinho', () => {
    const S = rich('areal'); S.raw = 8;
    expect(G.sellCart(S, 1)).toBeGreaterThan(0); expect(G.sellCart(S, 1)).toBe(0); expect(G.sellCart(S, 2)).toBeGreaterThan(0);
  });
});

describe('dirigir', () => {
  const field = (place, id) => { const S = rich(place); until(S, 'yard', 5); until(S, 'licenca', 1); until(S, id, 1); return S; };
  for (const [place, id] of [['areal', 'escavadeira'], ['rio', 'chupao12'], ['deserto', 'roda']]) it(`${id}: rende mais com motorista do que sozinha`, () => {
    const dug = (led) => {
      const S = field(place, id); run(S, 60); const from = S.left, u = S.units[0];
      if (led) G.drive(S, 1, u);
      for (let i = 0; i < 600; i++) { if (led) { const a = i * 0.004; G.steer(S, 1, { x: Math.cos(a) * 18, z: Math.sin(a) * 18 }); } G.step(S); }
      return from - S.left;
    };
    const alone = dug(false), led = dug(true);
    process.stdout.write(`DIRIGIR ${id} sozinha ${alone.toFixed(0)} com motorista ${led.toFixed(0)}\n`);
    expect(led).toBeGreaterThan(alone * 1.4);
  });
  it('uma pessoa por máquina; largar devolve ao automático', () => {
    const S = field('areal', 'retro'), u = S.units[0];
    expect(G.drive(S, 1, u)).toBe(true); expect(G.drive(S, 2, u)).toBe(false); expect(u.drive).toBe(1);
    G.steer(S, 1, { x: 5, z: 5 }); expect(u.hold).toBe(true);
    G.drive(S, 1, null); expect(u.drive).toBe(0); expect(u.hold).toBe(false);
  });
  it('dirigindo ou não, nenhum grão some', () => {
    const S = field('areal', 'chupao12'); G.drive(S, 1, S.units[0]);
    for (let i = 0; i < 900; i++) { G.steer(S, 1, { x: Math.sin(i / 90) * 40, z: Math.cos(i / 70) * 40 }); G.step(S); }
    expect(S.T.total - S.left).toBeCloseTo(S.raw + S.belt + S.clean + S.sold, 0);
  });
});

describe('máquinas de terra', () => {
  for (const place of ['areal', 'deserto']) it(`${place}: trabalham paradas, no pé do monte, sem ficar rodando`, () => {
    const S = rich(place); until(S, 'yard', 5); until(S, 'escavadeira', 3); until(S, 'retro', 3); until(S, 'ajudante', 4); until(S, 'trem', 3); run(S, 25);
    let walk = 0, still = 0, all = 0, above = 0; const last = S.units.map((u) => [u.x, u.z]), left = S.left;
    for (let i = 0; i < 1800; i++) {
      G.step(S);
      S.units.forEach((u, k) => { const d = Math.hypot(u.x - last[k][0], u.z - last[k][1]); walk += d; last[k] = [u.x, u.z]; all++; if (d < 0.02) still++; if (u.busy) { const h = (x, z) => S.T.h[cell(z) * N + cell(x)]; if (h(u.x, u.z) > h(u.tx, u.tz) + 1.5) above++; } });
    }
    process.stdout.write(`POSTO ${place} andou ${(walk / S.units.length).toFixed(0)} m em 3 min, parada ${((still / all) * 100).toFixed(0)}%, em cima ${((above / all) * 100).toFixed(1)}%, tirou ${(left - S.left).toFixed(0)}\n`);
    expect(walk / S.units.length).toBeLessThan(150); expect(still / all).toBeGreaterThan(0.75); expect(above / all).toBeLessThan(0.06);
  });
  it('a areia viaja na esteira antes de chegar ao monte', () => {
    const S = rich('areal'); until(S, 'yard', 5); until(S, 'escavadeira', 1);
    while (S.belt === 0) G.step(S);
    expect(S.raw).toBe(0); const v = S.belt; run(S, 14); expect(S.raw).toBeGreaterThan(v * 0.99);
  });
});

describe('ninguém atravessa ninguém', () => {
  for (const place of ['praia', 'deserto']) it(`${place}: frota completa, do começo ao fim, sem uma máquina dentro da outra`, () => {
    const S = rich(place), wet = place !== 'deserto'; until(S, 'yard', 5); until(S, 'licenca', 1); until(S, 'sieve', 5); until(S, 'trem', 5);
    for (const [id, n] of wet ? [['ajudante', 8], ['retro', 5], ['escavadeira', 5], ['chupao6', 5], ['chupao12', 5], ['chupaorei', 3]] : [['ajudante', 8], ['retro', 5], ['escavadeira', 5], ['carregadeira', 5], ['dragline', 5], ['roda', 2]]) until(S, id, n);
    run(S, 40);
    let hit = 0, pairs = 0, worst = 0, busy = 0, all = 0;
    for (let i = 0; i < 9000 && !S.over; i++) {
      G.step(S); if (i % 5) continue;
      for (let a = 0; a < S.units.length; a++) { all++; if (S.units[a].busy) busy++; for (let b = 0; b < a; b++) { const p = S.units[a], q = S.units[b], gap = G.BODY[p.k].room + G.BODY[q.k].room, d = Math.hypot(p.x - q.x, p.z - q.z); pairs++; if (d < gap - 0.3) { hit++; worst = Math.max(worst, gap - d); } } }
    }
    process.stdout.write(`FROTA ${place} encontros ${hit} de ${pairs}, pior ${worst.toFixed(1)} m, trabalhando ${((busy / all) * 100).toFixed(0)}%, falta ${S.left.toFixed(0)} de ${S.T.total.toFixed(0)}\n`);
    expect(hit / pairs).toBeLessThan(0.0005);
  }, 60000);
});
