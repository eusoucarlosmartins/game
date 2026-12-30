// sim.js — a corrida: física do triciclo, carga, entregas e tempestade.
import { RAMPS, GAPS, PIECES, WIND, at, pose, locate, ground, road, half, verge, isOpen, near, around, drift, zoneAt, JOBS, RING, LENGTH, SEA } from './world.js';
import { tune } from './garage.js';

/** v0 a v1: velocidade da tempestade (m/s) do começo ao fim. gap: vantagem na largada. max: o quanto dá para abrir. */
export const LEVELS = {
  facil: { name: 'Fácil', v0: 13, v1: 18, gap: 160, max: 190, soft: 0.5, par: 135 },
  normal: { name: 'Normal', v0: 17, v1: 22, gap: 125, max: 135, soft: 1, par: 115 },
  dificil: { name: 'Difícil', v0: 21, v1: 26, gap: 95, max: 100, soft: 1.4, par: 100 },
};
/** @typedef {keyof typeof LEVELS} Level */
/** @typedef {{ v0: number, v1: number, gap: number, max: number, soft: number, par: number }} Rules */
/** Arranque com carga pesada. */
const HEAVY = 0.86;
/** aderência lateral, arrasto e força do motor em cada piso @type {Record<import('./world.js').Floor, [number, number, number]>} */
const FLOOR = { areia: [4.4, 1.5, 0.9], sal: [5.4, 0.8, 1], molhado: [4.8, 0.5, 1], concreto: [7.5, 0.5, 1], madeira: [6.5, 0.6, 1], agua: [1, 1, 0] };
const soft = (/** @type {string} */ f) => f === 'areia' || f === 'sal';
const G = 13; // gravidade um pouco forte: pulo mais seco
const VMAX = 34, REST = 0.32;
export const DT = 1 / 120;

/**
 * @typedef {{ e: string, v?: number, id?: number, x?: number, y?: number, z?: number }} Ev
 * @typedef {ReturnType<typeof newGame>} Game
 * @typedef {{ steer: number, gas: number, brake: boolean }} Input
 */
/** @param {Level} level @param {{ rules?: Rules, tuned?: import('./garage.js').Tuned, goal?: import('./courses.js').Mission }} [o] */
export function newGame(level, o = {}) {
  const p = at(12, 0), y = ground(12, 0).y + REST;
  return {
    level, L: /** @type {Rules} */ (o.rules || LEVELS[level]), M: o.tuned || tune(), goal: o.goal || 'cargas', coins: 0, got: /** @type {Set<number>} */ (new Set()), falls: 0, hits: 0, turbos: 0, gust: 0, warned: -1, /** peças já pagas */ over2: false, /** vezes que continuou depois de ser pego */ tries: 0,
    phase: /** @type {'larga' | 'corre' | 'resgate' | 'chegou' | 'pego'} */ ('larga'), time: 0, wait: 3,
    t: { x: p.x, y, z: p.z, yaw: p.a, vx: 0, vy: 0, vz: 0, spin: 0, pitch: 0, roll: 0, dp: 0, dr: 0, s: 12, off: 0, air: false, airTime: 0, drift: false, charge: 0, boost: 0, slip: 0, steer: 0, gas: 0, dist: 0, stuck: 0, floor: /** @type {import('./world.js').Floor} */ ('areia'), squash: 0 },
    storm: 12 - (o.rules || LEVELS[level]).gap, hold: 0, choke: 0,
    job: 0, carrying: false, cargo: 100, done: /** @type {{ id: string, cargo: number }[]} */ ([]), lost: /** @type {string[]} */ ([]),
    broken: /** @type {Set<number>} */ (new Set()), best: 12,
    save: { s: 12, job: 0, carrying: false, cargo: 100, time: 0 },
    events: /** @type {Ev[]} */ ([]),
  };
}
/** Velocidade para a frente (m/s). @param {Game} R */
export const speed = (R) => R.t.vx * Math.cos(R.t.yaw) + R.t.vz * Math.sin(R.t.yaw);
/** Vantagem sobre a tempestade (m). @param {Game} R */
export const lead = (R) => R.t.s - R.storm;
/** Próximo alvo. @param {Game} R */
export const target = (R) => { const j = JOBS[R.job]; return j ? (R.carrying ? j.to : j.from) : JOBS[JOBS.length - 1].to; };

/** Põe o triciclo parado na estrada, em pé. @param {Game} R @param {number} s @param {number} v */
function place(R, s, v) {
  const p = pose(s), t = R.t;
  Object.assign(t, { x: p.x, z: p.z, yaw: p.a, y: ground(s, 0).y + REST, vx: Math.cos(p.a) * v, vz: Math.sin(p.a) * v, vy: 0, spin: 0, pitch: 0, roll: 0, dp: 0, dr: 0, s, off: 0, air: false, airTime: 0, drift: false, charge: 0, boost: 0 });
}
/** Dano na carga. @param {Game} R @param {number} v */
function shake(R, v, pad = R.M.pad) { if (R.carrying) R.cargo = Math.max(0, R.cargo - v * R.L.soft * R.M.soft * pad * (JOBS[R.job]?.soft || 1)); }
/** @param {Game} R */
function checkpoint(R) { R.save = { s: Math.max(12, R.t.s - 4), job: R.job, carrying: R.carrying, cargo: R.cargo, time: R.time }; }

/** Continua do último ponto depois de ser pego. @param {Game} R */
export function retry(R) {
  Object.assign(R, { phase: 'larga', wait: 2, job: R.save.job, carrying: R.save.carrying, cargo: R.save.cargo, choke: 0, hold: 0, events: [] });
  place(R, R.save.s, 0);
  R.best = R.save.s;
  R.storm = R.save.s - R.L.gap;
  R.tries++;
}

/** Um passo de física. @param {Game} R @param {Input} I */
export function step(R, I) {
  const dt = DT, t = R.t, M = R.M;
  if (R.phase === 'larga') { R.wait -= dt; t.gas = I.gas; if (R.wait <= 0) { R.phase = 'corre'; if (R.M.hot) t.boost = 1.1; R.events.push({ e: 'vai' }); } return; }
  if (R.phase === 'resgate') {
    R.wait -= dt; R.time += dt; storm(R, dt);
    if (R.wait <= 0) { place(R, R.best, 9); R.phase = 'corre'; }
    return;
  }
  const over = R.phase !== 'corre', gas = over ? 0 : I.gas, brake = over || I.brake;
  if (!over) R.time += dt;
  t.steer += (Math.max(-1, Math.min(1, I.steer)) - t.steer) * Math.min(1, dt * 11);
  t.gas = gas;

  // ---- velocidade no plano do chão ----
  let c = Math.cos(t.yaw), n = Math.sin(t.yaw), f = t.vx * c + t.vz * n, l = -t.vx * n + t.vz * c;
  const g0 = ground(t.s, t.off), [grip0, drag0, pull0] = FLOOR[g0.floor], loose = soft(g0.floor), grip = grip0 * M.grip * (g0.floor === 'molhado' || g0.floor === 'madeira' ? M.wet : 1), drag = drag0 * (loose ? M.drag : 1), pull = pull0 * M.pull * (R.carrying && JOBS[R.job]?.heavy && !M.strong ? HEAVY : 1), onRoad = !t.air;
  t.floor = g0.floor;
  if (onRoad) {
    if (brake && !t.drift && Math.abs(t.steer) > 0.22 && f > 10 && !over) { t.drift = true; t.charge = 0; R.events.push({ e: 'derrapa' }); }
    if (t.drift && (!brake || f < 6)) {
      if (t.charge > 0.35) { t.boost = Math.min(1.7, 0.35 + t.charge * 0.85) * M.burst; R.turbos++; R.events.push({ e: 'turbo', v: t.boost }); }
      t.drift = false; t.charge = 0;
    }
    const top = M.top + (t.boost > 0 ? 8 : 0), push = t.drift ? Math.max(0.55, gas) : brake ? 0 : gas;
    f += (push * 12 * pull * Math.max(0, 1 - (f / top) ** 2) + (t.boost > 0 ? 9 : 0)) * dt;
    if (f > top) f -= (f - top) * 1.5 * dt;
    if (brake && !t.drift) f = f > 0.4 ? Math.max(0, f - 17 * dt) : over ? 0 : Math.max(-5, f - 6 * dt); // parado e freando: dá ré
    f -= Math.sign(f) * Math.min(Math.abs(f), (drag + 0.012 * f * f * (g0.floor === 'areia' ? 0.45 : 0.2)) * dt * (gas && !brake ? 0.6 : 1.6));
    // ladeira puxa
    f -= G * 0.8 * ((ground(t.s + 1, t.off).y - g0.y > 1 ? 0 : road(t.s + 1, t.off) - road(t.s, t.off)) * Math.cos(t.yaw - pose(t.s).a)) * dt;
    const hold = t.drift ? 1.5 : grip, was = l;
    l *= Math.exp(-hold * dt);
    if (t.drift) { f += Math.abs(was - l) * 0.75 * Math.sign(f || 1); t.charge += Math.min(1, Math.abs(l) / 6) * dt * M.charge; }
    const edge = Math.abs(t.off) - half(t.s);
    if (edge > 0 && isOpen(t.s)) f -= f * Math.min(1.6, edge * 0.25) * Math.min(1, M.drag) * dt; // areia fofa fora da trilha
  }
  if (t.boost > 0) t.boost -= dt;
  t.slip = l;
  const want = t.steer * Math.min(2.3, 19 / Math.max(5, Math.abs(f))) * Math.max(gas * 0.4, Math.min(1, Math.abs(f) / 5)) * (f < -0.5 ? -1 : 1) * (t.drift ? 1.6 : 1);
  t.spin += (want - t.spin) * Math.min(1, dt * (onRoad ? 9 : 1.5));
  t.yaw += t.spin * dt;
  if (onRoad) { t.vx = f * c - l * n; t.vz = f * n + l * c; }
  if (WIND && !over) gust(R, dt);

  // ---- anda, e bate no que for alto demais para subir ----
  const ox = t.x, oz = t.z, before = { s: t.s, off: t.off };
  t.x += t.vx * dt; t.z += t.vz * dt;
  let p = locate(t.x, t.z, t.s), g = ground(p.s, p.off);
  if (g.y > t.y - REST + 0.65) { // parede: lado de rampa ou beirada do buraco
    let hit = Math.hypot(t.vx, t.vz);
    if (g0.floor === 'agua') { t.vx *= -0.25; t.vz *= -0.25; } else {
      const free = (/** @type {number} */ s, /** @type {number} */ off) => ground(s, off).y <= t.y - REST + 0.65, a = pose(before.s).a, side = Math.sign(p.off - before.off);
      let nx = -Math.sin(a) * side, nz = Math.cos(a) * side; // lateral de rampa ou plataforma: desliza ao longo dela
      if (free(p.s, before.off)) p = { s: p.s, off: before.off };
      else { const e = Math.sign(p.s - before.s); nx = Math.cos(a) * e; nz = Math.sin(a) * e; p = free(before.s, p.off) ? { s: before.s, off: p.off } : { ...before }; }
      const q = at(p.s, p.off), out = Math.max(0, t.vx * nx + t.vz * nz); hit = out;
      t.x = q.x; t.z = q.z; g = ground(p.s, p.off); t.vx -= nx * out * 1.2; t.vz -= nz * out * 1.2; along(R, nx, nz);
    }
    if (hit > 3) { R.hits++; R.events.push({ e: 'bate', v: hit }); shake(R, hit * 0.7); }
  }
  t.s = p.s; t.off = p.off;
  ramps(R);
  walls(R);
  things(R);
  if (t.off !== p.off) walls(R); // um obstáculo não pode empurrar para dentro da mureta
  // última garantia: acelerando sem sair do lugar, volta para o meio da pista
  t.stuck = !over && gas > 0.5 && !brake && Math.hypot(t.vx, t.vz) < 1.2 ? t.stuck + dt : Math.max(0, t.stuck - dt * 3);
  if (t.stuck > 1.6) { place(R, clear(t.s), 4); R.events.push({ e: 'solta' }); return; }
  t.dist += Math.hypot(t.x - ox, t.z - oz) * Math.sign(f || 1);

  // ---- mola: só empurra, nunca puxa; por isso pula quando o chão some ----
  const gx = t.s + (t.vx * Math.cos(pose(t.s).a) + t.vz * Math.sin(pose(t.s).a)) * 0.05, ahead = ground(gx, t.off).y;
  const climb = Math.abs(ahead - g.y) < 0.8 ? (ahead - g.y) / 0.05 : 0, low = g.y + REST - t.y;
  t.vy -= G * dt;
  if (low > 0) {
    if (t.air && t.airTime > 0.12) {
      const hit = climb - t.vy;
      if (hit > 2.5) R.events.push({ e: 'pousa', v: hit });
      if (M.land) { if (t.airTime > 0.4) t.boost = Math.max(t.boost, 0.45); } else if (hit > 8.5) shake(R, (hit - 8.5) * 4);
    }
    t.vy += (low * 190 - (t.vy - climb) * 19) * dt;
    if (low > 0.3) { t.y = g.y + REST - 0.3; t.vy = Math.max(t.vy, climb); }
    t.air = false; t.airTime = 0;
  } else { t.airTime += dt; if (t.airTime > 0.05) t.air = true; }
  t.y += t.vy * dt;
  t.squash = Math.max(-0.12, Math.min(0.3, low));
  // inclinação do corpo: segue o chão com atraso; no ar, aponta para onde vai
  c = Math.cos(t.yaw); n = Math.sin(t.yaw);
  const slope = (/** @type {number} */ dx, /** @type {number} */ dz) => {
    const q = locate(t.x + dx, t.z + dz, t.s), r = locate(t.x - dx, t.z - dz, t.s), d = ground(q.s, q.off).y - ground(r.s, r.off).y;
    return Math.abs(d) > 1.2 ? 0 : d / 1.8;
  };
  const wp = t.air ? Math.atan2(t.vy, Math.max(8, Math.abs(f))) * 0.6 : Math.atan(slope(c * 0.9, n * 0.9)) + (gas - (brake ? 1.3 : 0)) * 0.035;
  const wr = t.air ? 0 : Math.atan(slope(-n * 0.9, c * 0.9)) + t.spin * f * 0.006;
  t.dp += ((wp - t.pitch) * 130 - t.dp * 15) * dt; t.pitch += t.dp * dt;
  t.dr += ((wr - t.roll) * 130 - t.dr * 13) * dt; t.roll += t.dr * dt;

  if (over) return;
  if (t.y < SEA + 0.3) { // caiu na água
    R.events.push({ e: 'agua', x: t.x, y: SEA, z: t.z });
    shake(R, 15);
    R.falls++; R.phase = 'resgate'; R.wait = 1.3;
    R.best = Math.max(12, t.s - 62);
    return;
  }
  pieces(R);
  jobs(R);
  storm(R, dt);
}

/** Rajada de vento de lado: avisa 1 s antes, sopra por 2 s. @param {Game} R @param {number} dt */
function gust(R, dt) {
  const span = 11 - 4 * WIND, k = Math.floor(R.time / span), at0 = R.time - k * span, dir = Math.sin(k * 12.7 + 3) > 0 ? 1 : -1, shelter = zoneAt(R.t.s).kind === 'patio';
  if (at0 > span - 3 && R.warned !== k && !shelter) { R.warned = k; R.events.push({ e: 'vento', v: dir }); }
  R.gust = at0 > span - 2 && !shelter ? dir * Math.sin(((at0 - span + 2) / 2) * Math.PI) : 0;
  const a = pose(R.t.s).a, push = R.gust * WIND * R.M.wind * 16 * dt;
  R.t.vx -= Math.sin(a) * push; R.t.vz += Math.cos(a) * push;
}
/** @param {Game} R */
function pieces(R) {
  const t = R.t;
  for (const p of around(PIECES, t.s, 5, 5)) if (!R.got.has(p.id) && Math.hypot(p.x - t.x, p.z - t.z) < R.M.pick && Math.abs(p.y + 0.8 - t.y) < 2.2) { R.got.add(p.id); R.coins++; R.events.push({ e: 'peca', id: p.id }); }
}

/** Quanto o triciclo ocupa para o lado de uma parede: 0,8 m de lado, 1,5 m de frente. @param {number} yaw @param {number} nx @param {number} nz direção da parede */
export function reach(yaw, nx, nz) {
  const u = Math.cos(yaw) * nx + Math.sin(yaw) * nz, v = Math.abs(Math.cos(yaw) * nz - Math.sin(yaw) * nx);
  return Math.max(1.5 * u + 0.22 * v, -0.35 * u + 0.8 * v, -1.1 * u + 0.8 * v, -1.42 * u + 0.45 * v);
}
/** Laterais e fundo das rampas e da plataforma, para quem está embaixo. @param {Game} R */
function ramps(R) {
  const t = R.t;
  for (const r of RAMPS) {
    const end = r.s + r.len + (r.deck || 0), u = t.s - r.s, top = (/** @type {number} */ k) => road(t.s, t.off) + r.h * Math.min(1, k / r.len);
    if (u < 0 || t.s > end + 1.6 || t.y - REST > top(Math.min(u, end - r.s)) - 0.6) continue;
    const a = pose(t.s).a, d = t.off - r.off, side = Math.sign(d) || 1, sx = Math.sin(a) * side, sz = -Math.cos(a) * side; // para a rampa
    const lat = r.w + reach(t.yaw, sx, sz) - Math.abs(d), far = end + reach(t.yaw, -Math.cos(a), -Math.sin(a)) - t.s;
    if (lat <= 0 || far <= 0) continue;
    const back = t.s > end && Math.abs(d) < r.w, nx = back ? -Math.cos(a) : sx, nz = back ? -Math.sin(a) : sz, push = Math.min(0.06, back ? far : lat), out = t.vx * nx + t.vz * nz;
    t.x -= nx * push; t.z -= nz * push; Object.assign(t, locate(t.x, t.z, t.s)); along(R, nx, nz);
    if (out > 0) { t.vx -= nx * out * 1.2; t.vz -= nz * out * 1.2; if (out > 2) { R.events.push({ e: 'raspa', v: out }); shake(R, out * 0.5); } }
  }
}
/** Encostado e acelerando, o nariz vira para o lado livre, seguindo a parede. @param {Game} R @param {number} nx @param {number} nz direção da parede */
function along(R, nx, nz) {
  const t = R.t, into = Math.cos(t.yaw) * nx + Math.sin(t.yaw) * nz;
  if (into <= 0 || t.gas < 0.5) return;
  let turn = Math.sign(Math.cos(t.yaw) * nz - Math.sin(t.yaw) * nx) * -1; // para longe da parede
  if (into > 0.97) turn = Math.sign(Math.sin(pose(t.s).a - t.yaw)) || 1; // de frente: para o lado da estrada
  t.yaw += turn * (0.6 + into) * 1.6 * DT;
}
/** Lugar livre no meio da estrada, aqui ou um pouco antes. @param {number} s */
function clear(s) {
  for (let k = s; k > Math.max(12, s - 60); k -= 2) if (!near(k, 5, 9).some((o) => o.hard && Math.abs(o.off) < 4.5) && [-3, 0, 3, 6, 9].every((d) => ground(k + d, 0).floor === ground(k, 0).floor && ground(k + d, 0).floor !== 'agua' && Math.abs(ground(k + d, 0).y - road(k + d, 0)) < 0.1)) return k;
  return Math.max(12, s - 60);
}

/** Mureta dos lados; nas dunas, a areia só segura. @param {Game} R */
function walls(R) {
  const t = R.t, out0 = verge(t.s), dunes = out0 > 0, side = Math.sign(t.off) || 1, a = pose(t.s).a, w = dunes ? half(t.s) + out0 : Math.min(half(t.s), half(t.s + 1.5 * Math.cos(t.yaw - a))) - 0.15 - reach(t.yaw, -Math.sin(a) * side, Math.cos(a) * side); // onde a pista afunila, vale a largura no nariz
  if (Math.abs(t.off) <= w) return;
  const q = at(t.s, side * w), nx = -Math.sin(q.a) * side, nz = Math.cos(q.a) * side, out = t.vx * nx + t.vz * nz;
  t.x = q.x; t.z = q.z; t.off = side * w;
  along(R, nx, nz);
  if (out <= 0) return;
  t.vx -= nx * out * (dunes ? 1 : 1.25); t.vz -= nz * out * (dunes ? 1 : 1.25);
  if (dunes) return;
  t.vx *= 1 - Math.min(0.3, out * 0.02); t.vz *= 1 - Math.min(0.3, out * 0.02);
  if (out > 2) { R.events.push({ e: 'raspa', v: out }); shake(R, out * 0.5); }
}

/** @param {Game} R */
function things(R) {
  const t = R.t;
  for (const o of near(t.s, 6, 6)) {
    drift(o, R.time);
    if (R.broken.has(o.id) || t.y - REST > o.y + o.h - 0.1) continue;
    const c = Math.cos(o.a), n = Math.sin(o.a), dx = t.x - o.x, dz = t.z - o.z, u = dx * c + dz * n, w = -dx * n + dz * c;
    if (Math.hypot(u, w) > o.hl + o.hw + 1.6) continue;
    const round = o.kind === 'pedra' && Math.hypot(u, w) > 0.1; // pedra é redonda: o choque empurra para o lado
    const cu = round ? u / Math.hypot(u, w) * o.hl : Math.max(-o.hl, Math.min(o.hl, u)), cw = round ? w / Math.hypot(u, w) * o.hw : Math.max(-o.hw, Math.min(o.hw, w));
    let ru = u - cu, rw = w - cw, d = Math.hypot(ru, rw);
    if (d >= 1.55) continue;
    if (round) { d = Math.hypot(u, w) - o.hl; const m = Math.hypot(u, w); ru = u / m; rw = w / m; }
    else if (d < 1e-4) { // entrou no meio: sai pelo lado mais perto
      if (o.hl - Math.abs(u) < o.hw - Math.abs(w)) { ru = Math.sign(u) || 1; rw = 0; d = Math.abs(u) - o.hl; } else { ru = 0; rw = Math.sign(w) || 1; d = Math.abs(w) - o.hw; }
    } else { ru /= d; rw /= d; }
    const nx = ru * c - rw * n, nz = ru * n + rw * c, into = -(t.vx * nx + t.vz * nz), body = reach(t.yaw, -nx, -nz);
    if (d >= body) continue;
    if (!o.hard) {
      R.broken.add(o.id);
      t.vx *= o.kind === 'cone' ? 0.97 : 0.84; t.vz *= o.kind === 'cone' ? 0.97 : 0.84;
      R.events.push({ e: 'quebra', id: o.id, v: Math.max(0, into) });
      if (o.kind !== 'cone') shake(R, 4);
      continue;
    }
    t.x += nx * (body - d); t.z += nz * (body - d); along(R, -nx, -nz);
    if (into > 0) {
      const was = speed(R);
      t.vx += nx * into * 1.18; t.vz += nz * into * 1.18;
      // de raspão na pedra: desvia e segue com parte do embalo
      const now = speed(R), keep = round ? was * 0.6 * Math.min(1, (1 - into / was) * 3) : 0;
      if (now > 0.5 && now < keep) { t.vx *= keep / now; t.vz *= keep / now; }
      if (into > 2.5) { R.hits++; R.events.push({ e: 'bate', v: into }); shake(R, into * 1.1); }
    }
    Object.assign(t, locate(t.x, t.z, t.s));
  }
}

/** @param {Game} R */
function jobs(R) {
  const t = R.t, j = JOBS[R.job];
  if (!j) return;
  const goal = R.carrying ? j.to : j.from, last = R.job === JOBS.length - 1, reach = last ? 99 : RING;
  if (Math.abs(t.s - goal.s) < 5 && Math.abs(t.off - goal.off) < reach) {
    if (!R.carrying) { R.carrying = true; R.cargo = 100; R.events.push({ e: 'pega', id: R.job }); checkpoint(R); return; }
    R.done.push({ id: j.id, cargo: Math.round(R.cargo) });
    R.carrying = false; R.job++; R.hold = 2.5;
    R.events.push({ e: 'entrega', id: R.job - 1, v: R.cargo });
    if (last) { R.phase = 'chegou'; R.events.push({ e: 'fim' }); } else checkpoint(R);
  } else if (!last && t.s > goal.s + 26) { // passou direto: essa carga fica para trás
    R.lost.push(j.id); R.carrying = false; R.job++;
    R.events.push({ e: 'perdeu', id: R.job - 1 });
    checkpoint(R);
  }
}

/** @param {Game} R @param {number} dt */
function storm(R, dt) {
  const L = R.L;
  R.hold = Math.max(0, R.hold - dt);
  R.storm += (L.v0 + (L.v1 - L.v0) * Math.min(1, R.t.s / LENGTH)) * dt * (R.hold > 0 ? 0.15 : 1) * (1 - Math.min(0.24, R.tries * 0.08)); // a cada nova tentativa, um pouco mais devagar
  R.storm = Math.max(R.storm, R.t.s - L.max);
  R.choke = lead(R) < 4 ? R.choke + dt : Math.max(0, R.choke - dt * 2);
  if (R.choke > R.M.breath && R.phase === 'corre') { R.phase = 'pego'; R.events.push({ e: 'pego' }); }
}

/** Resultado: 1 estrela por chegar, 1 pela missão e 1 pelo tempo. @param {Game} R */
/** Como estão as duas estrelas que não são "chegar", no meio da corrida. ok: ainda dá; got: já garantida. @param {Game} R */
export function progress(R) {
  const n = JOBS.length, bad = R.lost.length + R.done.filter((d) => d.cargo < 70).length, need = Math.ceil(PIECES.length * 0.6);
  const task = R.goal === 'pecas' ? { text: `${Math.min(R.coins, need)}/${need} peças`, ok: R.coins + PIECES.filter((p) => p.s > R.t.s - 30 && !R.got.has(p.id)).length >= need, got: R.coins >= need }
    : R.goal === 'turbo' ? { text: `${Math.min(8, R.turbos)}/8 turbos`, ok: true, got: R.turbos >= 8 } : R.goal === 'limpa' ? { text: R.falls ? 'caiu na água' : `${R.hits}/3 batidas`, ok: R.hits <= 3 && !R.falls, got: false }
      : R.goal === 'resgate' ? { text: `${R.done.length}/${n} entregues`, ok: !R.lost.length, got: R.done.length === n }
        : R.goal === 'fragil' ? { text: `carga ${Math.round(R.cargo)}%, mín. 60%`, ok: !R.lost.length && Math.round(R.cargo) >= 60, got: false }
          : { text: `${R.done.filter((d) => d.cargo >= 70).length}/${n} inteiras`, ok: !bad && (!R.carrying || Math.round(R.cargo) >= 70), got: R.done.length === n && !bad };
  return { task, time: { ok: R.time <= R.L.par, left: Math.max(0, R.L.par - R.time) }, left: Math.max(0, LENGTH - 22 - R.t.s) };
}
export function result(R) {
  const good = R.done.filter((d) => d.cargo >= 70).length, fast = R.time <= R.L.par, won = R.phase === 'chegou';
  const task = R.goal === 'turbo' ? R.turbos >= 8 : R.goal === 'pecas' ? R.coins >= Math.ceil(PIECES.length * 0.6) : R.goal === 'limpa' ? R.hits <= 3 && !R.falls : R.goal === 'resgate' ? R.done.length === JOBS.length : R.goal === 'fragil' ? R.done.some((d) => d.cargo >= 60) : good === JOBS.length;
  return { won, good, fast, task, stars: won ? 1 + (task ? 1 : 0) + (fast ? 1 : 0) : 0 };
}

/**
 * Piloto automático (usado nos testes e na abertura): olha à frente, escolhe o
 * lado livre e freia nas curvas. skill de 0 a 1. @param {Game} R @param {number} [skill] @returns {Input}
 */
export function pilot(R, skill = 1) {
  const t = R.t, v = Math.max(4, speed(R)), goal = target(R), w = half(t.s) - 2, list = near(t.s, 2, 24 + v * 2.2);
  let want = goal.s > t.s && goal.s - t.s < 90 ? goal.off : 0;
  const hole = GAPS.find((h) => h.s1 > t.s - 2 && h.s0 - t.s < 100);
  if (hole) want = hole.off;
  let best = want, cost = Infinity;
  for (let o = -w; o <= w; o += 0.5) {
    let k = Math.abs(o - want) + Math.abs(o - t.off) * 0.35;
    for (const b of list) {
      if (R.broken.has(b.id) || b.move || b.s < t.s - 2) continue;
      const gap = Math.abs(b.off - o) - Math.max(b.hw, b.hl > 2 && Math.abs(Math.sin(b.a - pose(b.s).a)) > 0.7 ? b.hl : 0);
      if (gap < 2.9) k += (b.hard ? 40 : 14) * (gap < 1.7 ? 1 : (2.9 - gap) / 2.4) * (1 - (b.s - t.s) / 110);
    }
    if (k < cost) { cost = k; best = o; }
  }
  const wall = list.some((b) => b.hard && b.s > t.s && b.s - t.s < v * 0.9 && Math.abs(b.off - t.off) < Math.max(b.hw, b.hl * Math.abs(Math.sin(b.a - pose(b.s).a))) + 1), q = at(t.s + 6 + v * (wall ? 0.22 : 0.36), best), go = v > 6 && !t.air ? Math.atan2(t.vz, t.vx) : t.yaw, d = Math.atan2(q.z - t.z, q.x - t.x) - t.yaw + 0.55 * Math.atan2(Math.sin(t.yaw - go), Math.cos(t.yaw - go)), err = Math.atan2(Math.sin(d), Math.cos(d));
  // curva à frente: velocidade que o piso aguenta
  let bend = 0; for (let k = 0; k < 4; k++) { const s = t.s + v * (0.15 + k * 0.4); bend = Math.max(bend, Math.abs(pose(s + 6).a - pose(s).a) / 6); }
  const limit = Math.min(17 + (R.M.top - 17) * skill, Math.sqrt((soft(t.floor) ? 7.5 : 10) * R.M.grip / Math.max(0.001, bend)));
  return { steer: Math.max(-1, Math.min(1, err * 3 - t.spin * 0.25)), gas: v < (wall ? Math.min(limit, 20) : limit) ? 1 : 0, brake: (wall && v > 22 && Math.abs(t.steer) < 0.2) || (v > limit + 5 && Math.abs(t.steer) < 0.2) };
}
export { zoneAt };
