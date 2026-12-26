// online.js — mensagens da corrida contra outra pessoa. Cada aparelho calcula o
// próprio carro e manda a posição; o tempo final é o medido em cada um. Tudo o
// que chega de fora é conferido antes de usar.
import { CARS } from './cars.js';
import { CIRCUITS } from './track.js';

export const PREFIX = 'pontodefreada-v1-';
export const SEND_EVERY = 1 / 15; // segundos entre uma posição e outra

/** @param {any} x @param {number} lo @param {number} hi @param {number} [def] */
const num = (x, lo, hi, def = 0) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : def);
const r2 = (/** @type {number} */ x) => Math.round(x * 100) / 100;

/** Apelido curto e sem surpresas. @param {any} x */
export const cleanName = (x) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, 12) || 'Jogador';

/** @param {{ mode: string, car: string, track: string, len: string }} c @param {number} lights */
export const startMsg = (c, lights) => ({ t: 'start', mode: c.mode, car: c.car, track: c.track, len: c.len, lights });

/** Confere o convite de largada. Devolve null se vier algo desconhecido. @param {any} m */
export function readStart(m) {
  if (!m || !['circuito', 'arrancada'].includes(m.mode) || !['trecho', 'volta'].includes(m.len)) return null;
  if (!CARS.some((c) => c.id === m.car) || !CIRCUITS.some((c) => c.id === m.track)) return null;
  return {
    conf: { mode: /** @type {string} */ (m.mode), car: /** @type {string} */ (m.car), track: /** @type {string} */ (m.track), len: /** @type {'trecho' | 'volta'} */ (m.len) },
    lights: num(m.lights, 2, 6, 3.5),
  };
}

/** @param {any} d carro do jogador */
export const posMsg = (d) => ({ t: 'pos', s: r2(d.s), v: r2(d.v), w: r2(d.wide || 0), o: r2(Math.max(0, d.off || 0)), a: r2(d.along), b: d.braking ? 1 : 0 });

/** @param {any} d carro do outro jogador @param {any} m */
export function readPos(d, m) {
  const s = num(m.s, 0, 20000, -1);
  if (s < 0) return;
  d.net = { s, v: num(m.v, 0, 120), wide: num(m.w, 0, 6), off: num(m.o, 0, 2), along: num(m.a, -40, 40), braking: !!m.b, age: 0 };
}

/** O outro cruzou a chegada (time em segundos) ou desistiu (time null). @param {any} d @param {any} time */
export function readDone(d, time) {
  const t = num(time, 1, 7200, -1);
  d.done = true;
  d.gaveUp = t < 0;
  d.time = t < 0 ? Infinity : t;
}

/**
 * Força do pedal conforme a altura do dedo: em cima é tudo; na parte de baixo
 * vai diminuindo até 30%. @param {number} y altura do toque @param {number} top @param {number} height
 */
export function pedalForce(y, top, height) {
  const f = (y - top) / Math.max(1, height);
  return f <= 0.55 ? 1 : Math.max(0.3, 1 - ((f - 0.55) / 0.45) * 0.7);
}
