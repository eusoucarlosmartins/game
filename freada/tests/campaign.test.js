import { describe, it, expect } from 'vitest';
import * as K from '../src/campaign.js';
import { STAGES, resume, cleanSave, blocked } from '../src/campaign.js';
import { CARS } from '../src/cars.js';
import { CIRCUITS, buildCircuit } from '../src/track.js';
import { course, driver, newRace, step, total } from '../src/sim.js';
import { newDrag, stepDrag, SHIFT_ZONE } from '../src/drag.js';

/** Colocação de um piloto que freia `early` metros antes do ideal. */
function race(st, car, early) {
  const C = course(buildCircuit(st.track, st.part), st.len);
  const me = driver(car.id, 'P', false, { early, lazy: early * 0.58 }, car);
  const riv = K.rivalSkills(st).map((s) => driver(st.rival, 'R', false, s, K.rivalCar(st)));
  const R = newRace(C, [me, ...riv], 0);
  for (let n = 0; !R.over && n < 60 * 400; n++) step(R);
  expect(R.over).toBe(true);
  return 1 + riv.filter((d) => total(d) < total(me)).length;
}
const car = (id) => CARS.find((c) => c.id === id);
const full = (id) => { const S = K.freshSave(); S.up[id] = { motor: 3, freio: 3, pneu: 3 }; return K.tunedCar(S, id); };

describe('campanha: fases', () => {
  it('30 fases sem repetir, com carros e pistas que existem', () => {
    expect(K.STAGES).toHaveLength(30);
    expect(new Set(K.STAGES.map((s) => s.id)).size).toBe(30);
    expect(new Set(K.STAGES.filter((s) => s.len === 'trecho' && s.mode === 'circuito').map((s) => s.track + s.part)).size).toBe(18);
    for (const s of K.STAGES) {
      expect(CIRCUITS.some((c) => c.id === s.track)).toBe(true);
      expect(K.CHAPTERS[s.chapter].allowed).toContain(s.rival);
    }
    for (const c of CARS) expect(K.PRICE[c.id]).toBeGreaterThanOrEqual(0);
  });
  it('nenhuma fase larga dentro de uma curva, e a pista continua do mesmo tamanho', () => {
    for (const s of K.STAGES.filter((x) => x.mode === 'circuito')) {
      const T = buildCircuit(s.track, s.part);
      expect(T.corners[0].start, s.id).toBeGreaterThan(60);
      expect(T.length).toBeCloseTo(buildCircuit(s.track).length, 5);
    }
  });
  it('no começo, quem freia cedo demais já vence; no fim, precisa melhorar o carro', () => {
    const at = (id) => K.STAGES.find((s) => s.id === id);
    expect(race(at('c1f1'), car('kwid'), 80)).toBe(1);
    expect(race(at('c2f2'), car('kwid'), 45)).toBeLessThanOrEqual(3);
    expect(race(at('c6f4'), car('cup'), 80)).toBe(4);
    expect(race(at('c6f4'), full('cup'), 45)).toBe(1);
  });
  it('o último capítulo dá para vencer com o carro completo', () => {
    for (const s of K.STAGES.filter((x) => x.chapter === 5 && x.mode === 'circuito')) expect(race(s, full('cup'), 30), s.id).toBe(1);
  });
  it('toda arrancada dá para vencer com o carro certo e completo', () => {
    for (const s of K.STAGES.filter((x) => x.mode === 'arrancada')) {
      const D = newDrag(s.rival, K.dragLevel(s), () => 0.5, full(s.rival));
      for (let n = 0; !D.over && n < 60 * 60; n++) {
        const me = D.me;
        me.gas = D.lights > 0 ? me.rpm < 0.69 : true;
        if (D.lights <= 0 && me.rpm > SHIFT_ZONE[0] + 0.02) me.shift = true;
        stepDrag(D);
      }
      expect(D.me.time, s.id).toBeLessThan(D.bot.time);
    }
  });
});

describe('campanha: progresso', () => {
  it('fazendo 2º lugar em tudo, dá para comprar o carro do próximo capítulo', () => {
    const S = K.freshSave(), buy = ['gol', 'onix', 'sandero', 'rally2', 'cup'];
    K.CHAPTERS.forEach((_, ch) => {
      expect(K.chapterOpen(S, ch)).toBe(true);
      for (const st of K.STAGES.filter((s) => s.chapter === ch)) { expect(K.blocked(S, st), st.id).toBe(''); K.award(S, st, 2); }
      if (buy[ch]) expect(K.buyCar(S, buy[ch]), buy[ch]).toBe(true);
    });
  });
  it('capítulo só abre com 4 fases passadas', () => {
    const S = K.freshSave();
    expect(K.chapterOpen(S, 1)).toBe(false);
    ['c1f1', 'c1f2', 'c1f3'].forEach((id) => { S.stars[id] = 1; });
    expect(K.chapterOpen(S, 1)).toBe(false);
    S.stars.c1f5 = 1;
    expect(K.chapterOpen(S, 1)).toBe(true);
  });
  it('prêmio inteiro só uma vez; repetir rende pouco, e a estrela nunca diminui', () => {
    const S = K.freshSave(), st = K.STAGES[0];
    expect(K.award(S, st, 3)).toBe(st.prize);
    const again = K.award(S, st, 3);
    expect(again).toBeGreaterThan(0);
    expect(again).toBeLessThan(st.prize * 0.3);
    K.award(S, st, 1);
    expect(S.stars[st.id]).toBe(3);
  });
  it('estrelas: pódio no circuito; na arrancada, vencer ou chegar perto', () => {
    const [c, , d] = K.STAGES;
    expect([1, 2, 3, 4].map((p) => K.starsFor(c, p))).toEqual([3, 2, 1, 0]);
    expect([K.starsFor(d, 1), K.starsFor(d, 2, 0.5), K.starsFor(d, 2, 3)]).toEqual([3, 1, 0]);
  });
  it('oficina e garagem não vendem fiado', () => {
    const S = K.freshSave();
    expect(K.buyUpgrade(S, 'motor')).toBe(false);
    expect(K.buyCar(S, 'gol')).toBe(false);
    expect(K.buyCar(S, 'fusca')).toBe(false);
    S.coins = 99999;
    for (let i = 0; i < 3; i++) expect(K.buyUpgrade(S, 'motor')).toBe(true);
    expect(K.buyUpgrade(S, 'motor')).toBe(false);
    expect(K.tunedCar(S, 'kwid').t100).toBeLessThan(car('kwid').t100);
    expect(K.tunedCar(K.freshSave(), 'kwid').brake100).toBe(car('kwid').brake100);
  });
  it('arquivo estranho não quebra nem dá vantagem impossível', () => {
    for (const bad of [null, 'x', 5, [], {}]) expect(K.cleanSave(bad)).toEqual(K.freshSave());
    const S = K.cleanSave({ coins: -5, cars: ['cup', '<img>'], car: 'stock', up: { cup: { motor: 99, freio: 'a' } }, stars: { c1f1: 7, zzz: 3 } });
    expect(S).toEqual({ coins: 0, cars: ['kwid', 'cup'], car: 'kwid', up: { cup: { motor: 3, freio: 0, pneu: 0 } }, stars: { c1f1: 3 } });
    expect(K.cleanSave(JSON.parse(JSON.stringify(S)))).toEqual(S);
  });
});

describe('continuar de onde parou', () => {
  const pass = (S, n, stars = 3) => { for (const s of STAGES.slice(0, n)) S.stars[s.id] = stars; return S; };
  it('jogo novo começa na fase 1; depois, na primeira não passada', () => {
    expect(resume(cleanSave({}))).toMatchObject({ kind: 'start', stage: STAGES[0] });
    expect(resume(pass(cleanSave({}), 3))).toMatchObject({ kind: 'continue', stage: STAGES[3] });
  });
  it('em qualquer ponto e com qualquer garagem, oferece uma fase que dá para correr', () => {
    for (let n = 0; n <= STAGES.length; n++) for (const c of CARS) {
      const S = pass(cleanSave({}), n, 1);
      S.cars = [...new Set([...S.cars, c.id])];
      const r = resume(S);
      expect(r.car, `${n} ${c.id}`).toBeTruthy();
      expect(blocked({ ...S, car: r.car }, r.stage)).toBe('');
      expect(r.kind === 'earn').toBe(r.need.length > 0);
    }
  });
  it('tudo passado: procura as 3 estrelas e, no fim, repete a última', () => {
    const S = pass(cleanSave({}), STAGES.length);
    S.cars = CARS.map((c) => c.id);
    expect(resume(S).kind).toBe('again');
    S.stars[STAGES[7].id] = 1;
    expect(resume(S)).toMatchObject({ kind: 'stars', stage: STAGES[7] });
  });
});
