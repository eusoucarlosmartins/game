// sim.js — a partida (sem tela): bicicletas, bola, gols, chutes e poderes.
// Campo de FIELD.w × FIELD.h unidades, visto de cima. O lado 0 começa à esquerda
// e ataca o gol da direita; o lado 1, o contrário.

export const FIELD = { w: 100, h: 60, goalTop: 22, goalBottom: 38, goalDepth: 5 };
export const RULES = { goalsToWin: 5, matchTime: 150, kickoffDelay: 1.6, goalPause: 2.2 };
const BIKE = { r: 2.6, maxSpeed: 23, accel: 40, brake: 30, turn: 4.2 };
const BALL = { r: 1.5, drag: 0.55, bounce: 0.82 };
const KICK = { reach: 5.2, speed: 46, cooldown: 0.35 };
export const POWER_COOLDOWN = 7;

/**
 * @typedef {{ x: number, y: number, kick?: boolean, power?: boolean }} Input
 * @typedef {{ side: 0 | 1, creature: import('./creatures.js').CreatureId, name: string,
 *   x: number, y: number, a: number, v: number, kickCd: number, power: number,
 *   dash: number, slow: number, fire: number, vine: number }} Player
 * @typedef {{ t: number, phase: 'kickoff' | 'play' | 'goal' | 'end', phaseT: number, clock: number,
 *   score: [number, number], players: [Player, Player], ball: { x: number, y: number, vx: number, vy: number, fire: number },
 *   lastGoal: 0 | 1 | -1, winner: 0 | 1 | -1, golden: boolean, events: { e: string, side?: number, x?: number, y?: number }[] }} Match
 */

/** @param {0 | 1} side @param {import('./creatures.js').CreatureId} creature @param {string} name @returns {Player} */
function newPlayer(side, creature, name) {
  return { side, creature, name, x: 0, y: 0, a: 0, v: 0, kickCd: 0, power: POWER_COOLDOWN * 0.5, dash: 0, slow: 0, fire: 0, vine: 0 };
}

/** @param {{ creature: any, name: string }} p0 @param {{ creature: any, name: string }} p1 @returns {Match} */
export function newMatch(p0, p1) {
  const m = /** @type {Match} */ ({
    t: 0, phase: 'kickoff', phaseT: RULES.kickoffDelay, clock: RULES.matchTime,
    score: [0, 0], players: [newPlayer(0, p0.creature, p0.name), newPlayer(1, p1.creature, p1.name)],
    ball: { x: 0, y: 0, vx: 0, vy: 0, fire: 0 }, lastGoal: -1, winner: -1, golden: false, events: [],
  });
  resetPositions(m);
  return m;
}

/** Bola no meio, cada um no seu campo. @param {Match} m */
export function resetPositions(m) {
  const [a, b] = m.players;
  Object.assign(a, { x: FIELD.w * 0.25, y: FIELD.h / 2, a: 0, v: 0, dash: 0, slow: 0, vine: 0 });
  Object.assign(b, { x: FIELD.w * 0.75, y: FIELD.h / 2, a: Math.PI, v: 0, dash: 0, slow: 0, vine: 0 });
  Object.assign(m.ball, { x: FIELD.w / 2, y: FIELD.h / 2, vx: 0, vy: 0, fire: 0 });
}

export const CORNER = 9; // raio dos cantos arredondados (a bola não fica presa no canto)

/**
 * Mantém um corpo de raio r dentro dos cantos arredondados. Devolve a normal
 * (para dentro do campo) se encostou na curva, senão null.
 * @param {{x:number,y:number}} o @param {number} r
 */
function roundCorner(o, r) {
  const cx = o.x < CORNER ? CORNER : o.x > FIELD.w - CORNER ? FIELD.w - CORNER : null;
  const cy = o.y < CORNER ? CORNER : o.y > FIELD.h - CORNER ? FIELD.h - CORNER : null;
  if (cx === null || cy === null) return null;
  const dx = o.x - cx, dy = o.y - cy;
  const d = Math.hypot(dx, dy);
  const max = CORNER - r;
  if (d <= max || d < 0.001) return null;
  o.x = cx + (dx / d) * max;
  o.y = cy + (dy / d) * max;
  return { nx: -dx / d, ny: -dy / d };
}

/** @param {number} a */
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** @param {Player} p @param {Input} inp @param {number} dt */
function ride(p, inp, dt) {
  const mag = Math.min(1, Math.hypot(inp.x, inp.y));
  const slow = p.slow > 0;
  if (mag > 0.15) {
    // o joystick aponta para onde a bike quer ir: ela vira até lá e pedala
    const want = Math.atan2(inp.y, inp.x);
    const diff = wrap(want - p.a);
    const turn = BIKE.turn * (slow ? 0.45 : 1) * dt;
    p.a = wrap(p.a + Math.max(-turn, Math.min(turn, diff)));
    // pedala menos se estiver virando muito (dá para dar meia-volta)
    const along = Math.max(0.25, Math.cos(diff));
    p.v += BIKE.accel * mag * along * dt;
  } else {
    p.v -= BIKE.brake * dt;
  }
  const max = p.dash > 0 ? BIKE.maxSpeed * 2 : slow ? BIKE.maxSpeed * 0.45 : BIKE.maxSpeed;
  if (p.dash > 0) p.v = max;
  p.v = Math.max(0, Math.min(max, p.v));
  p.x += Math.cos(p.a) * p.v * dt;
  p.y += Math.sin(p.a) * p.v * dt;
  // a bike não entra no gol nem sai do campo
  const r = BIKE.r;
  if (p.x < r) { p.x = r; p.v *= 0.5; }
  if (p.x > FIELD.w - r) { p.x = FIELD.w - r; p.v *= 0.5; }
  if (p.y < r) { p.y = r; p.v *= 0.5; }
  if (p.y > FIELD.h - r) { p.y = FIELD.h - r; p.v *= 0.5; }
  if (roundCorner(p, r)) p.v *= 0.7;
}

/**
 * Mira assistida (para crianças): se o chute vai na direção do gol rival mas
 * passaria por fora da trave, corrige só o suficiente para entrar no canto
 * mais próximo. Chute que já vai entrar não é mexido (não manda no goleiro).
 * @param {Player} p @param {{x:number,y:number}} b
 */
export function kickAim(p, b) {
  const gx = p.side === 0 ? FIELD.w : 0;
  const dx = gx - b.x;
  const dist = Math.abs(dx);
  const cos = Math.cos(p.a);
  if (dist > 45 || cos * Math.sign(dx) < 0.45) return p.a; // longe ou de costas
  const yAt = b.y + Math.tan(p.a) * dx; // onde cruzaria a linha do gol
  const lo = FIELD.goalTop + 2.5, hi = FIELD.goalBottom - 2.5;
  if (yAt >= lo && yAt <= hi) return p.a;
  const target = Math.atan2((yAt < lo ? lo : hi) - b.y, dx);
  const diff = Math.atan2(Math.sin(target - p.a), Math.cos(target - p.a));
  const pull = Math.min(Math.abs(diff), 0.35 * (1 - dist / 45)); // no máximo ~20°
  return p.a + Math.sign(diff) * pull;
}

/** @param {Match} m @param {Player} p @param {Input} inp */
function act(m, p, inp) {
  const b = m.ball;
  const foe = m.players[1 - p.side];
  if (inp.kick && p.kickCd <= 0) {
    const fx = p.x + Math.cos(p.a) * BIKE.r, fy = p.y + Math.sin(p.a) * BIKE.r;
    if (Math.hypot(b.x - fx, b.y - fy) < KICK.reach) {
      const fire = p.fire > 0;
      const sp = fire ? KICK.speed * 1.6 : KICK.speed;
      const dir = kickAim(p, b);
      b.vx = Math.cos(dir) * sp + p.v * Math.cos(dir) * 0.3;
      b.vy = Math.sin(dir) * sp + p.v * Math.sin(dir) * 0.3;
      if (fire) { b.fire = 1.2; p.fire = 0; }
      m.events.push({ e: fire ? 'firekick' : 'kick', side: p.side, x: b.x, y: b.y });
    }
    p.kickCd = KICK.cooldown;
  }
  if (inp.power && p.power >= POWER_COOLDOWN) {
    p.power = 0;
    m.events.push({ e: 'power', side: p.side, x: p.x, y: p.y });
    if (p.creature === 'faisca') p.dash = 0.6;
    else if (p.creature === 'gotinha') foe.slow = 2.2;
    else if (p.creature === 'brasinha') p.fire = 4;
    else if (p.creature === 'brotinho') {
      p.vine = 0.5;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < 32 && d > 0.1) {
        b.vx = ((p.x - b.x) / d) * 34;
        b.vy = ((p.y - b.y) / d) * 34;
      }
    }
  }
}

/** Bike encosta na bola: empurra (conduzir). @param {Match} m @param {Player} p */
function touch(m, p) {
  const b = m.ball;
  const dx = b.x - p.x, dy = b.y - p.y;
  const d = Math.hypot(dx, dy);
  const min = BIKE.r + BALL.r;
  if (d >= min || d < 0.001) return;
  const nx = dx / d, ny = dy / d;
  b.x = p.x + nx * min;
  b.y = p.y + ny * min;
  // a bola sai na direção do empurrão, um pouco mais rápido que a bike
  const push = Math.max(p.v * 1.15, 6);
  const rel = b.vx * nx + b.vy * ny;
  if (rel < push) {
    b.vx += nx * (push - rel);
    b.vy += ny * (push - rel);
  }
}

/** Uma bike encosta na outra: separa as duas. @param {Player} a @param {Player} b */
function bump(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = BIKE.r * 2;
  if (d >= min || d < 0.001) return;
  const push = (min - d) / 2;
  a.x -= (dx / d) * push; a.y -= (dy / d) * push;
  b.x += (dx / d) * push; b.y += (dy / d) * push;
  a.v *= 0.7; b.v *= 0.7;
}

/** @param {Match} m @param {number} dt */
function moveBall(m, dt) {
  const b = m.ball;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const k = Math.exp(-BALL.drag * dt);
  b.vx *= k;
  b.vy *= k;
  if (b.fire > 0) b.fire -= dt;
  const inMouth = b.y > FIELD.goalTop && b.y < FIELD.goalBottom;
  if (b.y < BALL.r) { b.y = BALL.r; b.vy = Math.abs(b.vy) * BALL.bounce; m.events.push({ e: 'wall' }); }
  if (b.y > FIELD.h - BALL.r) { b.y = FIELD.h - BALL.r; b.vy = -Math.abs(b.vy) * BALL.bounce; m.events.push({ e: 'wall' }); }
  if (!inMouth) {
    if (b.x < BALL.r) { b.x = BALL.r; b.vx = Math.abs(b.vx) * BALL.bounce; m.events.push({ e: 'wall' }); }
    if (b.x > FIELD.w - BALL.r) { b.x = FIELD.w - BALL.r; b.vx = -Math.abs(b.vx) * BALL.bounce; m.events.push({ e: 'wall' }); }
  }
  const n = roundCorner(b, BALL.r);
  if (n) {
    // rebate na curva do canto e ainda ganha um empurrãozinho para o campo
    const vn = b.vx * n.nx + b.vy * n.ny;
    if (vn < 0) { b.vx -= (1 + BALL.bounce) * vn * n.nx; b.vy -= (1 + BALL.bounce) * vn * n.ny; }
    b.vx += n.nx * 6;
    b.vy += n.ny * 6;
    m.events.push({ e: 'wall' });
  }
  // gol: a bola passou inteira da linha
  if (b.x < -BALL.r) return 1; // gol do lado 1 (atacava a esquerda)
  if (b.x > FIELD.w + BALL.r) return 0;
  return -1;
}

/**
 * Avança a partida. `inputs[i]` é o comando do jogador do lado i.
 * @param {Match} m @param {[Input, Input]} inputs @param {number} dt
 */
export function step(m, inputs, dt) {
  m.t += dt;
  if (m.phase === 'end') return;
  if (m.phase === 'goal') {
    m.phaseT -= dt;
    moveBall(m, dt);
    if (m.phaseT <= 0) {
      if (m.winner >= 0) { m.phase = 'end'; m.events.push({ e: 'end', side: m.winner }); return; }
      resetPositions(m);
      m.phase = 'kickoff';
      m.phaseT = RULES.kickoffDelay;
    }
    return;
  }
  if (m.phase === 'kickoff') {
    m.phaseT -= dt;
    if (m.phaseT <= 0) { m.phase = 'play'; m.events.push({ e: 'whistle' }); }
    return;
  }
  m.clock = Math.max(0, m.clock - dt);
  for (const p of m.players) {
    p.kickCd = Math.max(0, p.kickCd - dt);
    p.power = Math.min(POWER_COOLDOWN, p.power + dt);
    p.dash = Math.max(0, p.dash - dt);
    p.slow = Math.max(0, p.slow - dt);
    p.fire = Math.max(0, p.fire - dt);
    p.vine = Math.max(0, p.vine - dt);
  }
  for (const p of m.players) ride(p, inputs[p.side] || { x: 0, y: 0 }, dt);
  bump(m.players[0], m.players[1]);
  for (const p of m.players) act(m, p, inputs[p.side] || { x: 0, y: 0 });
  for (const p of m.players) touch(m, p);
  const result = moveBall(m, dt);
  if (result >= 0) {
    const scorer = /** @type {0 | 1} */ (result);
    m.score[scorer]++;
    m.lastGoal = /** @type {0 | 1} */ (scorer);
    m.events.push({ e: 'goal', side: scorer });
    // 5 gols, ou o gol de ouro depois do tempo, encerram a partida
    if (m.score[scorer] >= RULES.goalsToWin || m.clock <= 0) m.winner = /** @type {0 | 1} */ (scorer);
    m.phase = 'goal';
    m.phaseT = RULES.goalPause;
    return;
  }
  if (m.clock <= 0) {
    // tempo acabou: ganha quem estiver na frente; empate vai para o gol de ouro
    if (m.score[0] !== m.score[1]) {
      m.winner = m.score[0] > m.score[1] ? 0 : 1;
      m.phase = 'end';
      m.events.push({ e: 'end', side: m.winner });
    } else if (!m.golden) {
      m.golden = true;
      m.events.push({ e: 'golden' });
    }
  }
}

