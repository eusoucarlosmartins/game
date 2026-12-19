// ai.js — o adversário do computador. Vai para trás da bola (do lado do próprio
// gol), empurra em direção ao gol rival, chuta quando está de frente e usa o poder
// quando faz sentido. O nível controla a velocidade de reação e a pontaria.
import { FIELD, POWER_COOLDOWN } from './sim.js';

export const LEVELS = [
  { id: 'facil', name: 'Fácil', speed: 0.55, aim: 0.45, react: 0.35 },
  { id: 'medio', name: 'Médio', speed: 0.8, aim: 0.7, react: 0.2 },
  { id: 'dificil', name: 'Difícil', speed: 1, aim: 0.95, react: 0.08 },
];

/** Estado de cada robô (tempo de reação). */
const memory = new Map();

/**
 * Comando do robô para o lado `side`.
 * @param {import('./sim.js').Match} m @param {0 | 1} side @param {typeof LEVELS[number]} lvl @param {() => number} [rnd]
 * @returns {import('./sim.js').Input}
 */
export function aiInput(m, side, lvl, rnd = Math.random) {
  const me = m.players[side];
  const b = m.ball;
  const goalX = side === 0 ? FIELD.w + 2 : -2; // gol que ataca
  const ownX = side === 0 ? 0 : FIELD.w;
  const goalY = FIELD.h / 2;

  let mem = memory.get(me);
  if (!mem) memory.set(me, (mem = { tx: me.x, ty: me.y, wait: 0, charge: false }));
  mem.wait -= 1 / 60;
  if (mem.wait <= 0) {
    mem.wait = lvl.react;
    // direção da bola para o gol rival (mirando dentro da boca do gol)
    const aimY = Math.max(FIELD.goalTop + 3, Math.min(FIELD.goalBottom - 3, b.y));
    let gx = goalX - b.x, gy = aimY - b.y;
    const gd = Math.hypot(gx, gy) || 1;
    gx /= gd; gy /= gd;
    const rx = b.x - me.x, ry = b.y - me.y;
    const along = rx * gx + ry * gy; // >0: estou atrás da bola
    const side2 = Math.abs(rx * gy - ry * gx); // distância até a linha bola→gol
    let tx, ty;
    mem.charge = along > 0 && side2 < 2.6;
    if (mem.charge) {
      // alinhado: avança empurrando para o gol
      tx = b.x + gx * 6; ty = b.y + gy * 6;
    } else if (along > -1) {
      // atrás, mas desalinhado: vai para o ponto atrás da bola
      tx = b.x - gx * 5; ty = b.y - gy * 5;
    } else {
      // na frente da bola: contorna por fora, sem tocar nela
      const sx = -gy, sy = gx;
      const s = (me.x - b.x) * sx + (me.y - b.y) * sy >= 0 ? 1 : -1;
      tx = b.x - gx * 4 + sx * s * 7; ty = b.y - gy * 4 + sy * s * 7;
    }
    // bola perto do próprio gol e eu longe: corre para defender entre a bola e o gol
    const danger = Math.abs(b.x - ownX) < FIELD.w * 0.3 && Math.abs(me.x - ownX) > Math.abs(b.x - ownX);
    if (danger && !mem.charge) { tx = (ownX + b.x) / 2; ty = (FIELD.h / 2 + b.y) / 2; }
    const err = (1 - lvl.aim) * 5;
    mem.tx = Math.max(2, Math.min(FIELD.w - 2, tx + (rnd() - 0.5) * err));
    mem.ty = Math.max(2, Math.min(FIELD.h - 2, ty + (rnd() - 0.5) * err));
  }
  let dx = mem.tx - me.x, dy = mem.ty - me.y;
  let d = Math.hypot(dx, dy) || 1;
  // a outra bike está no caminho, logo à frente: desvia de lado
  const other = m.players[1 - side];
  const ox = other.x - me.x, oy = other.y - me.y;
  const od = Math.hypot(ox, oy);
  if (od < 8 && od < d && (ox * dx + oy * dy) / (od * d) > 0.75) {
    const turn = (ox * dy - oy * dx) > 0 ? 1 : -1; // contorna pelo lado mais livre
    dx += -dy / d * 6 * turn;
    dy += dx / d * 6 * turn;
    d = Math.hypot(dx, dy) || 1;
  }
  const mag = (mem.charge ? 1 : Math.min(1, d / 5)) * lvl.speed;
  // chuta quando a bola está na frente e o gol rival também
  const bx = b.x - me.x, by = b.y - me.y;
  const near = Math.hypot(bx, by) < 5.5;
  const heading = Math.atan2(goalY - me.y, goalX - me.x);
  const aimOk = Math.cos(me.a - heading) > 1 - lvl.aim * 0.6;
  const kick = near && aimOk && rnd() < 0.5 + lvl.aim * 0.4;
  // poder: quando carregado e a bola está perto (ou o rival está com ela)
  const foe = other;
  const foeNear = Math.hypot(foe.x - b.x, foe.y - b.y) < 6;
  const power = me.power >= POWER_COOLDOWN && rnd() < lvl.aim * 0.05 && (near || foeNear || me.creature === 'brotinho');
  return { x: (dx / d) * mag, y: (dy / d) * mag, kick, power };
}
