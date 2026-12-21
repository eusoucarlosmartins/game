// ai.js — o computador. Testa vários petelecos (direção e força) numa cópia
// da corrida e escolhe o que anda mais sem sair da pista e sem parar na
// beiradinha. Depois "erra" um pouco, conforme o nível.
import { simulate } from './race.js';
import { pointAt } from './track.js';

export const LEVELS = [
  { id: 'facil', name: 'Fácil', power: 0.12, aim: 0.16, look: 0.6 },
  { id: 'medio', name: 'Médio', power: 0.07, aim: 0.09, look: 0.8 },
  { id: 'dificil', name: 'Difícil', power: 0.035, aim: 0.045, look: 1 },
];

/**
 * Melhor peteleco para a tampinha da vez (sem erro).
 * @param {import('./race.js').Race} R @param {boolean} [quick] menos tentativas (mais rápido)
 * @returns {{ angle: number, power: number }}
 */
export function bestShot(R, quick = false) {
  const c = R.caps[R.turn];
  let best = { angle: 0, power: 0.3, score: -Infinity };
  // mira em pontos à frente na linha do meio, um pouco para cada lado
  for (const ahead of quick ? [4, 8, 12, 17] : [3, 5, 7, 9, 12, 15, 19]) {
    const p = pointAt(R.T, c.s + ahead);
    for (const side of quick ? [0] : [-0.35, 0, 0.35]) {
      const tx = p.x - Math.sin(p.a) * side * R.T.half, ty = p.y + Math.cos(p.a) * side * R.T.half;
      const angle = Math.atan2(ty - c.y, tx - c.x);
      for (const power of quick ? [0.3, 0.45, 0.6, 0.75, 0.9] : [0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95]) {
        const r = simulate(R, angle, power);
        // sair é muito ruim; parar perto da borda é arriscado no próximo
        const score = r.finished ? 1000 - power : r.out ? -50 : r.gain + Math.min(r.edge, 1.2) * 2;
        if (score > best.score) best = { angle, power, score };
      }
    }
  }
  return { angle: best.angle, power: best.power };
}

/**
 * Peteleco do computador com o erro do nível (força e mira).
 * @param {import('./race.js').Race} R @param {{ power: number, aim: number }} lvl @param {() => number} rnd @param {boolean} [quick]
 */
export function cpuShot(R, lvl, rnd, quick = false) {
  const b = bestShot(R, quick);
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  return { angle: b.angle, power: Math.max(0.05, Math.min(1, b.power + gauss() * lvl.power)), dev: gauss() * lvl.aim };
}
