// sim.js — o jogo em si (sem tela): Heitor anda, corre e se esconde; os
// monstros fazem ronda, perseguem quando veem o Heitor e desistem quando o
// perdem de vista. Pega bilhetes, fusíveis, cartões e brinquedos; liga o
// gerador, abre portas e distrai os monstros com o brinquedo de corda.
import { parse, flip, tileAt, moveCircle, canSee, path, solid } from './world.js';
import { LEVELS } from './levels.js';
import { generate } from './gen.js';
import { rng, shuffle, makeRiddle } from './puzzles.js';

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
export const LURE = { time: 6, range: 10 }; // brinquedo de corda: por quanto tempo e de quão longe chama

/**
 * @typedef {{ x: number, y: number, run?: boolean, use?: boolean, toy?: boolean }} Input
 * @typedef {{ kind: 'gosma' | 'robo', x: number, y: number, a: number, home: {x:number,y:number},
 *   route: {x:number,y:number}[], ri: number, state: 'patrol' | 'chase' | 'search' | 'return' | 'lure',
 *   path: {x:number,y:number}[], repath: number, last: {x:number,y:number}, lost: number, searchT: number,
 *   chaseT: number, rest: number, sleep?: number }} Monster
 */

/**
 * Casas boas para esconder bilhetes e coisas: chão alcançável, longe do começo,
 * fora das rondas dos monstros e dos armários/bandeirinhas/porta.
 * @param {import('./world.js').World} W @param {{x:number,y:number}[][]} [routes] pontos da ronda de cada monstro
 */
export function freeSpots(W, routes = W.spawns.map(() => [])) {
  const doors = new Set(W.keys.map((k) => k.door)); // com o cartão, dá para passar pela porta
  const blk = (/** @type {number} */ tx, /** @type {number} */ ty) => solid(W, tx, ty) && !doors.has(/** @type {any} */ (W.tiles[ty][tx]));
  // tudo o que dá para alcançar a partir do começo (uma busca só)
  const reach = new Uint8Array(W.w * W.h);
  const queue = [Math.floor(W.start.y) * W.w + Math.floor(W.start.x)];
  reach[queue[0]] = 1;
  for (let i = 0; i < queue.length; i++) {
    const cx = queue[i] % W.w, cy = (queue[i] - cx) / W.w;
    for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
      const n = ny * W.w + nx;
      if (nx < 0 || ny < 0 || nx >= W.w || ny >= W.h || reach[n] || blk(nx, ny)) continue;
      reach[n] = 1; queue.push(n);
    }
  }
  const avoid = [W.start, ...W.lockers, ...W.checkpoints, ...W.keys, { x: W.exit.x + 0.5, y: W.exit.y + 0.5 }];
  // longe de onde os monstros ficam e do caminho da ronda (nada de bilhete na boca do monstro)
  const guard = [...W.spawns, ...Object.values(W.points)];
  /** @type {{x:number,y:number}[]} */
  const lane = [];
  W.spawns.forEach((sp, i) => {
    const pts = [sp, ...routes[i]];
    for (let k = 0; k < pts.length; k++) lane.push(...path(W, pts[k], pts[(k + 1) % pts.length]));
  });
  /** @type {{x:number,y:number}[]} */
  const out = [];
  for (let y = 1; y < W.h - 1; y++) {
    for (let x = 1; x < W.w - 1; x++) {
      if (W.tiles[y][x] !== '.') continue;
      const p = { x: x + 0.5, y: y + 0.5 };
      if (Math.hypot(p.x - W.start.x, p.y - W.start.y) < 3.5) continue;
      if (avoid.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1.4)) continue;
      if (guard.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 2.6)) continue;
      if (lane.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1.2)) continue;
      if (!reach[y * W.w + x]) continue;
      out.push(p);
    }
  }
  return out;
}

/** Escolhe n casas espalhadas (o mais longe possível umas das outras). @param {() => number} r @param {{x:number,y:number}[]} spots @param {number} n @param {{x:number,y:number}[]} taken @param {number} minD */
function spread(r, spots, n, taken, minD) {
  const pool = shuffle(r, spots);
  /** @type {{x:number,y:number}[]} */
  const out = [];
  for (let d = minD; d >= 1 && out.length < n; d -= 1) {
    for (const p of pool) {
      if (out.length >= n) break;
      if ([...taken, ...out].some((q) => Math.hypot(q.x - p.x, q.y - p.y) < d)) continue;
      out.push(p);
    }
  }
  return out;
}

const GOALS = {
  cores: 'Ache os bilhetes 📜 e descubra a ordem das cores.',
  contar: 'Conte as coisas espalhadas pela sala e descubra a senha.',
  charada: 'Junte os 3 números da senha nos bilhetes 📜.',
  alavancas: 'Ache os bilhetes 📜 e acerte as alavancas.',
  sequencia: 'Descubra o que vem depois na fila da porta.',
  adivinha: 'Ache os bilhetes 📜 e responda a adivinha da porta.',
};

/**
 * @param {number | import('./levels.js').Level} which fase (número) ou uma fase pronta (testes)
 * @param {number} [seed] mesma semente = mesma partida
 */
export function newGame(which, seed = Math.floor(Math.random() * 2 ** 31)) {
  const level = typeof which === 'number' ? LEVELS[which] : which;
  const levelIndex = typeof which === 'number' ? which : LEVELS.indexOf(which);
  const r = rng(seed);
  const built = level.gen ? generate(r, level.gen) : { map: /** @type {string[]} */ (level.map), monsters: level.monsters || [] };
  // o mapa pode vir espelhado: a sala muda de lado e os caminhos também
  const W = parse(flip(built.map, r() < 0.5, r() < 0.5));
  const riddle = makeRiddle(r, level.tier, level.types);
  const routes = W.spawns.map((_, i) => [...(built.monsters[i]?.route || '')].map((c) => W.points[c]).filter(Boolean));
  const spots = freeSpots(W, routes);
  W.notes = spread(r, spots, riddle.notes.length, [], 6);
  (riddle.items || []).forEach((it, kind) => {
    for (const p of spread(r, spots, it.count, [...W.notes, ...W.items], 3)) W.items.push({ ...p, kind });
  });
  const fuses = spread(r, spots, level.fuses, [...W.notes, ...W.items], 7);
  const toys = spread(r, spots, level.toys, [...W.notes, ...W.items, ...fuses], 5);
  /** @type {Monster[]} */
  const monsters = W.spawns.map((s, i) => {
    const route = routes[i];
    return { kind: s.kind, x: s.x, y: s.y, a: 0, home: { x: s.x, y: s.y }, route, ri: 0, state: 'patrol', path: [], repath: 0, last: { x: s.x, y: s.y }, lost: 0, searchT: 0, chaseT: 0, rest: 0 };
  });
  return {
    levelIndex, level, W, t: 0, seed, riddle, goal: (GOALS[/** @type {keyof typeof GOALS} */ (riddle.type)] || '') + (fuses.length && W.gen ? ' E ache os fusíveis para ligar o gerador ⚡.' : ''),
    hero: { x: W.start.x, y: W.start.y, a: 0, moving: false, running: false, stamina: HERO.stamina, tired: false, hidden: false, grace: 1 },
    monsters,
    notes: W.notes.map(() => false),
    items: W.items.map(() => false),
    keysTaken: W.keys.map(() => false),
    hasKey: false, hasBlue: false,
    fuses: fuses.map((f) => ({ ...f, taken: false })),
    toys: toys.map((f) => ({ ...f, taken: false })), bag: 0,
    /** brinquedo tocando no chão */
    lure: /** @type {null | { x: number, y: number, t: number }} */ (null),
    power: !fuses.length || !W.gen,
    /** casas já vistas (para o minimapa) */
    seen: new Uint8Array(W.w * W.h),
    lastProgress: 0,
    streak: 0, caughtAt: -1,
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
  if (!g.power && g.W.gen && near({ x: g.W.gen.x + 0.5, y: g.W.gen.y + 0.5 }, h, 1.4)) return 'gerador';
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
  const h = g.hero;
  if (inp.toy && g.bag > 0 && !h.hidden && !g.lure) {
    g.bag--;
    g.lure = { x: h.x, y: h.y, t: LURE.time };
    for (const m of g.monsters) if (near(m, g.lure, LURE.range)) { m.state = 'lure'; m.path = []; m.lost = 0; }
    g.events.push({ e: 'lure' });
  }
  if (!inp.use) return;
  const c = context(g);
  if (c === 'sair') { h.hidden = false; g.events.push({ e: 'unhide' }); }
  else if (c === 'esconder') {
    const l = g.W.lockers.find((q) => near(q, h, 0.7));
    if (l) { h.x = l.x; h.y = l.y; }
    h.hidden = true;
    g.events.push({ e: 'hide' });
  } else if (c === 'gerador') {
    if (g.fuses.every((f) => f.taken)) { g.power = true; g.lastProgress = g.t; g.events.push({ e: 'power' }); }
    else g.events.push({ e: 'needfuse' });
  } else if (c === 'porta') g.events.push({ e: g.power ? 'puzzle' : 'nopower' });
}

/** Pega o que estiver no chão e abre portas trancadas. @param {Game} g */
function pickups(g) {
  const h = g.hero;
  const got = (/** @type {{ e: string, i?: number }} */ ev) => { g.lastProgress = g.t; g.events.push(ev); };
  g.W.notes.forEach((n, i) => { if (!g.notes[i] && near(n, h, 0.65)) { g.notes[i] = true; got({ e: 'note', i }); } });
  g.W.items.forEach((n, i) => { if (!g.items[i] && near(n, h, 0.65)) { g.items[i] = true; got({ e: 'item', i }); } });
  g.W.keys.forEach((n, i) => {
    if (g.keysTaken[i] || !near(n, h, 0.65)) return;
    g.keysTaken[i] = true;
    if (n.door === 'Q') g.hasBlue = true; else g.hasKey = true;
    got({ e: n.door === 'Q' ? 'bluekey' : 'key' });
  });
  g.fuses.forEach((f) => { if (!f.taken && near(f, h, 0.65)) { f.taken = true; got({ e: 'fuse' }); } });
  g.toys.forEach((f) => { if (!f.taken && near(f, h, 0.65)) { f.taken = true; g.bag++; got({ e: 'toy' }); } });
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
      const door = tileAt(g.W, tx + 0.5, ty + 0.5);
      if ((door !== 'D' && door !== 'Q') || !near({ x: tx + 0.5, y: ty + 0.5 }, h, 1.0)) continue;
      if (door === 'D' ? g.hasKey : g.hasBlue) {
        // a porta tem 2 casas: abre as duas
        g.W.tiles[ty][tx] = '.';
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (g.W.tiles[ty + oy]?.[tx + ox] === door) g.W.tiles[ty + oy][tx + ox] = '.';
        g.lastProgress = g.t;
        g.events.push({ e: 'unlock', x: tx, y: ty });
      } else g.events.push({ e: door === 'D' ? 'locked' : 'lockedblue' });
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
  if (m.sleep && m.sleep > 0) { m.sleep -= dt; return; } // dormindo: não anda, não vê, não pega
  if (m.state === 'lure') {
    // encantado com o brinquedo: vai até ele e nem repara no Heitor
    if (g.lure) { if (walkTo(g, m, g.lure, k.patrol * 1.3, dt)) m.a += dt * 3; return; }
    m.state = 'return'; m.path = []; m.rest = 1;
  }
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
  g.lure = null;
  // pego várias vezes sem achar nada: os monstros ficam com sono por um tempo (ajuda sem tirar o desafio)
  g.streak = g.caughtAt === g.lastProgress ? g.streak + 1 : 1;
  g.caughtAt = g.lastProgress;
  const sleepy = g.streak >= 3 ? 20 : 0;
  if (sleepy) g.events.push({ e: 'sleepy' });
  Object.assign(g.hero, { x: g.checkpoint.x, y: g.checkpoint.y, hidden: false, grace: 3, stamina: HERO.stamina, tired: false });
  for (const m of g.monsters) Object.assign(m, { x: m.home.x, y: m.home.y, state: 'patrol', path: [], ri: 0, lost: 0, chaseT: 0, rest: sleepy, sleep: sleepy });
}

/** Marca as casas em volta do Heitor como vistas. @param {Game} g */
function reveal(g) {
  const h = g.hero, W = g.W, R = 5;
  for (let y = Math.max(0, Math.floor(h.y) - R); y <= Math.min(W.h - 1, Math.floor(h.y) + R); y++) {
    for (let x = Math.max(0, Math.floor(h.x) - R); x <= Math.min(W.w - 1, Math.floor(h.x) + R); x++) g.seen[y * W.w + x] = 1;
  }
}

/** O próximo lugar para ir (para a seta de ajuda): o mais perto que dá para alcançar. @param {Game} g */
export function objective(g) {
  const W = g.W;
  const center = (/** @type {{x:number,y:number}} */ p) => ({ x: p.x + 0.5, y: p.y + 0.5 });
  const todo = [
    ...W.keys.filter((_, i) => !g.keysTaken[i]),
    ...W.notes.filter((_, i) => !g.notes[i]),
    ...W.items.filter((_, i) => !g.items[i]),
    ...g.fuses.filter((f) => !f.taken),
  ];
  const locked = (/** @type {number} */ tx, /** @type {number} */ ty) => solid(W, tx, ty)
    && !(W.tiles[ty][tx] === 'D' && g.hasKey) && !(W.tiles[ty][tx] === 'Q' && g.hasBlue);
  const reachable = todo.map((p) => ({ p, n: path(W, g.hero, p, locked).length })).filter((o) => o.n).sort((a, b) => a.n - b.n);
  if (reachable.length) return reachable[0].p;
  if (!g.power && W.gen) return center(W.gen);
  return center(W.exit);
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
  if (g.lure) { g.lure.t -= dt; if (g.lure.t <= 0) g.lure = null; }
  reveal(g);
  for (const m of g.monsters) {
    think(g, m, dt);
    if (!h.hidden && h.grace <= 0 && !(m.sleep && m.sleep > 0) && near(m, h, HERO.r + KINDS[m.kind].r)) { caught(g); break; }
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

/** Quantas coisas de cada tipo já pegou (para o alto da tela). @param {Game} g */
export function itemCounts(g) {
  return (g.riddle.items || []).map((it, kind) => ({ icon: it.icon, name: it.name, got: g.W.items.filter((q, i) => q.kind === kind && g.items[i]).length, total: it.count }));
}
