import { describe, it, expect } from 'vitest';
import { LOOKS, cleanLook, noiseMap, normalMap, lakes, forest, clearance, autoQuality } from '../src/looks.js';
import { CIRCUITS, buildCircuit, buildStrip } from '../src/track.js';

describe('cenários', () => {
  it('cenário desconhecido vira fim de tarde', () => {
    expect(cleanLook('neve')).toBe('neve');
    expect(cleanLook('toString')).toBe('tarde');
    expect(Object.keys(LOOKS)).toHaveLength(3);
  });
  it('ruído fica entre 0 e 1 e emenda nas bordas', () => {
    const n = 64, h = noiseMap(n, 4, 3, 5);
    expect(Math.min(...h)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...h)).toBeLessThanOrEqual(1);
    let seam = 0, inside = 0;
    for (let y = 0; y < n; y++) { seam = Math.max(seam, Math.abs(h[y * n] - h[y * n + n - 1])); for (let x = 1; x < n; x++) inside = Math.max(inside, Math.abs(h[y * n + x] - h[y * n + x - 1])); }
    expect(seam).toBeLessThanOrEqual(inside * 1.2);
    expect([...normalMap(new Float32Array(16), 4, 3).slice(0, 3)]).toEqual([128, 128, 255]);
  });
  it('nenhum lago ou árvore invade a pista, e todo circuito tem lago', () => {
    for (const c of CIRCUITS) {
      const T = buildCircuit(c.id), w = lakes(T, 26, 3), f = forest(T, w, 26);
      expect(w.length, c.id).toBeGreaterThan(0);
      for (const l of w) expect(clearance(T, l.x, l.y)).toBeGreaterThan(26 + 13);
      for (const t of f) expect(clearance(T, t.x, t.y)).toBeGreaterThan(14);
      expect(f.length).toBeGreaterThan(200);
    }
    expect(forest(buildStrip(700), [], 26).length).toBeGreaterThan(20);
  });
});

describe('qualidade automática', () => {
  const run = (a, dt, n = 400) => { for (let i = 0; i < n; i++) a.frame(typeof dt === 'function' ? dt(a.level) : dt); return a.level; };
  it('aparelho rápido fica na completa', () => expect(run(autoQuality(2), 1 / 60)).toBe(2));
  it('aparelho lento baixa até ficar fluido', () => {
    expect(run(autoQuality(2), (q) => [1 / 60, 1 / 28, 1 / 18][q])).toBe(0);
    expect(run(autoQuality(2), (q) => [1 / 60, 1 / 55, 1 / 22][q])).toBe(1);
  });
  it('aparelho muito lento nunca volta a subir', () => expect(run(autoQuality(2), 0.1, 900)).toBe(0));
  it('economia de bateria (30 por segundo travado) não tira os efeitos', () => expect(run(autoQuality(2), 1 / 30)).toBe(2));
  it('aba parada não conta', () => expect(run(autoQuality(2), 5)).toBe(2));
});
