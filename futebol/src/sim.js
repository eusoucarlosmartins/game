// sim.js — a partida (sem tela): jogadores a pé, bola colada no pé, gols,
// chutes e poderes.
// Campo de FIELD.w × FIELD.h unidades, visto de cima. O lado 0 começa à esquerda
// e ataca o gol da direita; o lado 1, o contrário.

export const FIELD = { w: 100, h: 60, goalTop: 22, goalBottom: 38, goalDepth: 5 };
export const RULES = { goalsToWin: 5, matchTime: 150, kickoffDelay: 1.6, goalPause: 2.2 };
// O jogador anda para onde o joystick aponta (sem inércia de bicicleta) e gira
// rápido: com a bola no pé, dá para girar 180° ou 360° levando a bola junto.
const RUN = { r: 2.4, maxSpeed: 21, carry: 0.88, accel: 120, turn: 13 };
/** Distância do centro do jogador até a bola quando ela está no pé. */
export const FOOT = 2.4 + 1.5 + 0.3;
const GRAB = { reach: 4.9, steal: 4.6, keep: 0.55, lock: 0.35 };
const BALL = { r: 1.5, drag: 0.55, bounce: 0.82 };
const KICK = { reach: 5.6, speed: 50, cooldown: 0.3 };
export const POWER_COOLDOWN = 7;

/**
 * @typedef {{ x: number, y: number, kick?: boolean, power?: boolean }} Input
 * @typedef {{ side: 0 | 1, creature: import('./creatures.js').CreatureId, name: string,
 *   x: number, y: number, a: number, v: number, vx: number, vy: number, kickCd: number, power: number,
 *   dash: number, slow: number, fire: number, vine: number, noGrab: number, grabT: number }} Player
 * @typedef {{ t: number, phase: 'kickoff' | 'play' | 'goal' | 'end', phaseT: number, clock: number,
 *   score: [number, number], players: [Player, Player], ball: { x: number, y: number, vx: number, vy: number, fire: number },
 *   owner: 0 | 1 | -1, lastGoal: 0 | 1 | -1, winner: 0 | 1 | -1, golden: boolean, events: { e: string, side?: number, x?: number, y?: number }[] }} Match
 */

/** @param {0 | 1} side @param {import('./creatures.js').CreatureId} creature @param {string} name @returns {Player} */
function newPlayer(side, creature, name) {
  return { side, creature, name, x: 0, y: 0, a: 0, v: 0, vx: 0, vy: 0, kickCd: 0, power: POWER_COOLDOWN * 0.5, dash: 0, slow: 0, fire: 0, vine: 0, noGrab: 0, grabT: 0 };
}

/** @param {{ creature: any, name: string }} p0 @param {{ creature: any, name: string }} p1 @returns {Match} */
export function newMatch(p0, p1) {
  const m = /** @type {Match} */ ({
    t: 0, phase: 'kickoff', phaseT: RULES.kickoffDelay, clock: RULES.matchTime,
    score: [0, 0], players: [newPlayer(0, p0.creature, p0.name), newPlayer(1, p1.creature, p1.name)],
    ball: { x: 0, y: 0, vx: 0, vy: 0, fire: 0 }, owner: -1, lastGoal: -1, winner: -1, golden: false, events: [],
  });
  resetPositions(m);
  return m;
}

/** Bola no meio, cada um no seu campo. @param {Match} m */
export function resetPositions(m) {
  const [a, b] = m.players;
  const rest = { v: 0, vx: 0, vy: 0, dash: 0, slow: 0, vine: 0, noGrab: 0, grabT: 0 };
  Object.assign(a, { x: FIELD.w * 0.25, y: FIELD.h / 2, a: 0, ...rest });
  Object.assign(b, { x: FIELD.w * 0.75, y: FIELD.h / 2, a: Math.PI, ...rest });
  Object.assign(m.ball, { x: FIELD.w / 2, y: FIELD.h / 2, vx: 0, vy: 0, fire: 0 });
  m.owner = -1;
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

/** @param {Player} p @param {Input} inp @param {number} dt @param {boolean} hasBall */
function run(p, inp, dt, hasBall) {
  const mag = Math.min(1, Math.hypot(inp.x, inp.y));
  const slow = p.slow > 0;
  let max = RUN.maxSpeed * (hasBall ? RUN.carry : 1);
  if (p.dash > 0) max *= 1.9;
  else if (slow) max *= 0.6;
  let wx = 0, wy = 0;
  if (mag > 0.15) {
    const want = Math.atan2(inp.y, inp.x);
    // vira rápido para onde o joystick aponta (a bola no pé gira junto)
    const turn = RUN.turn * (slow ? 0.5 : 1) * dt;
    const diff = wrap(want - p.a);
    p.a = wrap(p.a + Math.max(-turn, Math.min(turn, diff)));
    wx = Math.cos(want) * max * mag;
    wy = Math.sin(want) * max * mag;
  }
  if (p.dash > 0) { wx = Math.cos(p.a) * max; wy = Math.sin(p.a) * max; } // arrancada: sempre a toda, mas dá para virar
  // acelera/freia até a velocidade desejada
  const dx = wx - p.vx, dy = wy - p.vy;
  const dv = Math.hypot(dx, dy);
  const stepV = RUN.accel * dt;
  if (dv <= stepV) { p.vx = wx; p.vy = wy; } else { p.vx += (dx / dv) * stepV; p.vy += (dy / dv) * stepV; }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  // não entra no gol nem sai do campo
  const r = RUN.r;
  if (p.x < r) { p.x = r; p.vx = 0; }
  if (p.x > FIELD.w - r) { p.x = FIELD.w - r; p.vx = 0; }
  if (p.y < r) { p.y = r; p.vy = 0; }
  if (p.y > FIELD.h - r) { p.y = FIELD.h - r; p.vy = 0; }
  roundCorner(p, r);
  p.v = Math.hypot(p.vx, p.vy);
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

/** Solta a bola (ninguém fica com ela). @param {Match} m */
function release(m) {
  if (m.owner >= 0) m.players[/** @type {0 | 1} */ (m.owner)].noGrab = GRAB.lock;
  m.owner = -1;
}

/** @param {Match} m @param {Player} p @param {Input} inp */
function act(m, p, inp) {
  const b = m.ball;
  const foe = m.players[1 - p.side];
  if (inp.kick && p.kickCd <= 0) {
    const mine = m.owner === p.side;
    const near = m.owner === -1 && Math.hypot(b.x - p.x, b.y - p.y) < KICK.reach;
    if (mine || near) {
      // chuta para onde o joystick aponta; sem joystick, para onde está virado
      const mag = Math.hypot(inp.x, inp.y);
      const face = mag > 0.3 ? Math.atan2(inp.y, inp.x) : p.a;
      p.a = face;
      const fire = p.fire > 0;
      const sp = fire ? KICK.speed * 1.6 : KICK.speed;
      const dir = kickAim(p, b);
      if (mine) { b.x = p.x + Math.cos(dir) * FOOT; b.y = p.y + Math.sin(dir) * FOOT; }
      b.vx = Math.cos(dir) * sp + p.vx * 0.25;
      b.vy = Math.sin(dir) * sp + p.vy * 0.25;
      if (fire) { b.fire = 1.2; p.fire = 0; }
      m.owner = -1;
      p.noGrab = GRAB.lock;
      m.events.push({ e: fire ? 'firekick' : 'kick', side: p.side, x: b.x, y: b.y });
    }
    p.kickCd = KICK.cooldown;
  }
  if (inp.power && p.power >= POWER_COOLDOWN) {
    p.power = 0;
    m.events.push({ e: 'power', side: p.side, x: p.x, y: p.y });
    if (p.creature === 'faisca') {
      p.dash = 1.2;
      // com a bola, ninguém rouba durante a arrancada
      if (m.owner === p.side) p.grabT = 1.2;
    }
    else if (p.creature === 'gotinha') {
      foe.slow = 1.4;
      // a bolha faz o rival soltar a bola
      if (m.owner === foe.side) {
        release(m);
        foe.noGrab = 0.8;
        b.vx = foe.vx * 0.3; b.vy = foe.vy * 0.3;
      }
    } else if (p.creature === 'brasinha') p.fire = 5;
    else if (p.creature === 'brotinho') {
      p.vine = 0.5;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < 32 && d > 0.1 && m.owner !== p.side) {
        if (m.owner === foe.side) { release(m); foe.noGrab = 0.8; }
        b.vx = ((p.x - b.x) / d) * 34;
        b.vy = ((p.y - b.y) / d) * 34;
      }
    }
  }
}

/**
 * Domínio de bola: quem encosta numa bola solta fica com ela; quem chega na
 * bola do outro pela frente rouba. Bola de fogo não dá para dominar.
 * @param {Match} m
 */
function possession(m) {
  const b = m.ball;
  if (m.owner === -1) {
    if (b.fire > 0) return;
    let best = /** @type {Player | null} */ (null), bd = GRAB.reach;
    for (const p of m.players) {
      if (p.noGrab > 0) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) {
      m.owner = best.side;
      best.grabT = GRAB.keep;
      m.events.push({ e: 'grab', side: best.side });
    }
    return;
  }
  const own = m.players[/** @type {0 | 1} */ (m.owner)];
  const foe = m.players[1 - m.owner];
  // na arrancada, quem vem correndo toma a bola mesmo se o outro acabou de dominar
  if ((own.grabT > 0 && !(foe.dash > 0 && own.dash <= 0)) || foe.noGrab > 0) return;
  if (Math.hypot(b.x - foe.x, b.y - foe.y) < GRAB.steal) {
    own.noGrab = GRAB.keep;
    // quem perdeu a bola é afastado um pouco (não ficam grudados disputando)
    const dx = own.x - foe.x, dy = own.y - foe.y, d = Math.hypot(dx, dy) || 1;
    own.vx = (dx / d) * 14; own.vy = (dy / d) * 14;
    own.x += (dx / d) * 1.2; own.y += (dy / d) * 1.2;
    m.owner = foe.side;
    foe.grabT = GRAB.keep;
    m.events.push({ e: 'steal', side: foe.side, x: b.x, y: b.y });
  }
}

/** A bola acompanha o pé de quem está com ela. @param {Match} m */
function carry(m) {
  const p = m.players[/** @type {0 | 1} */ (m.owner)];
  const b = m.ball;
  b.x = p.x + Math.cos(p.a) * FOOT;
  b.y = p.y + Math.sin(p.a) * FOOT;
  b.vx = p.vx; b.vy = p.vy;
  // contra a parede a bola fica do lado de dentro (menos na boca do gol)
  const inMouth = b.y > FIELD.goalTop && b.y < FIELD.goalBottom;
  b.y = Math.max(BALL.r, Math.min(FIELD.h - BALL.r, b.y));
  if (!inMouth) b.x = Math.max(BALL.r, Math.min(FIELD.w - BALL.r, b.x));
  roundCorner(b, BALL.r);
}

/** Jogador sem a bola encosta nela: ela bate e volta. @param {Match} m @param {Player} p */
function touch(m, p) {
  const b = m.ball;
  const dx = b.x - p.x, dy = b.y - p.y;
  const d = Math.hypot(dx, dy);
  const min = RUN.r + BALL.r;
  if (d >= min || d < 0.001) return;
  const nx = dx / d, ny = dy / d;
  b.x = p.x + nx * min;
  b.y = p.y + ny * min;
  const rel = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
  if (rel < 0) { b.vx -= 1.6 * rel * nx; b.vy -= 1.6 * rel * ny; }
}

/** Um jogador encosta no outro: separa os dois. @param {Player} a @param {Player} b */
function bump(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = RUN.r * 2;
  if (d >= min || d < 0.001) return;
  const push = (min - d) / 2;
  a.x -= (dx / d) * push; a.y -= (dy / d) * push;
  b.x += (dx / d) * push; b.y += (dy / d) * push;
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
    p.noGrab = Math.max(0, p.noGrab - dt);
    p.grabT = Math.max(0, p.grabT - dt);
  }
  for (const p of m.players) run(p, inputs[p.side] || { x: 0, y: 0 }, dt, m.owner === p.side);
  bump(m.players[0], m.players[1]);
  for (const p of m.players) act(m, p, inputs[p.side] || { x: 0, y: 0 });
  possession(m);
  let result = -1;
  if (m.owner >= 0) {
    carry(m);
    // entrou com bola e tudo no gol
    if (m.ball.x < -BALL.r) result = 1;
    else if (m.ball.x > FIELD.w + BALL.r) result = 0;
  } else {
    for (const p of m.players) if (p.noGrab > 0) touch(m, p);
    result = moveBall(m, dt);
  }
  if (result >= 0) {
    const scorer = /** @type {0 | 1} */ (result);
    m.score[scorer]++;
    m.lastGoal = /** @type {0 | 1} */ (scorer);
    m.owner = -1;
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

