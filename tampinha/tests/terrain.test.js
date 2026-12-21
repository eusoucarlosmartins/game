import { describe, it, expect } from 'vitest';
import { TRACKS, SURFACES } from '../src/tracks.js';
import { buildTrack, surfaceAt, gradeAt, nearest, nearestNear, pointAt } from '../src/track.js';
import { newRace, flick, step } from '../src/race.js';

/** Pista reta e comprida (um oval bem largo) para medir distâncias. */
const oval = (extra = {}) => /** @type {any} */ ({ ...TRACKS[0], points: [[60, 0], [120, 0], [180, 0], [240, 0], [270, 40], [240, 80], [0, 80], [-30, 40], [0, 0]], width: 6, patches: [], stones: [], ...extra });
const one = [{ name: 'a', color: '#f00', emblem: '⭐' }];
/** Peteleco reto pela pista; devolve quanto andou na volta. */
function run(def, power = 0.7) {
  const R = newRace(def, one);
  const c = R.caps[0];
  const p0 = c.progress;
  flick(R, pointAt(R.T, c.s + 1).a, power);
  for (let k = 0; k < 1500 && R.phase === 'moving'; k++) step(R, 1 / 60);
  return { gain: c.progress - p0, R };
}

describe('pisos novos', () => {
  it('neve escorrega mais que asfalto; areia atola mais que barro', () => {
    const d = (surface) => run(oval({ surface }), 0.5).gain;
    expect(d('neve')).toBeGreaterThan(d('asfalto'));
    expect(d('barro')).toBeGreaterThan(d('areia'));
    expect(d('cascalho')).toBeLessThan(d('barro'));
    expect(SURFACES.areia.wobble).toBeGreaterThan(SURFACES.barro.wobble);
  });
  it('trechos misturados: o piso muda ao longo da pista', () => {
    const def = oval({ segments: [{ from: 0.1, to: 0.3, surface: 'areia' }, { from: 0.9, to: 0.05, surface: 'neve' }] });
    const T = buildTrack(def);
    const at = (f) => { const p = pointAt(T, f * T.length); return surfaceAt(T, p.x, p.y).name; };
    expect(at(0.2)).toBe('Areia');
    expect(at(0.5)).toBe('Asfalto');
    expect(at(0.95)).toBe('Neve');
    expect(at(0.02)).toBe('Neve'); // trecho que passa pela largada
    // atravessar a areia anda menos que no asfalto puro
    expect(run(oval({ segments: [{ from: 0, to: 0.4, surface: 'areia' }] })).gain).toBeLessThan(run(oval()).gain);
  });
});

describe('relevo', () => {
  it('subida freia, descida empurra', () => {
    const flat = run(oval()).gain;
    const up = run(oval({ slopes: [{ from: 0, to: 0.5, grade: 3 }] })).gain;
    const down = run(oval({ slopes: [{ from: 0, to: 0.5, grade: -1.5 }] })).gain;
    expect(up).toBeLessThan(flat * 0.8);
    expect(down).toBeGreaterThan(flat * 1.15);
    const T = buildTrack(oval({ slopes: [{ from: 0.2, to: 0.3, grade: 2 }] }));
    expect(gradeAt(T, 0.25 * T.length)).toBe(2);
    expect(gradeAt(T, 0.5 * T.length)).toBe(0);
  });
  it('subida forte demais: a tampinha lenta escorrega de volta', () => {
    const r = run(oval({ slopes: [{ from: 0, to: 0.3, grade: 9 }] }), 0.3);
    expect(r.gain).toBeLessThan(2);
  });
  it('salto: rápido decola, voa sem frear e vai mais longe; devagar não decola', () => {
    const jump = oval({ jumps: [{ at: 0.01 }] });
    const fast = run(jump, 0.8);
    expect(fast.R.events.some((e) => e.e === 'jump')).toBe(true);
    expect(fast.R.events.some((e) => e.e === 'land')).toBe(true);
    expect(fast.gain).toBeGreaterThan(run(oval(), 0.8).gain);
    const slow = run(jump, 0.2);
    expect(slow.R.events.some((e) => e.e === 'jump')).toBe(false);
  });
  it('no ar não bate em ninguém e não conta como fora da pista', () => {
    const def = oval({ jumps: [{ at: 0.01 }] });
    const R = newRace(def, [...one, { name: 'b', color: '#00f', emblem: '⚽' }]);
    const [a, b] = R.caps;
    const p = pointAt(R.T, a.s + 7);
    Object.assign(b, { x: p.x, y: p.y });
    flick(R, pointAt(R.T, a.s + 1).a, 0.9);
    let flyingHit = false;
    for (let k = 0; k < 1500 && R.phase === 'moving'; k++) {
      const flying = a.air > 0;
      R.events.length = 0;
      step(R, 1 / 60);
      if (flying && a.air > 0 && R.events.some((e) => e.e === 'hit')) flyingHit = true;
    }
    expect(flyingHit).toBe(false);
  });
});

describe('busca rápida do ponto mais perto', () => {
  it('dá o mesmo resultado que procurar na pista toda', () => {
    for (const def of TRACKS) {
      const T = buildTrack(def);
      let hint = 0;
      for (let s = 0; s < T.length; s += 1.3) {
        const p = pointAt(T, s);
        const x = p.x + Math.sin(s) * T.half * 0.8, y = p.y + Math.cos(s) * T.half * 0.8;
        const a = nearest(T, x, y), b = nearestNear(T, x, y, hint);
        expect(b.dist).toBeCloseTo(a.dist, 5);
        hint = b.i;
      }
    }
  });
});
