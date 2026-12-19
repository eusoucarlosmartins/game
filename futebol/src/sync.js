// sync.js — o que viaja pela rede: o anfitrião manda um retrato enxuto da
// partida; o convidado aproxima suavemente o que mostra desse retrato.

import { FOOT } from './sim.js';

/** Estado enxuto para mandar pela rede. @param {import('./sim.js').Match} m */
export function snapshot(m) {
  const r = (/** @type {number} */ n) => Math.round(n * 100) / 100;
  return {
    t: r(m.t), o: m.owner, ph: m.phase, pt: r(m.phaseT), c: r(m.clock), s: m.score, w: m.winner, g: m.golden,
    b: [r(m.ball.x), r(m.ball.y), r(m.ball.vx), r(m.ball.vy), r(m.ball.fire)],
    p: m.players.map((p) => [r(p.x), r(p.y), r(p.a), r(p.v), r(p.power), r(p.dash), r(p.slow), r(p.fire), r(p.vine)]),
  };
}

/**
 * Convidado: aproxima suavemente o que está na tela do último estado recebido
 * (posições deslizam; placar, fase e relógio entram direto).
 * @param {import('./sim.js').Match} m @param {any} s @param {number} dt
 */
export function smooth(m, s, dt) {
  const k = 1 - Math.exp(-dt * 18);
  const lerp = (/** @type {number} */ a, /** @type {number} */ b) => a + (b - a) * k;
  const lerpA = (/** @type {number} */ a, /** @type {number} */ b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  m.t = s.t; m.phase = s.ph; m.phaseT = s.pt; m.clock = s.c; m.score = s.s; m.winner = s.w; m.golden = s.g;
  // bola: depois de um gol ou recomeço a diferença é grande: pula direto
  const jump = Math.hypot(m.ball.x - s.b[0], m.ball.y - s.b[1]) > 12;
  m.ball.x = jump ? s.b[0] : lerp(m.ball.x, s.b[0] + s.b[2] * 0.03);
  m.ball.y = jump ? s.b[1] : lerp(m.ball.y, s.b[1] + s.b[3] * 0.03);
  m.ball.vx = s.b[2]; m.ball.vy = s.b[3]; m.ball.fire = s.b[4];
  m.players.forEach((p, i) => {
    const q = s.p[i];
    const far = Math.hypot(p.x - q[0], p.y - q[1]) > 12;
    p.x = far ? q[0] : lerp(p.x, q[0]);
    p.y = far ? q[1] : lerp(p.y, q[1]);
    p.a = far ? q[2] : lerpA(p.a, q[2]);
    [p.v, p.power, p.dash, p.slow, p.fire, p.vine] = q.slice(3);
  });
  // bola no pé de alguém: desenha colada no pé (sem atraso entre jogador e bola)
  m.owner = s.o ?? -1;
  if (m.owner >= 0) {
    const p = m.players[/** @type {0 | 1} */ (m.owner)];
    m.ball.x = p.x + Math.cos(p.a) * FOOT;
    m.ball.y = p.y + Math.sin(p.a) * FOOT;
  }
}
