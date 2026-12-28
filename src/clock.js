// clock.js — a hora da cidade. Cada semana do jogo mostra um dia inteiro: 50 s de
// claro e 25 s de noite. Nos modos em que a cidade cresce há hora do rush.
import { game } from './state.js';

export const DAY_LEN = 75;
const LIGHT = 50;
/** Hora (0 a 24) num instante da partida. @param {number} time */
export function hourAt(time) {
  const t = ((time % DAY_LEN) + DAY_LEN) % DAY_LEN;
  return (t < LIGHT ? 6 + (12 * t) / LIGHT : 18 + (12 * (t - LIGHT)) / (DAY_LEN - LIGHT)) % 24;
}
export const hour = () => hourAt(game.time);
/** @param {number} v @param {number} a @param {number} b */
const ramp = (v, a, b) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Quanto é noite, de 0 a 1. @param {number} h */
export const nightAt = (h) => (h >= 12 ? ramp(h, 17, 20) : 1 - ramp(h, 4.5, 7));

/** @param {number} h @returns {'' | 'manha' | 'tarde'} */
export const rushAt = (h) => (h >= 7 && h < 9 ? 'manha' : h >= 17 && h < 20 ? 'tarde' : '');
export const rush = () => (game.rush ? rushAt(hour()) : '');
const asleep = (/** @type {number} */ h) => h >= 22 || h < 6;

/** @param {number} h */
const crowd = (h) => (rushAt(h) === 'tarde' ? 1.9 : h >= 11 && h < 13 ? 1.3 : asleep(h) ? 0.55 : 1);
/** Média do dia, para o total de clientes continuar o mesmo. */
const MEAN = Array.from({ length: 300 }, (_, i) => crowd(hourAt((i * DAY_LEN) / 300))).reduce((a, b) => a + b, 0) / 300;
/** Movimento das lojas nesta hora. */
export const shoppersNow = () => (game.rush ? crowd(hour()) / MEAN : 1);
/** Ritmo do trânsito: lento no rush, livre de madrugada. */
export const flowNow = () => (!game.rush ? 1 : rush() ? 0.86 : asleep(hour()) ? 1.12 : 1);
/** Pressa de sair de casa para o trabalho (multiplica a espera). */
export const leaveNow = () => (!game.rush ? 1 : rushAt(hour()) === 'manha' ? 0.35 : asleep(hour()) ? 1.6 : 1);
