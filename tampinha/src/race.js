// race.js — a corrida (sem tela): tampinhas, peteleco, atrito de cada piso,
// batidas entre tampinhas e pedrinhas, bandeirinhas (pontos de controle) pela
// pista, quem sai da pista volta para a última bandeirinha que passou, e quem
// completa a volta primeiro vence.
import { buildTrack, nearest, nearestNear, surfaceAt, gradeAt, pointAt, deltaS } from './track.js';

export const CAP = { r: 0.5, vmax: 10, stop: 0.06, bounce: 0.85, stoneBounce: 0.6 };
/** Até onde (desde a largada) as tampinhas não batem umas nas outras. */
export const START_ZONE = 4;

/** Números aleatórios com semente. @param {number} seed */
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @typedef {{ name: string, color: string, emblem: string, cpu?: number, mass?: number, grip?: number, vmul?: number, skill?: { power: number, aim: number } }} Racer
 * @typedef {{ name: string, color: string, emblem: string, cpu: number, x: number, y: number, vx: number, vy: number,
 *   s: number, progress: number, out: boolean, done: boolean, from: {x:number,y:number,s:number,progress:number},
 *   cp: {x:number,y:number,s:number,progress:number}, cpN: number, shots: number, outs: number,
 *   mass: number, grip: number, vmul: number, skill?: { power: number, aim: number }, ni: number, air: number, airT: number, curl: number }} Cap
 */

/** @param {import('./tracks.js').TrackDef} def @param {Racer[]} racers @param {number} [seed] */
export function newRace(def, racers, seed = 1) {
  const T = buildTrack(def);
  const start = pointAt(T, 0.6);
  const n = racers.length;
  // grid de largada: fileiras atravessadas na pista; quem larga atrás tem um
  // pouquinho mais de caminho (como numa corrida de verdade)
  const perRow = Math.max(1, Math.min(n, Math.floor((T.def.width - 0.5) / 1.45)));
  const s0 = nearest(T, start.x, start.y).s;
  /** @type {{x:number,y:number}[]} */
  const placed = [];
  /** @type {Cap[]} */
  const caps = racers.map((r, i) => {
    const row = Math.floor(i / perRow), inRow = Math.min(perRow, n - row * perRow), col = i % perRow;
    const off = (col - (inRow - 1) / 2) * 1.45 + (row % 2 ? 0.35 : 0);
    // fileiras de trás seguem a curva da pista (não saem dela na largada);
    // se encostar em alguém (curva fechada), recua mais um pouco
    let back = 0.3 + row * 1.9, x = 0, y = 0;
    for (let k = 0; k < 20; k++, back += 0.25) {
      const P = pointAt(T, s0 - back);
      x = P.x - Math.sin(P.a) * off; y = P.y + Math.cos(P.a) * off;
      if (placed.every((q) => Math.hypot(q.x - x, q.y - y) >= CAP.r * 2.6)) break;
    }
    placed.push({ x, y });
    const s = nearest(T, x, y).s;
    const progress = Math.min(0, deltaS(T, s0, s));
    return { name: r.name, color: r.color, emblem: r.emblem, cpu: r.cpu || 0, x, y, vx: 0, vy: 0, s, progress, out: false, done: false, from: { x, y, s, progress }, cp: { x, y, s, progress }, cpN: 0, shots: 0, outs: 0,
      // tampinha melhorada na oficina: mais pesada, com mais aderência, mais forte
      mass: r.mass || 1, grip: r.grip ?? 1, vmul: r.vmul || 1, skill: r.skill,
      ni: nearest(T, x, y).i, air: 0, airT: 0, curl: 0 };
  });
  return {
    T, caps, checkpoints: checkpointsFor(T), turn: 0, phase: /** @type {'aim' | 'moving' | 'review' | 'end'} */ ('aim'), review: false, t: 0, rnd: rng(seed),
    winner: -1, round: 1, until: /** @type {'first' | 'humans' | 'all'} */ ('first'),
    /** ordem de chegada */ order: /** @type {number[]} */ ([]), pending: /** @type {number[]} */ ([]),
    /** @type {{ e: string, i?: number, x?: number, y?: number, v?: number, pos?: number }[]} */
    events: [],
  };
}
/** @typedef {ReturnType<typeof newRace>} Race */

/**
 * Bandeirinhas pela pista, mais ou menos a cada 20 tampinhas de distância
 * (pelo menos 3). Cada uma tem a posição na volta e o ponto no meio da pista.
 * @param {import('./track.js').Track} T
 */
export function checkpointsFor(T) {
  const n = Math.max(3, Math.round(T.length / 20));
  return Array.from({ length: n - 1 }, (_, k) => {
    const s = ((k + 1) * T.length) / n;
    return { s, ...pointAt(T, s) };
  });
}

/** Lugar livre numa bandeirinha (se tiver tampinha lá, vai para o lado). @param {Race} R @param {Cap} me @param {{x:number,y:number,a:number}} p */
function freeSpot(R, me, p) {
  const nx = -Math.sin(p.a), ny = Math.cos(p.a);
  for (const off of [0, 1.1, -1.1, 2.2, -2.2, 0.55, -0.55, 1.65, -1.65]) {
    if (Math.abs(off) > R.T.half - CAP.r) continue;
    const x = p.x + nx * off, y = p.y + ny * off;
    if (R.caps.every((o) => o === me || o.out || Math.hypot(o.x - x, o.y - y) >= CAP.r * 2.05)) return { x, y };
  }
  return { x: p.x, y: p.y };
}

/** Distância total para vencer. @param {Race} R */
export const goal = (R) => R.T.length * R.T.def.laps;

/**
 * Peteleco na tampinha da vez. power de 0 a 1; dev = desvio (radianos) da mira.
 * @param {Race} R @param {number} angle @param {number} power @param {number} [dev]
 */
/** Quanto a tampinha com efeito vira (radianos por segundo, no máximo). */
export const CURL = 0.45;

/**
 * curl = efeito: −1 curva para a esquerda, +1 para a direita (de quem joga).
 * @param {Race} R @param {number} angle @param {number} power @param {number} [dev] @param {number} [curl]
 */
export function flick(R, angle, power, dev = 0, curl = 0) {
  if (R.phase !== 'aim') return;
  for (const c of R.caps) c.from = { x: c.x, y: c.y, s: c.s, progress: c.progress };
  const c = R.caps[R.turn];
  const a = angle + dev;
  const v = Math.max(0, Math.min(1, power)) * CAP.vmax * c.vmul;
  c.vx = Math.cos(a) * v;
  c.vy = Math.sin(a) * v;
  c.curl = curl;
  c.shots++;
  R.phase = 'moving';
  R.events.push({ e: 'flick', i: R.turn, v: power });
}

/** @param {Race} R @param {Cap} c @param {number} dt */
function slide(R, c, dt) {
  let sp = Math.hypot(c.vx, c.vy);
  if (sp < 1e-6) return;
  if (c.air > 0) {
    // no ar (depois do salto): não freia no chão, não treme
    c.air = Math.max(0, c.air - dt);
    c.x += c.vx * dt; c.y += c.vy * dt;
    if (c.air === 0) R.events.push({ e: 'land', i: R.caps.indexOf(c), x: c.x, y: c.y });
    return;
  }
  // subida freia, descida empurra (na direção da pista)
  const grade = gradeAt(R.T, c.s);
  if (grade) {
    const a = pointAt(R.T, c.s).a;
    c.vx -= Math.cos(a) * grade * dt;
    c.vy -= Math.sin(a) * grade * dt;
    sp = Math.hypot(c.vx, c.vy);
  }
  const surf = surfaceAt(R.T, c.x, c.y, c.s);
  // atrito de deslizar: freia sempre o mesmo tanto por segundo
  const ns = Math.max(0, sp - surf.friction * dt);
  // piso irregular: a tampinha desvia um pouquinho para os lados
  const turn = surf.wobble ? (R.rnd() - 0.5) * surf.wobble * c.grip * dt * 6 * Math.min(1, sp / 3) : 0;
  // efeito: curva suave para o lado escolhido, que some quando ela fica devagar
  const curve = c.curl ? c.curl * CURL * dt * Math.min(1, sp / 3) : 0;
  const ang = Math.atan2(c.vy, c.vx) + turn + curve;
  c.vx = Math.cos(ang) * ns;
  c.vy = Math.sin(ang) * ns;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  if (ns < CAP.stop) { c.vx = 0; c.vy = 0; }
}

/** Batida entre duas tampinhas (iguais): troca de velocidade na direção do choque. @param {Race} R @param {Cap} a @param {Cap} b */
function collide(R, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAP.r * 2;
  if (d >= min || d < 1e-6) return;
  const nx = dx / d, ny = dy / d;
  // a mais pesada se mexe menos
  const ia = 1 / a.mass, ib = 1 / b.mass;
  const push = (min - d) / (ia + ib);
  a.x -= nx * push * ia; a.y -= ny * push * ia;
  b.x += nx * push * ib; b.y += ny * push * ib;
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return;
  const j = (rel * (1 + CAP.bounce)) / (ia + ib);
  a.vx -= j * nx * ia; a.vy -= j * ny * ia;
  b.vx += j * nx * ib; b.vy += j * ny * ib;
  R.events.push({ e: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: rel });
}

/** Pedrinha no caminho: a tampinha quica. @param {Race} R @param {Cap} c */
function stones(R, c) {
  for (const s of R.T.def.stones || []) {
    const dx = c.x - s.x, dy = c.y - s.y;
    const d = Math.hypot(dx, dy), min = s.r + CAP.r;
    if (d >= min || d < 1e-6) continue;
    const nx = dx / d, ny = dy / d;
    c.x = s.x + nx * min; c.y = s.y + ny * min;
    const vn = c.vx * nx + c.vy * ny;
    if (vn < 0) {
      c.vx -= (1 + CAP.stoneBounce) * vn * nx; c.vy -= (1 + CAP.stoneBounce) * vn * ny;
      R.events.push({ e: 'stone', x: c.x, y: c.y, v: -vn });
    }
  }
}

/** Andou: atualiza a posição na volta (sem deixar atalho). @param {Race} R @param {Cap} c */
function track(R, c) {
  if (c.air > 0) return; // voando: só confere quando pousar
  const n = nearestNear(R.T, c.x, c.y, c.ni);
  c.ni = n.i;
  // só sai quando a tampinha passa INTEIRA da linha de giz
  if (n.dist > R.T.half + CAP.r) {
    if (!c.out) { c.out = true; R.events.push({ e: 'out', i: R.caps.indexOf(c), x: c.x, y: c.y }); }
    c.vx = 0; c.vy = 0; // parou fora da pista
    return;
  }
  const d = deltaS(R.T, c.s, n.s);
  // passou por uma rampa indo para a frente e rápido: decola
  const sp = Math.hypot(c.vx, c.vy);
  if (d > 0 && sp > 3) {
    for (const j of R.T.def.jumps || []) {
      const js = j.at * R.T.length;
      if (deltaS(R.T, c.s, js) >= 0 && deltaS(R.T, js, n.s) > 0) {
        c.air = c.airT = Math.min(0.9, sp * 0.075);
        R.events.push({ e: 'jump', i: R.caps.indexOf(c), x: c.x, y: c.y, v: sp });
      }
    }
  }
  c.progress += d;
  c.s = n.s;
}

/** @param {Race} R @param {number} dt */
export function step(R, dt) {
  if (R.phase !== 'moving') return;
  R.t += dt;
  const N = 4;
  for (let k = 0; k < N; k++) {
    const h = dt / N;
    for (const c of R.caps) if (!c.out) slide(R, c, h);
    for (let i = 0; i < R.caps.length; i++) for (let j = i + 1; j < R.caps.length; j++) {
      const a = R.caps[i], b = R.caps[j];
      // na área da largada ninguém bate (todo mundo sai junto, sem se atrapalhar)
      if (!a.out && !b.out && !a.done && !b.done && !a.air && !b.air && !(a.progress < START_ZONE && b.progress < START_ZONE)) collide(R, a, b);
    }
    for (const c of R.caps) { if (!c.out) { if (!c.air) stones(R, c); track(R, c); } }
  }
  if (R.caps.every((c) => c.out || (c.vx === 0 && c.vy === 0 && !c.air))) {
    // a tela pode pedir para conferir (replay) antes de devolver quem saiu
    if (R.review && R.caps.some((c) => c.out)) R.phase = 'review';
    else settle(R);
  }
}

/** Depois do replay: devolve quem saiu e segue o jogo. @param {Race} R */
export function finishReview(R) {
  if (R.phase === 'review') settle(R);
}

/** Todas pararam: quem saiu volta, confere a chegada e passa a vez. @param {Race} R */
function settle(R) {
  // quem parou dentro da pista e passou de uma bandeirinha guarda ela
  R.caps.forEach((c, i) => {
    if (c.out) return;
    const L = R.T.length, K = R.checkpoints.length + 1; // a largada conta como bandeirinha 0
    const reached = Math.floor((c.progress + 1e-6) / L) * K + R.checkpoints.filter((q) => (c.progress % L) >= q.s).length;
    if (reached > c.cpN && c.progress < goal(R)) {
      c.cpN = reached;
      const k = reached % K, lap = Math.floor(reached / K);
      const q = k === 0 ? pointAt(R.T, 0.6) : R.checkpoints[k - 1];
      const s = k === 0 ? 0.6 : q.s;
      c.cp = { x: q.x, y: q.y, s, progress: lap * L + s };
      R.events.push({ e: 'checkpoint', i, x: q.x, y: q.y });
    }
  });
  // quem saiu volta para a última bandeirinha que passou
  for (const c of R.caps) {
    if (c.out) {
      c.outs++;
      const p = freeSpot(R, c, { ...pointAt(R.T, c.cp.s), x: c.cp.x, y: c.cp.y });
      Object.assign(c, { x: p.x, y: p.y, s: c.cp.s, progress: c.cp.progress, out: false, vx: 0, vy: 0, air: 0, ni: nearest(R.T, p.x, p.y).i });
      R.events.push({ e: 'back', i: R.caps.indexOf(c) });
    }
  }
  const g = goal(R);
  R.caps.forEach((c, i) => {
    if (!c.done && c.progress >= g) {
      c.done = true;
      R.pending.push(i);
      R.events.push({ e: 'finish', i });
    }
  });
  // a rodada termina para todos (todo mundo dá o mesmo número de petelecos);
  // quem cruzou na mesma rodada fica na frente quem passou mais da linha
  const prev = R.turn;
  let next = prev;
  do { next = (next + 1) % R.caps.length; } while (next !== prev && R.caps[next].done);
  const allDone = R.caps.every((c) => c.done);
  const roundOver = next <= prev || allDone;
  if (roundOver && R.pending.length) {
    R.pending.sort((a, b) => R.caps[b].progress - R.caps[a].progress);
    for (const i of R.pending) { R.order.push(i); R.events.push({ e: 'placed', i, pos: R.order.length }); }
    R.pending = [];
    if (R.winner < 0) R.winner = R.order[0];
  }
  // quando parar: no 1º que chega ('first'), quando as pessoas chegarem
  // ('humans'; as tampinhas do computador que faltam são simuladas depois)
  // ou quando todos chegarem ('all')
  const humans = R.caps.filter((c) => !c.cpu);
  const stop = allDone
    || (roundOver && R.order.length > 0 && (R.until === 'first' || (R.until === 'humans' && (humans.length === 0 || humans.every((c) => c.done)))));
  if (stop) {
    R.phase = 'end';
    R.events.push({ e: 'end', i: R.winner });
    return;
  }
  R.turn = next;
  if (roundOver) R.round++;
  R.phase = 'aim';
  R.events.push({ e: 'turn', i: R.turn });
}

/**
 * Depois que as pessoas chegaram: simula rapidinho as tampinhas do
 * computador que faltam, para a classificação ficar completa.
 * @param {Race} R @param {(R: Race) => { angle: number, power: number, dev: number }} shot
 */
export function finishRest(R, shot) {
  if (R.caps.every((c) => c.done)) return;
  R.until = 'all';
  R.review = false;
  R.events.length = 0;
  R.turn = R.caps.findIndex((c) => !c.done);
  R.phase = 'aim';
  const phase = () => /** @type {string} */ (R.phase);
  for (let k = 0; k < 400 && phase() !== 'end'; k++) {
    if (phase() === 'aim') { const s = shot(R); flick(R, s.angle, s.power, s.dev); }
    for (let f = 0; f < 1500 && phase() === 'moving'; f++) step(R, 1 / 30);
    R.events.length = 0;
  }
  // quem nem assim chegou fica atrás, pela distância (ver standings)
}

/** Classificação: quem chegou, depois quem andou mais. @param {Race} R */
export function standings(R) {
  const rest = R.caps.map((c, i) => ({ i, c, p: c.progress })).filter((o) => !R.order.includes(o.i)).sort((a, b) => b.p - a.p);
  return [...R.order.map((i) => ({ i, c: R.caps[i], p: R.caps[i].progress })), ...rest];
}

/** Copia a corrida para testar um peteleco sem mexer na de verdade. @param {Race} R @param {number} seed */
export function clone(R, seed) {
  return { ...R, caps: R.caps.map((c) => ({ ...c, from: { ...c.from }, cp: { ...c.cp } })), events: [], rnd: rng(seed), order: [...R.order], pending: [...R.pending] };
}

/**
 * Simula um peteleco até tudo parar. Devolve onde a tampinha da vez parou,
 * quanto andou e se saiu da pista.
 * @param {Race} R @param {number} angle @param {number} power @param {number} [seed]
 */
export function simulate(R, angle, power, seed = 7) {
  const S = clone(R, seed);
  const i = S.turn;
  flick(S, angle, power);
  for (let k = 0; k < 900 && S.phase === 'moving'; k++) step(S, 1 / 60);
  const out = S.events.some((e) => e.e === 'out' && e.i === i);
  const c = S.caps[i];
  return { out, gain: c.progress - R.caps[i].progress, x: c.x, y: c.y, finished: S.winner === i, edge: out ? 0 : R.T.half - nearest(R.T, c.x, c.y).dist, race: S };
}
