// online.js — dupla no mesmo areal. Quem cria a sala roda o jogo e manda o estado;
// quem entra manda só os toques. Tudo o que chega de fora é conferido antes de usar.
import * as G from './sim.js';
import { TOOLS, SIEVES, YARDS, TRUCKS, PERKS, machinesFor } from './items.js';
import { RADIUS } from './terrain.js';

export const PREFIX = 'chupaodeareia-v1-';
export const SNAP_EVERY = 0.2, INPUT_EVERY = 0.1; // segundos
const CELLS = 450; // células de areia por mensagem
const CARDS = ['obra', 'chuva', 'cheia', 'vento', 'capivara', 'atolou'];
const EVENTS = ['sale', 'slump', 'find', 'obra', 'perdeu', 'end', 'buy'];

/** @param {any} x @param {number} lo @param {number} hi @param {number} [def] */
const num = (x, lo, hi, def = 0) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : def);
const r2 = (/** @type {number} */ x) => Math.round(x * 100) / 100;
/** Apelido curto. @param {any} x */
export const cleanName = (x) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, 12) || 'Jogador';
/** @param {any} p @returns {{ x: number, z: number } | null} */
const point = (p) => (Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number' && Math.hypot(p[0], p[1]) <= RADIUS ? { x: p[0], z: p[1] } : null);

// ---------- quem criou a sala → visita ----------
/** Guarda o que a visita já sabe do terreno, para mandar só o que mudou. @param {G.Game} S */
export const newFeed = (S) => ({ sent: S.T.inside.map((k) => Math.round(S.T.h[k] * 100)), at: 0 });

/** @param {G.Game} S @param {ReturnType<typeof newFeed>} feed @param {{ x: number, z: number } | null} finger @param {any[]} events */
export function snapshot(S, feed, finger, events) {
  const cells = [], n = feed.sent.length;
  for (let i = 0; i < n && cells.length < CELLS * 2; i++) {
    const c = (feed.at + i) % n, v = Math.round(S.T.h[S.T.inside[c]] * 100);
    if (Math.abs(v - feed.sent[c]) >= 3) { cells.push(c, v); feed.sent[c] = v; }
    if (cells.length >= CELLS * 2) feed.at = c + 1; // o resto vai na próxima
  }
  return {
    t: 'snap', c: cells, n: [S.money, S.earned, S.time, S.raw, S.clean, S.T.level, S.left, S.T.total, S.boost, S.rain, S.sold, S.belt].map(r2), l: [S.tool, S.sieve, S.yard], own: S.own, over: S.over ? 1 : 0,
    r: [S.rate.dig, S.rate.wash, S.rate.sell, S.rate.money].map(r2), card: S.card, got: S.finds.filter((f) => f.got).map((f) => f.id),
    u: S.units.map((u) => [u.k, r2(u.x), r2(u.z), r2(u.tx), r2(u.tz), r2(u.cycle), u.busy ? 1 : 0, u.drive]),
    h: S.hauls.map((h) => [h.k, h.st, r2(h.t), r2(h.load), h.stuck > 0 ? 1 : 0]),
    f: finger ? [r2(finger.x), r2(finger.z)] : 0, ev: events.slice(0, 12),
  };
}

/** A visita aplica o estado recebido na cópia dela. Devolve o dedo do outro. @param {G.Game} S @param {any} m */
export function apply(S, m) {
  if (!m || !Array.isArray(m.n) || !Array.isArray(m.l)) return null;
  const T = S.T, big = 1e12;
  if (Array.isArray(m.c)) for (let i = 0; i + 1 < m.c.length && i < CELLS * 2; i += 2) { const k = T.inside[m.c[i]]; if (k !== undefined) T.h[k] = Math.max(T.floor[k], num(m.c[i + 1], -5000, 6000) / 100); }
  [S.money, S.earned, S.time, S.raw, S.clean] = [0, 1, 2, 3, 4].map((i) => num(m.n[i], 0, big));
  T.level = num(m.n[5], -40, 5); S.left = num(m.n[6], 0, 1e7); T.total = num(m.n[7], 1, 1e7, 1); S.boost = num(m.n[8], 0, 60); S.rain = num(m.n[9], 0, 60); S.sold = num(m.n[10], 0, big); S.belt = num(m.n[11], 0, big);
  S.tool = Math.floor(num(m.l[0], 0, TOOLS.length - 1)); S.sieve = Math.floor(num(m.l[1], 0, SIEVES.length - 1)); S.yard = Math.floor(num(m.l[2], 0, YARDS.length - 1));
  const machines = machinesFor(S.place.id);
  for (const x of [...machines, ...TRUCKS, ...PERKS]) { const c = Math.floor(num(m.own?.[x.id], 0, x.max)); if (c) S.own[x.id] = c; }
  if (Array.isArray(m.r)) [S.rate.dig, S.rate.wash, S.rate.sell, S.rate.money] = [0, 1, 2, 3].map((i) => num(m.r[i], 0, big));
  const c = m.card;
  S.card = c && CARDS.includes(c.type) ? { type: c.type, left: num(c.left, 0, 60), need: num(c.need, 0, 1e7), got: num(c.got, 0, 1e7), bonus: num(c.bonus, 0, big), on: !!c.on } : null;
  if (Array.isArray(m.got)) for (const f of S.finds) f.got = m.got.includes(f.id);
  if (Array.isArray(m.u)) {
    S.units = m.u.slice(0, 60).filter((/** @type {any} */ a) => Array.isArray(a) && machines.some((x) => x.id === a[0])).map((/** @type {any[]} */ a, /** @type {number} */ i) => {
      const old = S.units[i], u = old?.k === a[0] ? old : { k: a[0], x: 0, z: 0, tx: 0, tz: 0, vx: 0, vz: 0, wait: 0, busy: false, cycle: 0, stall: 0, tow: 0, drive: 0, hold: false };
      [u.x, u.z, u.tx, u.tz] = [1, 2, 3, 4].map((j) => num(a[j], -RADIUS - 20, RADIUS + 20));
      u.cycle = num(a[5], 0, 1); u.busy = !!a[6]; u.drive = Math.floor(num(a[7], 0, 2));
      return u;
    });
  }
  if (Array.isArray(m.h)) {
    S.hauls = m.h.slice(0, 40).filter((/** @type {any} */ a) => Array.isArray(a) && TRUCKS.some((x) => x.id === a[0])).map((/** @type {any[]} */ a, /** @type {number} */ i) => {
      const old = S.hauls[i], h = old?.k === a[0] ? old : { k: a[0], st: /** @type {const} */ ('wait'), t: 0, load: 0, value: 0, stuck: 0 };
      h.st = a[1] === 'go' ? 'go' : a[1] === 'load' ? 'load' : 'wait'; h.t = num(a[2], 0, h.st === 'wait' ? 1e6 : 1); h.load = num(a[3], 0, 1e4); h.stuck = a[4] ? 1 : 0;
      return h;
    });
  }
  if (m.over && !S.over) { S.over = true; for (const k of T.inside) T.h[k] = T.floor[k]; }
  if (Array.isArray(m.ev)) for (const e of m.ev.slice(0, 12)) if (e && EVENTS.includes(e.e)) S.events.push({ e: e.e, id: e.e === 'find' ? Math.floor(num(e.id, 0, S.finds.length - 1)) : String(e.id ?? '').slice(0, 20), money: num(e.money, 0, big), v: num(e.v, 0, 100), x: num(e.x, -RADIUS, RADIUS), z: num(e.z, -RADIUS, RADIUS), name: String(e.name ?? '').slice(0, 30), who: e.who === 2 ? 2 : 1 });
  return point(m.f);
}
/** Entre um estado e outro, a visita faz os caminhões continuarem andando. @param {G.Game} S @param {number} dt */
export function glide(S, dt) {
  for (const h of S.hauls) if (h.st === 'go' && !h.stuck) h.t = Math.min(1, h.t + (dt * G.speed(S)) / (TRUCKS.find((x) => x.id === h.k)?.trip || 10));
}

// ---------- visita → quem criou a sala ----------
/** @param {{ x: number, z: number } | null} finger @param {number} unit índice da máquina dirigida, ou -1 */
export const inputMsg = (finger, unit) => ({ t: 'in', f: finger ? [r2(finger.x), r2(finger.z)] : 0, u: unit });

/** Um pedido da visita. Devolve o ponto do dedo quando a mensagem é de toque. @param {G.Game} S @param {any} m @returns {{ finger: { x: number, z: number } | null } | null} */
export function obey(S, m) {
  if (!m || typeof m !== 'object') return null;
  if (m.t === 'in') {
    const u = Number.isInteger(m.u) ? S.units[m.u] : undefined;
    if (S.units.find((x) => x.drive === 2) !== u) G.drive(S, 2, u || null);
    return { finger: point(m.f) };
  }
  if (m.t === 'buy') G.buy(S, String(m.id), 2);
  else if (m.t === 'sell') G.sellCart(S, 2);
  else if (m.t === 'card') G.acceptCard(S);
  return null;
}
