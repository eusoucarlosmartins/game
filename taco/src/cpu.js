// cpu.js — o computador: arremessa mirando na casinha, rebate (ou deixa passar
// a bola que não vai acertar a casinha) e decide se dá tempo de cruzar.
import { bowlTeam, WINDOW, crossIsSafe } from './match.js';

/** Níveis do computador: erro de mira (m), erro de tempo (s), coragem para correr. */
export const LEVELS = [
  { id: 'facil', name: 'Fácil', aim: 0.32, timing: 0.15, power: [0.4, 0.7], margin: 0.9, read: 0.5 },
  { id: 'medio', name: 'Médio', aim: 0.2, timing: 0.1, power: [0.55, 0.85], margin: 1.05, read: 0.75 },
  { id: 'dificil', name: 'Difícil', aim: 0.11, timing: 0.065, power: [0.65, 1], margin: 1.15, read: 0.92 },
];
const EFFECTS = ['reta', 'reta', 'quicada', 'curva-esq', 'curva-dir'];

/** @param {() => number} r */
const gauss = (r) => (r() + r() + r() + r() + r() + r() - 3) * 1.41; // ~ normal com desvio 1

/** Arremesso do computador. @param {import('./match.js').Match} m @param {typeof LEVELS[number]} L @param {() => number} r */
export function cpuThrow(m, L, r) {
  const [p0, p1] = L.power;
  // acertar o verde: o difícil acerta mais vezes (e a bola fica mais difícil de rebater)
  const perfect = r() < 0.55 - L.aim;
  return { aimX: gauss(r) * L.aim, power: p0 + r() * (p1 - p0), dev: perfect ? 0 : gauss(r) * L.aim * 0.05, effect: EFFECTS[Math.floor(r() * EFFECTS.length)], perfect };
}

/**
 * Quando o computador rebatedor bate o taco (segundos desde o arremesso), ou
 * null para deixar passar (bola que não vai na casinha).
 * @param {import('./match.js').Match} m @param {typeof LEVELS[number]} L @param {() => number} r
 */
export function cpuSwingTime(m, L, r) {
  const willHit = Math.abs(m.pitch.contact.x) < 0.45;
  // lê a bola: se não vai na casinha, às vezes deixa passar
  if (!willHit && r() < L.read) return null;
  // curva e quicada são mais difíceis de acertar
  const hard = m.pitch.effect === 'reta' ? 1 : 1.3;
  return m.pitch.tIdeal + gauss(r) * L.timing * hard;
}

/**
 * Vale a pena cruzar agora? Testa numa cópia da jogada. O computador fácil é
 * otimista (às vezes é pego no meio); o difícil só vai quando dá.
 * @param {import('./match.js').Match} m @param {typeof LEVELS[number]} L
 */
export function cpuShouldCross(m, L) {
  if (m.phase !== 'play' || m.run.crossing || m.thrown || m.owner >= 0) return false;
  return crossIsSafe(m, L.margin);
}
export { WINDOW, bowlTeam };
