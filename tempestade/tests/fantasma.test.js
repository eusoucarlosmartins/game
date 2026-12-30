import { describe, it, expect, beforeEach } from 'vitest';
import * as W from '../src/world.js';
import { DT, newGame, step, pilot } from '../src/sim.js';
import { stage, REGIONS, COUNT } from '../src/courses.js';
import { recorder, keep, load, where, gapAt, check, clear } from '../src/ghost.js';

const race = (/** @type {number} */ skill) => { const S = stage(0); W.loadCourse(S.course); const R = newGame('facil', { rules: S.rules }), T = recorder(), at = []; for (let i = 0; i < 300 / DT && R.phase !== 'chegou'; i++) { step(R, pilot(R, skill)); R.events = []; if (R.phase === 'corre') T.note(R); if (i % 300 === 0 && R.time > 1) at.push([R.time, R.t.s, R.t.off]); } return { R, T, at }; };
describe('fantasma', () => {
  beforeEach(() => localStorage.clear());
  it('limpar tira só os fantasmas', () => { keep('a', 5, [0, 0, 0, 1, 1, 1]); localStorage.setItem('outro', '1'); clear(); expect(load('a')).toBeNull(); expect(localStorage.getItem('outro')).toBe('1'); });
  it('repete a corrida no lugar e na hora certos', () => { const { R, T, at } = race(0.9); expect(keep('1-1', R.time, T.p)).toBe(true); const g = load('1-1'); expect(g).toBeTruthy(); for (const [t, s, off] of at.slice(0, -1)) { const p = where(g, t); expect(Math.abs(p.s - s)).toBeLessThan(3); expect(Math.abs(p.off - off)).toBeLessThan(1.2); expect(Math.abs(gapAt(g, s, t))).toBeLessThan(0.4); } expect(where(g, 9999)).toBeNull(); expect(JSON.stringify(g).length).toBeLessThan(12000); });
  it('só troca por uma corrida mais rápida', () => { const p = [0, 0, 0, 100, 0, 0]; expect(keep('a', 50, p)).toBe(true); expect(keep('a', 60, p)).toBe(false); expect(keep('a', 40, p)).toBe(true); expect(load('a').time).toBe(40); });
  it('arquivo estranho é ignorado', () => { for (const x of [null, 1, {}, { time: 5, p: 'x' }, { time: 5, p: [1, 2] }, { time: 5, p: [1, 2, 3, 4, 5, 'a'] }, { time: -1, p: [1, 2, 3, 4, 5, 6] }]) expect(check(x)).toBeNull(); localStorage.setItem('tempestade-fantasma:z', '{'); expect(load('z')).toBeNull(); });
});
describe('missões', () => {
  it('a carga é a que o nome da fase promete', () => { for (const [name, cargo] of [['Ovos frescos', 'Ovos'], ['Porcelana', 'Porcelana'], ['Bigorna', 'Bigorna'], ['Vela acesa', 'Velas'], ['Relógio antigo', 'Relógio'], ['Gerador', 'Gerador'], ['Copo de vidro', 'Vidros']]) for (const forte of [false, true]) { const S = Array.from({ length: COUNT }, (_, n) => stage(n, forte)).find((s) => s.title === name); expect(S.course.jobs.map((j) => j.name), name).toContain(cargo); expect(new Set(S.course.jobs.map((j) => j.id)).size).toBe(S.course.jobs.length); } });
  it('cada região tem a sua ordem, sem repetir a anterior nem perder nome', () => {
    const orders = REGIONS.map((_, r) => Array.from({ length: 10 }, (_2, i) => stage(r * 10 + i).mission).join());
    for (let r = 1; r < 8; r++) expect(orders[r]).not.toBe(orders[r - 1]);
    for (const R of REGIONS) expect(new Set(R.names).size).toBe(10);
    for (let n = 0; n < COUNT; n++) { const S = stage(n); if (/vidro|Ovos|Relógio|Porcelana|lâmpadas|Vela|soprado/.test(S.title)) expect(S.mission, S.title).toBe('fragil'); if (/Bigorna|Motor de navio|Âncora|Gerador/.test(S.title)) expect(S.mission, S.title).toBe('pesada'); }
  });
});
