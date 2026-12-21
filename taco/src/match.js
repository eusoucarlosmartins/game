// match.js — a partida de taco (sem tela). Duas duplas: uma rebate (defende as
// casinhas com o taco), a outra arremessa e pega. Fases:
//   aim   → o arremessador escolhe mira, força e efeito
//   pitch → a bola vai até a casinha; o rebatedor tenta acertar no tempo certo
//   play  → bola rebatida: os rebatedores cruzam (pontos), os outros buscam
//   dead  → jogada acabou (pausa curta) → próximo arremesso ou troca
//   over  → alguém chegou nos pontos
import { VENUE_BY_ID, groundAt, bounds } from './venues.js';

export const G = 9.8;
export const BALL_R = 0.035;
export const CASINHA = { r: 0.2, h: 0.6 };
/**
 * Rebatida: o ponto ideal fica IDEAL metros à frente da casinha. A qualidade
 * depende de onde a bola está quando o taco bate (metros antes/depois do ideal):
 * dá a mesma sensação com bola lenta ou rápida e nunca "depois da casinha".
 */
export const IDEAL = 1.4;
export const WINDOW = { perfect: 0.5, good: 1.0, ok: 1.4, tip: 1.4 };
export const LATE = { perfect: 0.5, good: 0.85, ok: 1.12 };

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
 * Melhorias de cada dupla (1 = normal).
 * @typedef {{ bat: number, window: number, arm: number, curve: number, run: number, glove: number }} Gear
 * @typedef {{ name: string, color: string, players: [string, string], cpu: number, gear?: Partial<Gear> }} TeamDef
 * Perca (bola perdida em lugar difícil): quem rebateu ganha `perca` pontos; 0 = vence o jogo na hora.
 * @typedef {{ target: number, perCross: number, faltas: number, catchSwap: boolean, bonus: boolean, perca: number }} Rules
 */
export const DEFAULT_RULES = /** @type {Rules} */ ({ target: 10, perCross: 2, faltas: 3, catchSwap: true, bonus: true, perca: 4 });
const GEAR0 = { bat: 1, window: 1, arm: 1, curve: 1, run: 1, glove: 1 };

/**
 * @param {string} venueId @param {[TeamDef, TeamDef]} teams @param {Partial<Rules>} [rules] @param {number} [seed]
 */
export function newMatch(venueId, teams, rules = {}, seed = 1) {
  const V = VENUE_BY_ID[venueId] || VENUE_BY_ID.quintal;
  const m = {
    V, rules: { ...DEFAULT_RULES, ...rules },
    teams: teams.map((t) => ({ ...t, gear: { ...GEAR0, ...(t.gear || {}) } })),
    bat: 0, score: [0, 0], faltas: 0, toward: /** @type {0 | 1} */ (0), // casinha alvo do próximo arremesso (0 = A, 1 = B)
    phase: /** @type {'aim' | 'pitch' | 'play' | 'dead' | 'over'} */ ('aim'),
    t: 0, timer: 0, winner: -1, swapNext: false, rnd: rng(seed), fieldMul: 1,
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, curve: 0, bounced: false, rolling: false, hit: false, still: false },
    pitch: { tIdeal: 0, t: 0, swingT: /** @type {number | null} */ (null), effect: 'reta', contact: { x: 0, y: 0, z: 0 }, done: false, quality: '', hard: 1, fire: false },
    run: { crossing: false, ct: 0, crossings: 0, side: 0 },
    fielders: [{ x: 0, y: 0, home: 0 }, { x: 0, y: 0, home: 1 }],
    owner: -1, pickT: 0, used: /** @type {Set<string>} */ (new Set()), thrown: /** @type {null | { base: 0 | 1, t: number, T: number, x0: number, y0: number, miss?: boolean }} */ (null),
    stats: [{ hits: 0, crosses: 0, outs: 0 }, { hits: 0, crosses: 0, outs: 0 }],
    /** @type {{ e: string, team?: number, pts?: number, say?: string, x?: number, y?: number, q?: string }[]} */
    events: [],
  };
  placeFielders(m);
  return m;
}
/** @typedef {ReturnType<typeof newMatch>} Match */

/** Posição da casinha. @param {Match} m @param {0 | 1} base */
export const baseY = (m, base) => (base === 0 ? 0 : m.V.L);
/** Direção "para a frente" a partir da base alvo (rumo ao arremessador). @param {0 | 1} base */
const fwd = (base) => (base === 0 ? 1 : -1);

/** Quem arremessa fica atrás da outra base; quem pega, atrás da casinha alvo. @param {Match} m */
function placeFielders(m) {
  const tb = m.toward, ob = /** @type {0 | 1} */ (1 - tb);
  m.fielders[0] = { x: 0.6, y: baseY(m, ob) - fwd(tb) * -1.2, home: ob };
  m.fielders[1] = { x: -0.8, y: baseY(m, tb) - fwd(tb) * 2.2, home: tb };
}

/** Time que arremessa. @param {Match} m */
export const bowlTeam = (m) => 1 - m.bat;

/**
 * Arremesso. aimX = onde mira (lado, em metros, 0 = no meio da casinha);
 * power de 0 a 1; dev = desvio (radianos) de quem errou o verde;
 * effect: 'reta' | 'quicada' | 'curva-esq' | 'curva-dir'.
 * perfect = acertou o verde (sem desvio).
 * @param {Match} m @param {{ aimX: number, power: number, dev?: number, effect?: string, perfect?: boolean }} o
 */
export function throwBall(m, o) {
  // quanto mais forte, mais difícil de rebater; força alta + mira no verde = bola difícil
  if (m.phase !== 'aim') return;
  const tb = m.toward, dir = fwd(tb);
  const gear = m.teams[bowlTeam(m)].gear;
  const x0 = 0.3, y0 = baseY(m, /** @type {0 | 1} */ (1 - tb)) + dir * 1.0, z0 = 1.25;
  const ty = baseY(m, tb), tx = o.aimX;
  const V = (7 + Math.max(0, Math.min(1, o.power)) * 9) * gear.arm;
  const dist = Math.hypot(tx - x0, ty - y0);
  const T = dist / V;
  const effect = o.effect || 'reta';
  const curve = effect === 'curva-esq' ? -3.2 * gear.curve : effect === 'curva-dir' ? 3.2 * gear.curve : 0;
  // direção com o desvio do arremesso; a curva já entra na conta da mira
  const a = Math.atan2(ty - y0, tx - x0) + (o.dev || 0);
  let vx = Math.cos(a) * V;
  const vy = Math.sin(a) * V;
  vx -= (curve * T) / 2; // compensa a curva para chegar na mira
  // altura: reta chega na altura da casinha; quicada bate no chão antes
  const zt = effect === 'quicada' ? 0 : 0.35;
  const Tz = effect === 'quicada' ? T * 0.62 : T;
  const vz = (zt - z0 + (G * Tz * Tz) / 2) / Tz;
  Object.assign(m.ball, { x: x0, y: y0, z: z0, vx, vy, vz, curve, bounced: false, rolling: false, hit: false, still: false });
  const pw = Math.max(0, Math.min(1, o.power));
  const hard = (1.2 - 0.4 * pw) * (o.perfect && pw > 0.7 ? 0.8 : 1);
  m.pitch = { tIdeal: 0, t: 0, swingT: null, effect, contact: { x: 0, y: 0, z: 0 }, done: false, quality: '', hard, fire: !!o.perfect && pw > 0.85 };
  // instante ideal: a bola a IDEAL metros da casinha
  const sim = { ...m.ball };
  const yC = ty + dir * IDEAL;
  for (let t = 0; t < 4; t += 1 / 240) {
    flyStep(m, sim, 1 / 240, true);
    if ((sim.y - yC) * dir <= 0) { m.pitch.tIdeal = t; m.pitch.contact = { x: sim.x, y: sim.y, z: sim.z }; break; }
  }
  m.phase = 'pitch';
  m.events.push({ e: 'throw', team: bowlTeam(m) });
}

/** O rebatedor bate o taco agora. @param {Match} m */
export function swing(m) {
  if (m.phase === 'pitch' && m.pitch.swingT === null) m.pitch.swingT = m.pitch.t;
}

/** Os rebatedores começam a cruzar (cada cruzada completa vale pontos). @param {Match} m */
export function cross(m) {
  if (m.phase === 'play' && !m.run.crossing && m.thrown === null) {
    m.run.crossing = true;
    m.run.ct = 0;
    m.events.push({ e: 'run', team: m.bat });
  }
}

/** Tempo de uma cruzada. @param {Match} m */
export const crossTime = (m) => m.V.L / (5.2 * m.teams[m.bat].gear.run) + 0.3;

/** Física da bola no ar (com curva no arremesso). @param {Match} m @param {any} b @param {number} dt @param {boolean} pitching */
function flyStep(m, b, dt, pitching) {
  if (pitching && b.curve && b.z > 0.02) b.vx += b.curve * dt;
  b.vz -= G * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (b.z <= 0) {
    b.z = 0;
    const gr = groundAt(m.V, b.x, b.y);
    if (b.vz < -1.2) {
      b.vz = -b.vz * gr.bounce;
      b.vx *= gr.skid; b.vy *= gr.skid;
      b.bounced = true;
    } else {
      // rolando: freia conforme o chão
      b.vz = 0;
      b.rolling = true;
      const sp = Math.hypot(b.vx, b.vy);
      const ns = Math.max(0, sp - gr.roll * dt);
      if (sp > 0) { b.vx *= ns / sp; b.vy *= ns / sp; }
      if (ns < 0.05) { b.vx = 0; b.vy = 0; b.still = true; }
    }
  }
}

/**
 * Qualidade da rebatida. e = metros entre a bola e o ponto ideal na hora do
 * taco (positivo = cedo, a bola ainda vinha; negativo = tarde).
 * @param {number} e @param {number} wmul janela maior com a pegada melhorada
 */
export function quality(e, wmul = 1) {
  if (e >= 0) {
    if (e <= WINDOW.perfect * wmul) return 'perfeita';
    if (e <= WINDOW.good * wmul) return 'boa';
    if (e <= WINDOW.ok * wmul) return 'fraca';
    return 'errou';
  }
  const a = -e;
  if (a <= LATE.perfect * wmul) return 'perfeita';
  if (a <= LATE.good * wmul) return 'boa';
  if (a <= Math.min(LATE.ok * wmul, IDEAL - 0.15)) return 'fraca';
  if (a < IDEAL) return 'para-tras';
  return 'errou';
}

/** A bola é rebatida: direção pelo tempo (cedo puxa para um lado, tarde para o outro). @param {Match} m @param {number} d @param {string} q */
function hitBall(m, d, q) {
  const tb = m.toward, dir = fwd(tb);
  const gear = m.teams[m.bat].gear;
  const r = m.rnd;
  const wmul = gear.window;
  const side = Math.max(-1, Math.min(1, d / (WINDOW.ok * wmul)));
  const spread = q === 'perfeita' ? 0.05 : q === 'boa' ? 0.15 : 0.3;
  const ang = Math.atan2(dir, 0) + side * 1.25 * dir + (r() - 0.5) * spread;
  const power = q === 'perfeita' ? 1 : q === 'boa' ? 0.78 : 0.45;
  const speed = (7 + 11 * power) * gear.bat * m.V.hit;
  let la; // ângulo de subida
  if (q === 'perfeita') la = (15 + r() * 20) * (Math.PI / 180);
  else if (q === 'boa') la = (8 + r() * 32) * (Math.PI / 180);
  else la = (r() < 0.65 ? 3 + r() * 9 : 50 + r() * 15) * (Math.PI / 180);
  const b = m.ball;
  Object.assign(b, { x: b.x, y: b.y, z: Math.max(0.3, b.z), curve: 0, bounced: false, rolling: false, hit: true, still: false });
  b.vx = Math.cos(ang) * Math.cos(la) * speed;
  b.vy = Math.sin(ang) * Math.cos(la) * speed;
  b.vz = Math.sin(la) * speed;
  m.phase = 'play';
  m.run = { crossing: false, ct: 0, crossings: 0, side: m.run.side };
  m.owner = -1; m.thrown = null; m.pickT = 0; m.used = new Set();
  m.stats[m.bat].hits++;
  m.events.push({ e: 'hit', team: m.bat, q });
}

/** Encerra a jogada (pausa curta). Se `out`, troca quem rebate. @param {Match} m @param {string} why @param {boolean} out */
function endPlay(m, why, out = false) {
  if (m.phase === 'dead' || m.phase === 'over') return;
  m.phase = 'dead';
  m.timer = 1.6;
  m.run.crossing = false;
  if (out) { m.swapNext = true; m.stats[m.bat].outs++; }
  m.events.push({ e: 'dead', say: why, team: m.bat });
}

/** Pontos para (ou contra) quem rebate. @param {Match} m @param {number} pts @param {string} say @param {number} x @param {number} y */
function addPoints(m, pts, say, x, y) {
  const before = m.score[m.bat];
  m.score[m.bat] = Math.max(0, before + pts);
  m.events.push({ e: pts >= 0 ? 'bonus' : 'penalty', team: m.bat, pts, say, x, y });
  if (m.score[m.bat] >= m.rules.target) finish(m, m.bat);
}

/** @param {Match} m @param {number} team */
function finish(m, team) {
  if (m.phase === 'over') return;
  m.phase = 'over';
  m.winner = team;
  m.events.push({ e: 'over', team });
}

/**
 * Perca: a bola rebatida foi parar num lugar difícil de buscar. Como nas
 * regras de rua, quem rebateu ganha pontos (ou vence, se combinado).
 * @param {Match} m @param {string} say @param {number} x @param {number} y
 */
function perca(m, say, x, y) {
  m.events.push({ e: 'perca', team: m.bat, x, y, say });
  if (!m.rules.perca) { m.score[m.bat] = Math.max(m.score[m.bat], m.rules.target); finish(m, m.bat); return; }
  addPoints(m, m.rules.perca, `${say} +${m.rules.perca}`, x, y);
  endPlay(m, `${say} +${m.rules.perca}`);
}

/** Bola contra obstáculos e limites do campo. @param {Match} m */
function collide(m) {
  const b = m.ball;
  for (const o of m.V.obstacles) {
    if (b.z > o.z || b.z < (o.zMin || 0)) continue;
    let inside = false, nx = 0, ny = 0;
    if (o.r) {
      const dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy);
      if (d < o.r) { inside = true; nx = dx / (d || 1); ny = dy / (d || 1); }
    } else if (o.w && o.h) {
      const dx = b.x - o.x, dy = b.y - o.y;
      if (Math.abs(dx) < o.w / 2 && Math.abs(dy) < o.h / 2) {
        inside = true;
        if (o.w / 2 - Math.abs(dx) < o.h / 2 - Math.abs(dy)) nx = Math.sign(dx); else ny = Math.sign(dy);
      }
    }
    if (!inside) continue;
    if (o.effect === 'bounce') {
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) { b.vx -= 1.6 * vn * nx; b.vy -= 1.6 * vn * ny; b.vx *= 0.7; b.vy *= 0.7; }
      if (o.r) { b.x = o.x + nx * (o.r + 0.01); b.y = o.y + ny * (o.r + 0.01); } else { b.x += nx * 0.05; b.y += ny * 0.05; }
      m.events.push({ e: 'thud', x: b.x, y: b.y });
      continue;
    }
    if (o.effect === 'bonus') {
      // cada bônus vale uma vez por jogada
      if (m.rules.bonus && !m.used.has(o.id)) { m.used.add(o.id); addPoints(m, o.pts || 0, o.say || '', b.x, b.y); }
      continue;
    }
    if (o.effect === 'penalty') { addPoints(m, -(o.pts || 0), o.say || '', b.x, b.y); endPlay(m, o.say || ''); return; }
    if (o.effect === 'perca') { perca(m, o.say || 'PERCA!', b.x, b.y); return; }
    if (o.effect === 'stuck') { m.events.push({ e: 'stuck', say: o.say, x: b.x, y: b.y }); endPlay(m, o.say || ''); return; }
  }
  const B = bounds(m.V);
  /** @type {[boolean, keyof typeof m.V.sides, number, number][]} */
  const sides = [[b.x < B.x0, 'left', 1, 0], [b.x > B.x1, 'right', -1, 0], [b.y < B.y0, 'bottom', 0, 1], [b.y > B.y1, 'top', 0, -1]];
  for (const [out, key, nx, ny] of sides) {
    if (!out) continue;
    const s = m.V.sides[key];
    if (s.kind === 'wall' && !(s.h && b.z > s.h)) {
      // bate na parede e volta
      if (nx) { b.vx = Math.abs(b.vx) * nx * 0.55; b.x = nx > 0 ? B.x0 : B.x1; }
      if (ny) { b.vy = Math.abs(b.vy) * ny * 0.55; b.y = ny > 0 ? B.y0 : B.y1; }
      m.events.push({ e: 'thud', x: b.x, y: b.y });
      continue;
    }
    if (s.kind === 'far') {
      // bolão: só vale passando PELO ALTO; rasteira bate na beirada e volta
      if (m.ball.hit && b.z > 0.8) { addPoints(m, s.pts || 0, s.say || '', b.x, b.y); endPlay(m, s.say || ''); return; }
      if (nx) { b.vx = Math.abs(b.vx) * nx * 0.4; b.x = nx > 0 ? B.x0 : B.x1; }
      if (ny) { b.vy = Math.abs(b.vy) * ny * 0.4; b.y = ny > 0 ? B.y0 : B.y1; }
      continue;
    }
    // por cima do muro ou no mar: perca (bola perdida): ponto para quem rebateu
    if (m.ball.hit) { perca(m, s.say || 'PERCA!', b.x, b.y); return; }
    endPlay(m, 'Bola perdida.');
    return;
  }
}

/** Para onde a bola vai (simulando à frente). @param {Match} m @param {number} T */
export function predict(m, T) {
  const sim = { ...m.ball };
  const pts = [];
  for (let t = 0; t < T; t += 0.05) {
    flyStep(m, sim, 0.05, false);
    pts.push({ t: t + 0.05, x: sim.x, y: sim.y, z: sim.z, bounced: sim.bounced });
    if (sim.still) break;
  }
  return pts;
}

/** Quem pega a bola corre até ela; o outro fica na base esperando. @param {Match} m @param {number} dt */
function fielding(m, dt) {
  const team = m.teams[bowlTeam(m)];
  const speed = 5.7 * team.gear.glove ** 0.3 * (m.fieldMul || 1);
  const b = m.ball;
  if (m.owner < 0 && !m.thrown) {
    // escolhe quem chega primeiro na bola (olhando para onde ela vai)
    const path = predict(m, 4);
    let best = 0, bestT = Infinity, target = { x: b.x, y: b.y };
    m.fielders.forEach((f, i) => {
      for (const p of path) {
        const tt = Math.hypot(p.x - f.x, p.y - f.y) / speed;
        if (tt <= p.t || p === path[path.length - 1]) {
          const tot = Math.max(tt, p.t);
          if (tot < bestT) { bestT = tot; best = i; target = p; }
          break;
        }
      }
    });
    m.fielders.forEach((f, i) => {
      const goal = i === best ? target : { x: 0.6 * (i ? -1 : 1), y: baseY(m, /** @type {0 | 1} */ (f.home)) };
      const dx = goal.x - f.x, dy = goal.y - f.y, d = Math.hypot(dx, dy);
      const st = Math.min(d, speed * dt);
      if (d > 0.01) { f.x += (dx / d) * st; f.y += (dy / d) * st; }
    });
    // pegar no ar (sem quicar): troca quem rebate
    const f = m.fielders[best];
    const d = Math.hypot(f.x - b.x, f.y - b.y);
    if (b.hit && !b.bounced && b.z < 2.2 && b.z > 0.05 && d < 0.7 * team.gear.glove) {
      const chance = team.cpu ? 0.5 + 0.1 * team.cpu : 0.65;
      if (m.rnd() < Math.min(0.95, chance * team.gear.glove)) {
        m.events.push({ e: 'catch', team: bowlTeam(m), x: b.x, y: b.y });
        if (m.rules.catchSwap) { endPlay(m, 'Pegou no ar! Troca!', true); return; }
      }
      b.bounced = true; // escapou da mão
      b.vx *= 0.3; b.vy *= 0.3;
    }
    if ((b.z < 0.35 && Math.hypot(b.vx, b.vy) < 10 && d < 0.7) || (b.still && d < 0.7)) { m.owner = best; m.pickT = 0.35; }
    return;
  }
  if (m.owner >= 0) {
    // pegou: um tempinho para firmar a bola e joga na casinha mais perto
    const f = m.fielders[m.owner];
    b.x = f.x; b.y = f.y; b.z = 1; b.vx = b.vy = b.vz = 0;
    m.pickT -= dt;
    if (m.pickT <= 0) {
      const base = /** @type {0 | 1} */ (Math.abs(f.y - baseY(m, 0)) < Math.abs(f.y - baseY(m, 1)) ? 0 : 1);
      const dist = Math.hypot(f.x, f.y - baseY(m, base));
      // de longe, às vezes erra a casinha (a bola passa e a jogada continua)
      const miss = dist > 6 && m.rnd() < Math.min(0.45, (dist - 6) / 30) / team.gear.arm;
      m.thrown = { base, t: 0, T: 0.2 + dist / (17 * team.gear.arm), x0: f.x, y0: f.y, miss };
      m.owner = -1;
      m.events.push({ e: 'return', team: bowlTeam(m) });
    }
    return;
  }
  if (m.thrown) {
    const th = m.thrown;
    th.t += dt;
    const k = Math.min(1, th.t / th.T);
    b.x = th.x0 * (1 - k); b.y = th.y0 + (baseY(m, th.base) - th.y0) * k; b.z = 1 + Math.sin(k * Math.PI) * 1.5;
    if (k >= 1 && th.miss) {
      // errou a casinha: a bola passa direto e rola; a jogada continua
      const dx = -th.x0, dy = baseY(m, th.base) - th.y0, d = Math.hypot(dx, dy) || 1;
      Object.assign(b, { x: 0.6 * Math.sign(m.rnd() - 0.5), y: baseY(m, th.base), z: 0.3, vx: (dx / d) * 7, vy: (dy / d) * 7, vz: 0, bounced: true, rolling: true, still: false });
      m.thrown = null;
      m.events.push({ e: 'overthrow', x: b.x, y: b.y });
      return;
    }
    if (k >= 1) {
      // a bola chegou na casinha: se alguém está no meio da cruzada, derrubou!
      if (m.run.crossing) { m.events.push({ e: 'runout', team: bowlTeam(m) }); endPlay(m, 'Derrubou a casinha na corrida! Troca!', true); }
      else endPlay(m, 'Bola de volta.');
    }
  }
}

/** Rebatedores cruzando os tacos. @param {Match} m @param {number} dt */
function running(m, dt) {
  if (!m.run.crossing) return;
  m.run.ct += dt;
  if (m.run.ct >= crossTime(m)) {
    m.run.crossing = false;
    m.run.crossings++;
    m.run.side = 1 - m.run.side;
    m.stats[m.bat].crosses++;
    m.score[m.bat] += m.rules.perCross;
    m.events.push({ e: 'cross', team: m.bat, pts: m.rules.perCross });
    if (m.score[m.bat] >= m.rules.target) finish(m, m.bat);
  }
}

/** Arremesso não rebatido: confere a casinha e a bola passando. @param {Match} m */
function pitchStep(m, dt) {
  const b = m.ball, tb = m.toward, dir = fwd(tb), ty = baseY(m, tb);
  const P = m.pitch;
  P.t += dt;
  const gear = m.teams[m.bat].gear;
  // o taco bateu agora: vê onde a bola está
  if (!P.done && P.swingT !== null) {
    P.done = true;
    const e = (b.y - (ty + dir * IDEAL)) * dir;
    const q = quality(e, gear.window * P.hard);
    const reach = Math.abs(b.x) < 1.1 && b.z < 1.7 && (b.y - ty) * dir > 0;
    P.quality = reach ? q : 'errou';
    P.contact = { x: b.x, y: b.y, z: b.z };
    if (reach && (q === 'perfeita' || q === 'boa' || q === 'fraca')) { hitBall(m, e, q); return; }
    if (reach && q === 'para-tras') {
      m.faltas++;
      m.events.push({ e: 'tras', team: m.bat, pts: m.faltas });
      if (m.faltas >= m.rules.faltas) endPlay(m, `Para trás ${m.faltas}x! Troca!`, true);
      else endPlay(m, `Para trás! (${m.faltas} de ${m.rules.faltas})`);
      return;
    }
    m.events.push({ e: 'miss', team: m.bat });
  }
  const yPrev = b.y;
  flyStep(m, b, dt, true);
  // passou pela linha da casinha: bateu nela?
  if ((yPrev - ty) * dir > 0 && (b.y - ty) * dir <= 0) {
    if (Math.abs(b.x) < CASINHA.r + BALL_R && b.z < CASINHA.h) {
      m.events.push({ e: 'bowled', team: bowlTeam(m), x: b.x, y: ty });
      endPlay(m, 'Derrubou a casinha! Troca!', true);
      return;
    }
  }
  if ((b.y - ty) * dir < -2.5 || b.still) endPlay(m, 'Passou. Bola de volta.');
}

/** Avança a partida. @param {Match} m @param {number} dt */
export function step(m, dt) {
  if (m.phase === 'over' || m.phase === 'aim') return;
  m.t += dt;
  if (m.phase === 'pitch') { pitchStep(m, dt); return; }
  if (m.phase === 'play') {
    const N = 3;
    for (let k = 0; k < N && m.phase === 'play'; k++) {
      if (m.owner < 0 && !m.thrown) { flyStep(m, m.ball, dt / N, false); collide(m); }
      if (m.phase === 'play') fielding(m, dt / N);
      if (m.phase === 'play') running(m, dt / N);
    }
    // a bola parou longe e ninguém chegou ainda: segue até alguém pegar
    return;
  }
  if (m.phase === 'dead') {
    m.timer -= dt;
    if (m.timer <= 0) nextPitch(m);
  }
}

/** Próximo arremesso (ou troca de quem rebate). @param {Match} m */
function nextPitch(m) {
  if (m.swapNext) {
    m.bat = 1 - m.bat;
    m.faltas = 0;
    m.swapNext = false;
    m.events.push({ e: 'swap', team: m.bat });
  }
  m.toward = /** @type {0 | 1} */ (1 - m.toward);
  m.phase = 'aim';
  m.owner = -1; m.thrown = null;
  Object.assign(m.ball, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hit: false, still: false });
  placeFielders(m);
  m.events.push({ e: 'aim', team: bowlTeam(m) });
}

/**
 * Testa numa cópia: se começar a cruzar agora, dá tempo? (os que pegam a bola
 * correm `mul` vezes mais rápido na cópia, para ter margem de segurança)
 * @param {Match} m @param {number} mul
 */
export function crossIsSafe(m, mul = 1.1) {
  const c = /** @type {Match} */ ({
    ...m, ball: { ...m.ball }, fielders: m.fielders.map((f) => ({ ...f })), run: { ...m.run },
    thrown: m.thrown && { ...m.thrown, miss: false }, score: /** @type {[number, number]} */ ([...m.score]), events: [], rnd: () => 0.99,
    used: new Set(m.used), fieldMul: mul, stats: m.stats.map((q) => ({ ...q })),
  });
  const before = c.run.crossings;
  cross(c);
  for (let t = 0; t < crossTime(c) + 0.5 && c.phase === 'play'; t += 1 / 30) step(c, 1 / 30);
  return c.run.crossings > before && !c.swapNext;
}
