// ai.js — o adversário do computador, a pé.
// Sem a bola: corre até ela (ou fica entre a bola e o próprio gol, se o rival
// está com ela). Com a bola: conduz para o gol desviando do rival e chuta
// quando está perto e de frente. O nível controla velocidade, reação e pontaria.
import { FIELD, POWER_COOLDOWN, FOOT } from './sim.js';

export const LEVELS = [
  { id: 'facil', name: 'Fácil', speed: 0.6, aim: 0.45, react: 0.3, shoot: 24 },
  { id: 'medio', name: 'Médio', speed: 0.8, aim: 0.7, react: 0.18, shoot: 32 },
  { id: 'dificil', name: 'Difícil', speed: 0.97, aim: 0.95, react: 0.08, shoot: 38 },
];

/** Estado de cada robô (tempo de reação). */
const memory = new WeakMap();

/**
 * Comando do robô para o lado `side`.
 * @param {import('./sim.js').Match} m @param {0 | 1} side @param {typeof LEVELS[number]} lvl @param {() => number} [rnd]
 * @returns {import('./sim.js').Input}
 */
export function aiInput(m, side, lvl, rnd = Math.random) {
  const me = m.players[side];
  const foe = m.players[1 - side];
  const b = m.ball;
  const dirX = side === 0 ? 1 : -1; // para onde ataca
  const goalX = side === 0 ? FIELD.w : 0;
  const ownX = side === 0 ? 0 : FIELD.w;

  let mem = memory.get(me);
  if (!mem) memory.set(me, (mem = { tx: me.x, ty: me.y, wait: 0, kick: false, aimY: FIELD.h / 2 }));
  mem.wait -= 1 / 60;
  if (mem.wait <= 0) {
    mem.wait = lvl.react * (0.6 + rnd() * 0.8);
    mem.kick = false;
    if (m.owner === side) {
      // conduz: mira num canto do gol, longe de onde o rival está
      if (Math.abs(goalX - me.x) > 30) mem.aimY = foe.y > FIELD.h / 2 ? FIELD.goalTop + 3 : FIELD.goalBottom - 3;
      const tx = goalX;
      let ty = mem.aimY;
      // rival no caminho: contorna por fora
      const ahead = (foe.x - me.x) * dirX;
      if (ahead > 0 && ahead < 14 && Math.abs(foe.y - me.y) < 7) ty = me.y + (foe.y > me.y ? -14 : 14);
      mem.tx = tx; mem.ty = Math.max(4, Math.min(FIELD.h - 4, ty));
      const dist = Math.hypot(goalX - b.x, FIELD.h / 2 - b.y);
      const facing = Math.cos(me.a) * dirX;
      const pressed = Math.hypot(foe.x - b.x, foe.y - b.y) < 7;
      if (dist < lvl.shoot && facing > 0.55) mem.kick = true;
      else if (pressed && dist < lvl.shoot + 14 && facing > 0.7) mem.kick = true;
    } else if (m.owner === 1 - side) {
      // rival com a bola: chega pela frente dele (lado do meu gol) para roubar
      const toOwn = Math.atan2(FIELD.h / 2 - foe.y, ownX - foe.x);
      const far = Math.hypot(foe.x - me.x, foe.y - me.y) > 12;
      const off = far ? 9 : 1;
      mem.tx = b.x + Math.cos(toOwn) * off * 0.5;
      mem.ty = b.y + Math.sin(toOwn) * off * 0.5;
      if (far) { mem.tx = b.x + Math.cos(toOwn) * off; mem.ty = b.y + Math.sin(toOwn) * off; }
    } else {
      // bola solta: vai nela, antecipando para onde ela rola
      const lead = Math.min(0.6, Math.hypot(b.x - me.x, b.y - me.y) / 40);
      mem.tx = b.x + b.vx * lead;
      mem.ty = b.y + b.vy * lead;
    }
    // pontaria imperfeita
    const err = (1 - lvl.aim) * 6;
    mem.tx += (rnd() - 0.5) * err;
    mem.ty += (rnd() - 0.5) * err;
  }
  let x = mem.tx - me.x, y = mem.ty - me.y;
  const d = Math.hypot(x, y) || 1;
  const slowDown = m.owner === side ? 1 : Math.min(1, d / 3);
  x = (x / d) * lvl.speed * slowDown;
  y = (y / d) * lvl.speed * slowDown;
  let kick = mem.kick;
  if (kick) {
    // chuta mirando no canto escolhido
    const ax = goalX - b.x, ay = mem.aimY - b.y, al = Math.hypot(ax, ay) || 1;
    x = ax / al; y = ay / al;
    mem.kick = false;
  }
  // bola solta perto e de frente para o gol: chute de primeira
  if (m.owner === -1 && Math.hypot(b.x - me.x, b.y - me.y) < FOOT + 1 && Math.abs(goalX - b.x) < lvl.shoot * 0.7 && (goalX - b.x) * dirX > 0 && rnd() < 0.3) kick = true;
  // poderes
  let power = false;
  if (me.power >= POWER_COOLDOWN && rnd() < 0.05) {
    const dGoal = Math.abs(goalX - me.x);
    const dFoe = Math.hypot(foe.x - me.x, foe.y - me.y);
    const dBall = Math.hypot(b.x - me.x, b.y - me.y);
    // arrancada: dispara com a bola rumo ao gol, ou para chegar antes numa bola solta
    if (me.creature === 'faisca') power = (m.owner === side && dGoal < 60 && dGoal > 18) || (m.owner !== side && dBall > 14);
    else if (me.creature === 'gotinha') power = m.owner === 1 - side && dFoe < 16;
    else if (me.creature === 'brasinha') power = m.owner === side && dGoal < 45;
    else power = m.owner !== side && dBall > 9 && dBall < 28;
  }
  return { x, y, kick, power };
}
