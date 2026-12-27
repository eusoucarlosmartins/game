import { describe, it, expect } from 'vitest';
import * as G from '../src/sim.js';
import { makeTerrain, take, relax, remaining, GROUND, findSpot, pond, cell, N, CELL, DRY, WET, DAMP } from '../src/terrain.js';
import { YARDS } from '../src/items.js';
import { play } from './bot.js';

const rich = () => { const S = G.newGame(3); S.money = 1e9; S.nextCard = 1e9; return S; };
const run = (S, s) => { for (let i = 0; i < s * 10; i++) G.step(S); };
const until = (S, id, n) => { for (let i = 0; i < n; i++) expect(G.buy(S, id), id).toBe(true); };

describe('areal', () => {
  it('desmorona sem criar nem sumir areia', () => {
    const T = makeTerrain(1), before = remaining(T);
    const got = take(T, 0, 0, 8, 800, -99, 'suga'), c = cell(0) * N + cell(0);
    expect(got).toBeCloseTo(800, 3);
    const hole = T.h[c];
    for (let i = 0; i < 300; i++) relax(T);
    expect(remaining(T)).toBeCloseTo(before - got, 0);
    expect(T.h[c]).toBeGreaterThan(hole + 1); // a areia em volta caiu no buraco
  });
  it('o terreno em volta nunca é mexido e ninguém fura o fundo', () => {
    const T = makeTerrain(2);
    for (let i = 0; i < 400; i++) { const p = findSpot(T, 'wet', -99, Math.random); if (!p) break; take(T, p.x, p.z, 10, 300, -99); relax(T); }
    for (let k = 0; k < T.h.length; k++) { expect(T.h[k]).toBeGreaterThanOrEqual(T.floor[k] - 1e-3); if (T.floor[k] === GROUND) expect(T.h[k]).toBe(Math.fround(GROUND)); }
  });
  it('cada areia para no seu ângulo: seca ~34°, encharcada mais deitada', () => {
    const slope = (level) => {
      const T = makeTerrain(1); T.level = level;
      for (const k of T.inside) { T.floor[k] = -30; T.h[k] = 0; }
      T.h[cell(0) * N + cell(0)] = 30 * CELL; // mesma proporção em qualquer tamanho de célula
      for (let i = 0; i < 4000; i++) relax(T);
      const o = cell(0), y = (n) => T.h[o * N + o + n];
      return { x: (y(1) - y(3)) / (2 * CELL), diag: (T.h[(o + 1) * N + o + 1] - T.h[(o + 3) * N + o + 3]) / (2 * CELL * Math.SQRT2) };
    };
    const dry = slope(-20), wet = slope(90);
    expect(dry.x).toBeGreaterThan(DRY * 0.85); expect(dry.x).toBeLessThan(DRY * 1.2);
    expect(wet.x).toBeLessThan(WET * 1.2); expect(wet.x).toBeLessThan(dry.x);
    expect(dry.diag / dry.x).toBeGreaterThan(0.75); expect(dry.diag / dry.x).toBeLessThan(1.25); // monte redondo
    expect(DAMP).toBeGreaterThan(DRY);
  });
  it('sugar abre um cone; raspar corta o topo', () => {
    const flat = () => { const T = makeTerrain(1); for (const k of T.inside) { T.floor[k] = -30; T.h[k] = 5; } return T; };
    const A = flat(), at = (T, x) => T.h[cell(0) * N + cell(x)];
    take(A, 1, 1, 9, 300, -99, 'suga');
    expect(at(A, 1)).toBeLessThan(at(A, 5) - 1);
    const B = flat(); B.h[cell(4) * N + cell(1)] = 9;
    take(B, 1, 1, 9, 12, -99, 'raspa');
    expect(9 - B.h[cell(4) * N + cell(1)]).toBeGreaterThan(3 * (5 - at(B, 1)));
  });
  it('areais diferentes, com tamanho parecido', () => {
    const v = [1, 2, 3, 4, 5].map((s) => makeTerrain(s).total);
    expect(new Set(v).size).toBe(5);
    expect(Math.min(...v)).toBeGreaterThan(90000);
    expect(Math.max(...v)).toBeLessThan(200000);
  });
});

describe('cadeia da areia', () => {
  it('cavar, vender no carrinho e comprar a pá no primeiro minuto', () => {
    const S = G.newGame(3);
    for (let i = 0; i < 60; i++) { G.dig(S, 0, 10, G.DT); G.step(S); }
    expect(S.belt).toBeGreaterThan(0.5); run(S, 8); // a areia vem pela esteira
    expect(G.sellCart(S)).toBeGreaterThan(20);
    expect(G.sellCart(S)).toBe(0); // carrinho ainda voltando
    expect(G.buy(S, 'tool')).toBe(true);
    expect(G.buy(S, 'retro')).toBe(false);
  });
  it('nenhum achado de graça: todos começam enterrados', () => {
    for (const s of [1, 2, 3, 4, 5, 6]) { const S = G.newGame(s); run(S, 2); expect(S.money).toBe(0); }
  });
  it('pátio cheio trava a cava; nada passa da capacidade', () => {
    const S = rich(); until(S, 'ajudante', 8);
    run(S, 60);
    expect(S.raw + S.clean).toBeLessThanOrEqual(YARDS[0].cap + 1e-6);
    expect(G.dig(S, 0, 0, 0.1)).toBe('cheio');
    expect(G.bottleneck(S)).toBe('caminhao');
  });
  it('areia lavada vale mais', () => {
    const S = rich(); S.raw = 5; const dirty = G.sellCart(S);
    G.buy(S, 'sieve'); run(S, 5);
    expect(G.sellCart(S)).toBeGreaterThan(dirty * 1.3);
  });
  it('sem licença não passa do nível da água; com mangote passa', () => {
    const S = rich(); until(S, 'yard', 5); until(S, 'tool', 2);
    expect(G.buy(S, 'chupao6')).toBe(false);
    expect(G.buy(S, 'tool')).toBe(false);
    until(S, 'escavadeira', 5);
    run(S, 200);
    expect(Math.min(...S.T.inside.filter((k) => S.T.floor[k] < 0).map((k) => S.T.h[k]))).toBeGreaterThan(-0.01);
    until(S, 'licenca', 1); until(S, 'tool', 1); until(S, 'chupao12', 2);
    run(S, 240); // o areal tem 56% mais areia por cima
    expect(Math.min(...S.T.h)).toBeLessThan(-1.2); // sem licença parava em +0,3
  });
  it('conservação: o que saiu do areal está no pátio, na estrada ou vendido', () => {
    const S = rich(); until(S, 'yard', 3); until(S, 'licenca', 1); until(S, 'chupao6', 3); until(S, 'sieve', 2); until(S, 'truck', 3);
    run(S, 120);
    const road = S.hauls.reduce((a, h) => a + h.load, 0);
    expect(S.T.total - S.left).toBeCloseTo(S.raw + S.belt + S.clean + S.sold + road, 0);
  });
  it('balsa só na água, escavadeira só em chão firme', () => {
    const S = rich(); until(S, 'yard', 5); until(S, 'licenca', 1); until(S, 'chupao12', 4); until(S, 'escavadeira', 4); until(S, 'trem', 3); until(S, 'sieve', 5);
    run(S, 300);
    let bad = 0, all = 0, tow = 0;
    for (let i = 0; i < 600; i++) {
      G.step(S);
      for (const u of S.units) {
        const h = S.T.h[cell(u.z) * N + cell(u.x)]; all++;
        if (u.tow > 0) tow++;
        else if (u.k === 'chupao12' ? h > S.T.level - 0.2 : h < S.T.level - 1.2) bad++;
      }
    }
    expect(bad / all).toBeLessThan(0.05);
    expect(tow / all).toBeLessThan(0.15); // guincho é exceção
  });
  it('sugar muito baixa a lagoa; parando, o lençol repõe', () => {
    const S = rich(); until(S, 'yard', 5); until(S, 'licenca', 1); until(S, 'chupaorei', 3); until(S, 'trem', 3); until(S, 'sieve', 5);
    run(S, 90);
    const low = S.T.level; expect(low).toBeLessThan(-0.03); expect(low).toBeGreaterThanOrEqual(-0.9);
    S.units.length = 0; run(S, 60);
    expect(S.T.level).toBeGreaterThan(-0.01); expect(pond(S.T)).toBeGreaterThan(150);
  });
  it('máquinas não ficam empilhadas', () => {
    const S = rich(); until(S, 'yard', 5); until(S, 'licenca', 1); until(S, 'chupao12', 5); until(S, 'trem', 3);
    run(S, 60);
    for (const a of S.units) for (const b of S.units) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(4);
  });
});

describe('cartões', () => {
  it('obra paga prêmio se entregar no prazo, e nada se não aceitar', () => {
    const S = rich(); S.card = { type: 'obra', left: 20, need: 0.4, got: 0, bonus: 777, on: false };
    S.raw = 2; const m = S.money; G.sellCart(S); expect(S.money - m).toBeLessThan(100);
    G.acceptCard(S); G.sellCart(S, 2);
    expect(S.money - m).toBeGreaterThan(777); expect(S.card).toBeNull();
  });
  it('capivara dobra e caminhão atolado volta a andar', () => {
    const S = rich(), r = G.toolRate(S);
    S.card = { type: 'capivara', left: 9, need: 0, got: 0, bonus: 0, on: false }; G.acceptCard(S);
    expect(G.toolRate(S)).toBe(r * 2);
    until(S, 'kombi', 1); S.hauls[0].stuck = 20;
    S.card = { type: 'atolou', left: 9, need: 0, got: 0, bonus: 0, on: false }; G.acceptCard(S);
    expect(S.hauls[0].stuck).toBe(0);
  });
});

describe('progresso', () => {
  it('salva e volta igual', () => {
    const S = rich(); until(S, 'yard', 4); until(S, 'licenca', 1); until(S, 'chupao12', 2); until(S, 'carreta', 2); run(S, 60);
    const R = G.unpack(JSON.parse(JSON.stringify(G.pack(S))));
    expect(R.left / S.left).toBeCloseTo(1, 2);
    expect(R.own).toEqual(S.own); expect(R.units).toHaveLength(2); expect(R.hauls).toHaveLength(2);
    expect(R.money).toBe(S.money);
  });
  it('arquivo estranho é recusado ou corrigido', () => {
    for (const bad of [null, 1, {}, { v: 1 }, { v: 1, h: [1, 2] }]) expect(G.unpack(bad)).toBeNull();
    const d = G.pack(G.newGame(5));
    const S = G.unpack({ ...d, money: -9, tool: 99, own: { chupaorei: 5000, x: 3 }, raw: 1e9, h: d.h.map(() => 'a') });
    expect(S.money).toBe(0); expect(S.tool).toBe(6); expect(S.own).toEqual({ chupaorei: 3 }); expect(S.raw).toBeLessThanOrEqual(8);
  });
  it('fora do jogo a turma rende, com limite', () => {
    const S = rich(); until(S, 'ajudante', 4); until(S, 'kombi', 3); until(S, 'yard', 1);
    const got = G.offline(S, 1e7);
    expect(got).toBeGreaterThan(1000);
    expect(S.time).toBeLessThan(1300);
  });
});

it('partida inteira: acaba, em bom tempo, sem esperas longas, achando tudo', () => {
  const S = G.newGame(3), { gap } = play(S, () => false);
  expect(S.over).toBe(true);
  expect(S.left).toBe(0);
  expect(S.time / 60).toBeGreaterThan(25);
  expect(S.time / 60).toBeLessThan(75);
  expect(gap).toBeLessThan(200);
  expect(S.finds.every((f) => f.got)).toBe(true);
  process.stdout.write(`PARTIDA ${(S.time / 60).toFixed(1)} min, maior espera ${gap.toFixed(0)} s\n`);
}, 30000);
