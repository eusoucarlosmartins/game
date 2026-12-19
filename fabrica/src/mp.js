// mp.js — modo pega-pega para 2 (sem tela). Um jogador FOGE (o Heitor) e o
// outro PROCURA (o Caçador). As salas são separadas por portas com enigma, e
// cada um precisa resolver o enigma de cada porta para passar por ela (a porta
// abre só para quem resolveu). Quem foge vence se resolver a senha da saída;
// quem procura vence se encostar em quem foge (ou achá-lo num armário).
import { parse, tileAt, moveCircle, canSee } from './world.js';
import { rng, quickRiddle, exitRiddle } from './puzzles.js';
import { HERO } from './sim.js';

//   A começo de quem foge   B começo de quem procura   P porta com enigma
export const MP_MAP = [
  '##############################',
  '#A.....#.......#.......#.....#',
  '#......#..H....#...x...#..L..#',
  '#..L...P.......P.......P.....#',
  '#......#...L...#...H...#.....#',
  '#..H...#.......#.......#.....E',
  '#......####P########P###.....#',
  '#......#.......#.......#..H..#',
  '#..x...#...x...#...L...#.....#',
  '#......P.......P.......P.....#',
  '#..L...#..H....#.......#..x..#',
  '#B.....#.......#...H...#.....#',
  '##############################',
];
export const MP = { time: 240, hunterWait: 8, catchR: 0.75, lock: 3 };

/** @param {number} seed @param {[string, string]} names [quem foge, quem procura] */
export function newMatch(seed, names = ['Heitor', 'Caçador']) {
  const r = rng(seed);
  const map = MP_MAP.map((row) => row.replace('A', '.').replace('B', '.'));
  const W = parse(map);
  /** @type {{x:number,y:number}[]} */
  const doors = [];
  const starts = { A: { x: 1.5, y: 1.5 }, B: { x: 1.5, y: 11.5 } };
  MP_MAP.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === 'P') doors.push({ x, y });
    if (c === 'A' || c === 'B') starts[c] = { x: x + 0.5, y: y + 0.5 };
  }));
  const riddles = doors.map(() => quickRiddle(r));
  const player = (/** @type {{x:number,y:number}} */ s, /** @type {string} */ name) => ({
    name, x: s.x, y: s.y, a: 0, moving: false, running: false, stamina: HERO.stamina, tired: false, hidden: false,
    open: doors.map(() => false), lock: 0, noise: 0,
  });
  return {
    seed, W, doors, riddles, exit: exitRiddle(r),
    // jogador 0 foge, jogador 1 procura
    players: [player(starts.A, names[0]), player(starts.B, names[1])],
    t: 0, clock: MP.time, phase: /** @type {'play' | 'end'} */ ('play'),
    winner: /** @type {-1 | 0 | 1 | 2} */ (-1), // 2 = empate
    why: '',
    /** @type {{ e: string, side?: number, door?: number }[]} */
    events: [],
  };
}
/** @typedef {ReturnType<typeof newMatch>} MpMatch */

/** O mapa como cada um vê: portas que ele já abriu viram passagem ('p'). @param {MpMatch} m @param {number} side */
export function worldFor(m, side) {
  const tiles = m.W.tiles.map((row) => [...row]);
  m.doors.forEach((d, i) => { if (m.players[side].open[i]) tiles[d.y][d.x] = 'p'; });
  return { ...m.W, tiles };
}

/** Porta fechada (para este jogador) bem perto dele, se houver. @param {MpMatch} m @param {number} side */
export function doorNear(m, side) {
  const p = m.players[side];
  let best = -1, bd = 1.3;
  m.doors.forEach((d, i) => {
    if (p.open[i]) return;
    const dist = Math.hypot(d.x + 0.5 - p.x, d.y + 0.5 - p.y);
    if (dist < bd) { bd = dist; best = i; }
  });
  return best;
}

/** O que o botão "Usar" faz para este jogador agora. @param {MpMatch} m @param {number} side */
export function mpContext(m, side) {
  const p = m.players[side];
  if (p.hidden) return 'sair';
  if (m.phase !== 'play') return null;
  if (side === 1 && m.t < MP.hunterWait) return null;
  const locker = m.W.lockers.find((l) => Math.hypot(l.x - p.x, l.y - p.y) < 0.75);
  if (locker) return side === 0 ? 'esconder' : 'procurar';
  if (doorNear(m, side) >= 0) return 'porta';
  if (side === 0 && Math.hypot(m.W.exit.x + 0.5 - p.x, m.W.exit.y + 0.5 - p.y) < 1.3) return 'saida';
  return null;
}

/** Um enxerga o outro? (luz de 4,5 casas, sem parede no meio, e não escondido). @param {MpMatch} m @param {number} viewer */
export function canSpot(m, viewer) {
  const a = m.players[viewer], b = m.players[1 - viewer];
  if (b.hidden) return false;
  if (Math.hypot(a.x - b.x, a.y - b.y) > 4.5) return false;
  return canSee(worldFor(m, viewer), a.x, a.y, b.x, b.y);
}

/** @param {MpMatch} m @param {0 | 1 | 2} winner @param {string} why */
function finish(m, winner, why) {
  if (m.phase === 'end') return;
  m.phase = 'end';
  m.winner = winner;
  m.why = why;
  m.events.push({ e: 'end', side: winner });
}

/**
 * Resposta de um enigma. door = índice da porta, ou -1 para a saída.
 * Errar trava o jogador por alguns segundos.
 * @param {MpMatch} m @param {number} side @param {number} door @param {boolean} right
 */
export function answer(m, side, door, right) {
  const p = m.players[side];
  if (m.phase !== 'play' || p.lock > 0) return false;
  if (!right) { p.lock = MP.lock; m.events.push({ e: 'wrong', side }); return false; }
  if (door === -1) {
    if (side !== 0) return false;
    finish(m, 0, 'escapou');
    return true;
  }
  p.open[door] = true;
  m.events.push({ e: 'open', side, door });
  return true;
}

/**
 * @param {MpMatch} m @param {[import('./sim.js').Input, import('./sim.js').Input]} inputs @param {number} dt
 */
export function mpStep(m, inputs, dt) {
  if (m.phase !== 'play') return;
  m.t += dt;
  m.clock = Math.max(0, m.clock - dt);
  m.players.forEach((p, side) => {
    p.lock = Math.max(0, p.lock - dt);
    p.noise = Math.max(0, p.noise - dt);
    const inp = inputs[side] || { x: 0, y: 0 };
    const frozen = side === 1 && m.t < MP.hunterWait;
    const mag = frozen || p.hidden ? 0 : Math.min(1, Math.hypot(inp.x, inp.y));
    p.moving = mag > 0.15;
    p.running = p.moving && !!inp.run && !p.tired;
    if (p.running) { p.stamina = Math.max(0, p.stamina - dt); if (p.stamina === 0) p.tired = true; p.noise = 0.6; }
    else { p.stamina = Math.min(HERO.stamina, p.stamina + HERO.regen * dt); if (p.tired && p.stamina >= 1) p.tired = false; }
    if (p.moving) {
      p.a = Math.atan2(inp.y, inp.x);
      let sp = (p.running ? HERO.run : HERO.walk) * mag;
      if (tileAt(m.W, p.x, p.y) === '~') sp *= HERO.mud;
      moveCircle(worldFor(m, side), p, Math.cos(p.a) * sp * dt, Math.sin(p.a) * sp * dt, HERO.r);
    }
    if (inp.use) {
      const c = mpContext(m, side);
      if (c === 'sair') { p.hidden = false; m.events.push({ e: 'unhide', side }); }
      else if (c === 'esconder') {
        const l = m.W.lockers.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.75);
        if (l) { p.x = l.x; p.y = l.y; }
        p.hidden = true;
        m.events.push({ e: 'hide', side });
      } else if (c === 'procurar') {
        const f = m.players[0];
        m.events.push({ e: 'search', side });
        if (f.hidden && Math.hypot(f.x - p.x, f.y - p.y) < 0.9) finish(m, 1, 'achou no armário');
      } else if (c === 'porta') m.events.push({ e: 'puzzle', side, door: doorNear(m, side) });
      else if (c === 'saida') m.events.push({ e: 'puzzle', side, door: -1 });
    }
  });
  const [f, h] = m.players;
  if (!f.hidden && m.t >= MP.hunterWait && Math.hypot(f.x - h.x, f.y - h.y) < MP.catchR) finish(m, 1, 'pegou');
  if (m.clock <= 0) finish(m, 2, 'tempo');
}

/** Retrato enxuto para mandar pela rede. @param {MpMatch} m */
export function mpSnapshot(m) {
  const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;
  return {
    t: r2(m.t), c: r2(m.clock), ph: m.phase, w: m.winner, y: m.why,
    p: m.players.map((p) => [r2(p.x), r2(p.y), r2(p.a), p.moving ? 1 : 0, p.running ? 1 : 0, r2(p.stamina), p.tired ? 1 : 0, p.hidden ? 1 : 0, r2(p.lock), r2(p.noise), p.open.map((o) => (o ? 1 : 0)).join('')]),
  };
}

/** Aplica o retrato no aparelho de quem entrou (posições deslizam). @param {MpMatch} m @param {any} s @param {number} dt */
export function mpApply(m, s, dt) {
  const k = 1 - Math.exp(-dt * 18);
  m.t = s.t; m.clock = s.c; m.phase = s.ph; m.winner = s.w; m.why = s.y;
  m.players.forEach((p, i) => {
    const q = s.p[i];
    const far = Math.hypot(p.x - q[0], p.y - q[1]) > 3;
    p.x = far ? q[0] : p.x + (q[0] - p.x) * k;
    p.y = far ? q[1] : p.y + (q[1] - p.y) * k;
    p.a = q[2]; p.moving = !!q[3]; p.running = !!q[4]; p.stamina = q[5]; p.tired = !!q[6]; p.hidden = !!q[7]; p.lock = q[8]; p.noise = q[9];
    p.open = [...q[10]].map((c) => c === '1');
  });
}
