// sim.js — o jogo em si (sem tela): Heitor anda, corre e se esconde; os
// monstros fazem ronda, perseguem quando veem o Heitor e desistem quando o
// perdem de vista. Pega bilhetes, engrenagens e cartão; abre portas.
import { parse, tileAt, moveCircle, canSee, path } from './world.js';
import { LEVELS } from './levels.js';

export const HERO = { r: 0.32, walk: 3.4, run: 5.4, stamina: 3, regen: 0.55, mud: 0.55 };
/** Monstros: a Gosma é lenta (andando você escapa); o Robô Lata é mais rápido que
 * andar, mas mais lento que correr. */
export const KINDS = {
  gosma: { r: 0.4, patrol: 1.4, chase: 2.6, sight: 3.6, cone: -1, tire: 3 },
  robo: { r: 0.4, patrol: 2.0, chase: 3.8, sight: 6, cone: 0.35, tire: 4.5 },
};
const GIVE_UP = 3; // segundos sem ver o Heitor até ir procurar
const SEARCH = 2; // segundos olhando em volta antes de voltar para a ronda
const REST = 3; // depois de cansar de perseguir, demora para perseguir de novo

/**
 * @typedef {{ x: number, y: number, run?: boolean, use?: boolean }} Input
 * @typedef {{ kind: 'gosma' | 'robo', x: number, y: number, a: number, home: {x:number,y:number},
 *   route: {x:number,y:number}[], ri: number, state: 'patrol' | 'chase' | 'search' | 'return',
 *   path: {x:number,y:number}[], repath: number, last: {x:number,y:number}, lost: number, searchT: number,
 *   chaseT: number, rest: number }} Monster
 */

/** @param {number} levelIndex */
export function newGame(levelIndex) {
  const level = LEVELS[levelIndex];
  const W = parse(level.map);
  /** @type {Monster[]} */
  const monsters = W.spawns.map((s, i) => {
    const route = [...(level.monsters[i]?.route || '')].map((c) => W.points[c]).filter(Boolean);
    return { kind: s.kind, x: s.x, y: s.y, a: 0, home: { x: s.x, y: s.y }, route, ri: 0, state: 'patrol', path: [], repath: 0, last: { x: s.x, y: s.y }, lost: 0, searchT: 0, chaseT: 0, rest: 0 };
  });
  return {
    levelIndex, level, W, t: 0,
    hero: { x: W.start.x, y: W.start.y, a: 0, moving: false, running: false, stamina: HERO.stamina, tired: false, hidden: false, grace: 1 },
    monsters,
    notes: W.notes.map(() => false),
    gears: W.gears.map(() => false),
    keysTaken: W.keys.map(() => false),
    hasKey: false,
    checkpoint: { x: W.start.x, y: W.start.y },
    checkpointsOn: W.checkpoints.map(() => false),
    caught: 0, solved: false, won: false,
    /** @type {{ e: string, i?: number, x?: number, y?: number }[]} */
    events: [],
  };
}
/** @typedef {ReturnType<typeof newGame>} Game */

const near = (/** @type {{x:number,y:number}} */ a, /** @type {{x:number,y:number}} */ b, d) => Math.hypot(a.x - b.x, a.y - b.y) < d;

/** O que o botão "Usar" faz agora (para mudar o texto dele). @param {Game} g */
export function context(g) {
  const h = g.hero;
  if (h.hidden) return 'sair';
  if (g.W.lockers.some((l) => near(l, h, 0.7))) return 'esconder';
  if (!g.solved && near({ x: g.W.exit.x + 0.5, y: g.W.exit.y + 0.5 }, h, 1.3)) return 'porta';
  return null;
}

/** O monstro enxerga o Heitor? @param {Game} g @param {Monster} m */
export function sees(g, m) {
  const h = g.hero;
  if (h.hidden || h.grace > 0) return false;
  const k = KINDS[m.kind];
  const dx = h.x - m.x, dy = h.y - m.y;
  const d = Math.hypot(dx, dy);
  if (d > k.sight) return false;
  // o robô só enxerga para a frente enquanto faz a ronda (perto demais ele sente)
  if (k.cone > -1 && m.state !== 'chase' && d > 1.5 && (dx * Math.cos(m.a) + dy * Math.sin(m.a)) / (d || 1) < k.cone) return false;
  return canSee(g.W, m.x, m.y, h.x, h.y);
}

/** @param {Game} g @param {Input} inp @param {number} dt */
function moveHero(g, inp, dt) {
  const h = g.hero;
  const mag = Math.min(1, Math.hypot(inp.x, inp.y));
  h.moving = !h.hidden && mag > 0.15;
  h.running = h.moving && !!inp.run && !h.tired;
  if (h.running) {
    h.stamina = Math.max(0, h.stamina - dt);
    if (h.stamina === 0) h.tired = true; // cansou: precisa recuperar um pouco
  } else {
    h.stamina = Math.min(HERO.stamina, h.stamina + HERO.regen * dt);
    if (h.tired && h.stamina >= 1) h.tired = false;
  }
  if (!h.moving) return;
  h.a = Math.atan2(inp.y, inp.x);
  let sp = (h.running ? HERO.run : HERO.walk) * mag;
  if (tileAt(g.W, h.x, h.y) === '~') sp *= HERO.mud;
  moveCircle(g.W, h, Math.cos(h.a) * sp * dt, Math.sin(h.a) * sp * dt, HERO.r);
}

/** @param {Game} g @param {Input} inp */
function use(g, inp) {
  if (!inp.use) return;
  const h = g.hero;
  const c = context(g);
  if (c === 'sair') { h.hidden = false; g.events.push({ e: 'unhide' }); }
  else if (c === 'esconder') {
    const l = g.W.lockers.find((q) => near(q, h, 0.7));
    if (l) { h.x = l.x; h.y = l.y; }
    h.hidden = true;
    g.events.push({ e: 'hide' });
  } else if (c === 'porta') g.events.push({ e: 'puzzle' });
}

/** Pega o que estiver no chão e abre portas trancadas. @param {Game} g */
function pickups(g) {
  const h = g.hero;
  g.W.notes.forEach((n, i) => { if (!g.notes[i] && near(n, h, 0.65)) { g.notes[i] = true; g.events.push({ e: 'note', i }); } });
  g.W.gears.forEach((n, i) => { if (!g.gears[i] && near(n, h, 0.65)) { g.gears[i] = true; g.events.push({ e: 'gear', i }); } });
  g.W.keys.forEach((n, i) => { if (!g.keysTaken[i] && near(n, h, 0.65)) { g.keysTaken[i] = true; g.hasKey = true; g.events.push({ e: 'key' }); } });
  g.W.checkpoints.forEach((c, i) => {
    if (!g.checkpointsOn[i] && near(c, h, 0.7)) {
      g.checkpointsOn[i] = true;
      g.checkpoint = { x: c.x, y: c.y };
      g.events.push({ e: 'checkpoint' });
    }
  });
  // porta trancada: com o cartão, abre ao encostar; sem ele, avisa
  for (let ty = Math.floor(h.y) - 1; ty <= Math.floor(h.y) + 1; ty++) {
    for (let tx = Math.floor(h.x) - 1; tx <= Math.floor(h.x) + 1; tx++) {
      if (tileAt(g.W, tx + 0.5, ty + 0.5) !== 'D' || !near({ x: tx + 0.5, y: ty + 0.5 }, h, 1.0)) continue;
      if (g.hasKey) { g.W.tiles[ty][tx] = '.'; g.events.push({ e: 'unlock', x: tx, y: ty }); }
      else g.events.push({ e: 'locked' });
    }
  }
}

/** Anda o monstro em direção a um ponto, seguindo um caminho pelo mapa. @param {Game} g @param {Monster} m @param {{x:number,y:number}} target @param {number} sp @param {number} dt */
function walkTo(g, m, target, sp, dt) {
  m.repath -= dt;
  if (m.repath <= 0 || !m.path.length) {
    m.path = path(g.W, m, target);
    m.repath = 0.4;
  }
  // em linha reta quando dá para ver o alvo de perto (movimento mais natural)
  let next = m.path[0] || target;
  if (Math.hypot(target.x - m.x, target.y - m.y) < 2.5 && canSee(g.W, m.x, m.y, target.x, target.y)) next = target;
  const dx = next.x - m.x, dy = next.y - m.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.08) { m.path.shift(); return Math.hypot(target.x - m.x, target.y - m.y) < 0.2; }
  m.a = Math.atan2(dy, dx);
  const st = Math.min(d, sp * dt);
  moveCircle(g.W, m, (dx / d) * st, (dy / d) * st, KINDS[m.kind].r * 0.85);
  if (d - st < 0.08) m.path.shift();
  return Math.hypot(target.x - m.x, target.y - m.y) < 0.2;
}

/** @param {Game} g @param {Monster} m @param {number} dt */
function think(g, m, dt) {
  const k = KINDS[m.kind];
  const h = g.hero;
  m.rest = Math.max(0, m.rest - dt);
  if (m.rest <= 0 && sees(g, m)) {
    if (m.state !== 'chase') { g.events.push({ e: 'alert', x: m.x, y: m.y }); m.chaseT = 0; }
    m.state = 'chase';
    m.last = { x: h.x, y: h.y };
    m.lost = 0;
  }
  if (m.state === 'chase') {
    const seeing = m.lost === 0;
    if (!sees(g, m)) m.lost += dt;
    m.chaseT += dt;
    const arrived = walkTo(g, m, m.last, k.chase, dt);
    if ((!seeing && arrived) || m.lost > GIVE_UP) { m.state = 'search'; m.searchT = SEARCH; m.path = []; }
    else if (m.chaseT > k.tire) {
      // cansou de correr: para, bufa e volta para a ronda
      m.state = 'search'; m.searchT = 1.2; m.path = []; m.rest = REST + 1.2;
      g.events.push({ e: 'tired', x: m.x, y: m.y });
    }
  } else if (m.state === 'search') {
    m.searchT -= dt;
    m.a += dt * 2.5; // olha em volta
    if (m.searchT <= 0) { m.state = 'return'; m.path = []; }
  } else {
    // ronda (ou volta para ela)
    const target = m.route.length ? m.route[m.ri % m.route.length] : m.home;
    const arrived = walkTo(g, m, target, k.patrol, dt);
    if (arrived) {
      m.state = 'patrol';
      if (m.route.length > 1) { m.ri = (m.ri + 1) % m.route.length; m.path = []; }
      else m.a += dt * 1.2; // vigia parado: gira devagar
    }
  }
}

/** Heitor foi pego: volta ao último ponto salvo e os monstros recomeçam a ronda. @param {Game} g */
function caught(g) {
  g.caught++;
  g.events.push({ e: 'caught' });
  Object.assign(g.hero, { x: g.checkpoint.x, y: g.checkpoint.y, hidden: false, grace: 3, stamina: HERO.stamina, tired: false });
  for (const m of g.monsters) Object.assign(m, { x: m.home.x, y: m.home.y, state: 'patrol', path: [], ri: 0, lost: 0, chaseT: 0, rest: 0 });
}

/** @param {Game} g @param {Input} inp @param {number} dt */
export function step(g, inp, dt) {
  if (g.won) return;
  g.t += dt;
  const h = g.hero;
  h.grace = Math.max(0, h.grace - dt);
  moveHero(g, inp, dt);
  use(g, inp);
  pickups(g);
  for (const m of g.monsters) {
    think(g, m, dt);
    if (!h.hidden && h.grace <= 0 && near(m, h, HERO.r + KINDS[m.kind].r)) { caught(g); break; }
  }
}

/** Confere a resposta do enigma. @param {import('./levels.js').Puzzle} pz @param {any} answer */
export function check(pz, answer) {
  if (pz.type === 'codigo') return String(answer).trim() === pz.answer;
  if (pz.type === 'escolha') return answer === pz.answer;
  return Array.isArray(answer) && answer.length === pz.answer.length && answer.every((v, i) => v === pz.answer[i]);
}

/** Enigma resolvido: a porta abre e a fase termina. @param {Game} g */
export function solve(g) {
  g.solved = true;
  g.won = true;
  g.W.tiles[g.W.exit.y][g.W.exit.x] = '.';
  g.events.push({ e: 'win' });
}

/** Estrelas da fase: nenhuma pegada = 3, até 2 = 2, mais = 1. @param {Game} g */
export const stars = (g) => (g.caught === 0 ? 3 : g.caught <= 2 ? 2 : 1);
