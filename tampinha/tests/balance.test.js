// Simulação de equilíbrio da campanha (jogador médio contra os rivais da fase).
import { it, expect } from 'vitest';
import { stage, upgradeEffects } from '../src/campaign.js';
import { newRace, flick, step, rng } from '../src/race.js';
import { cpuShot } from '../src/ai.js';
// jogador "criança média": erro de força 0,09 e de mira 0,13; melhorias de mira/calma diminuem o erro
function race(n, lvl, seed) {
  const st = stage(n);
  const up = upgradeEffects({ mira: lvl, calma: lvl, peso: lvl, aderencia: lvl, forca: lvl });
  const R = newRace(st.def, [{ name: 'eu', color: '#f00', emblem: '⭐', mass: up.mass, grip: up.grip, vmul: up.vmul }, ...st.rivals], seed);
  const r = rng(seed * 3 + 1);
  const me = { power: 0.09, aim: 0.13 * (1 - 0.08 * lvl * 2) };
  for (let k = 0; k < 400 && R.phase !== 'end'; k++) {
    const skill = R.turn === 0 ? me : st.skill;
    const s = cpuShot(R, skill, r, true);
    flick(R, s.angle, s.power, s.dev);
    for (let f = 0; f < 1500 && R.phase === 'moving'; f++) step(R, 1 / 60);
    if (st.kind === 'relogio' && R.caps[0].shots > st.maxShots) return { won: false, shots: R.caps[0].shots };
  }
  return { won: R.winner === 0, shots: R.caps[0].shots, par: st.par, outs: R.caps[0].outs };
}
// Com as melhorias que dá para comprar até cada fase, uma criança média
// deve ganhar boa parte das vezes, mas não sempre (nem fácil, nem impossível).
it('campanha equilibrada: nem fácil demais, nem impossível', () => {
  let total = 0;
  for (const [n, lvl] of [[1, 0], [12, 1], [26, 3], [40, 5]]) {
    const wins = [1, 2, 3, 4].map((s) => race(n, lvl, s * 13 + n)).filter((r) => r.won).length;
    expect(wins, `fase ${n}`).toBeGreaterThanOrEqual(1);
    total += wins;
  }
  expect(total).toBeGreaterThanOrEqual(6);
  expect(total).toBeLessThanOrEqual(15);
}, 300000);
