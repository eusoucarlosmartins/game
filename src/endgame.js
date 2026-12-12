// endgame.js — o final da Carreira livre: chegar a Megalópole (população que
// depende do tamanho do mapa). Dá pontuação, classificação pela semana em que
// chegou e recorde por tamanho de mapa. Depois, dá para continuar jogando.
import { game, emit } from './state.js';
import { population } from './zones.js';

export const ENDGAME_POP = { small: 600, medium: 1200, large: 2000 };
const HALL_KEY = 'traffic-architect-hall';

/** Meta de população desta partida. */
export const endgameTarget = () => ENDGAME_POP[/** @type {keyof typeof ENDGAME_POP} */ (game.size)] || ENDGAME_POP.medium;

// semanas para Diamante / Ouro / Prata em cada tamanho (o resto é Bronze)
const RANK_WEEKS = { small: [5, 7, 10], medium: [8, 11, 15], large: [12, 16, 21] };

/** @param {number} week @param {string} [size] */
export function rankFor(week, size = game.size) {
  const [d, o, p] = RANK_WEEKS[/** @type {keyof typeof RANK_WEEKS} */ (size)] || RANK_WEEKS.medium;
  if (week <= d) return { id: 'diamante', name: 'Diamante', icon: '💎' };
  if (week <= o) return { id: 'ouro', name: 'Ouro', icon: '🥇' };
  if (week <= p) return { id: 'prata', name: 'Prata', icon: '🥈' };
  return { id: 'bronze', name: 'Bronze', icon: '🥉' };
}

/** Pontuação da cidade. */
export function cityScore() {
  return population() + game.sales + game.goods + game.milestones.length * 100 + game.tech.length * 50;
}

/** @returns {Record<string, { score: number, week: number, rank: string, at: number }>} */
export function hallOfFame() {
  try {
    return JSON.parse(localStorage.getItem(HALL_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

/** Confere se a carreira chegou ao final (uma vez por partida). */
export function checkEndgame() {
  if (game.mode !== 'career' || game.endgameDone) return null;
  if (population() < endgameTarget()) return null;
  game.endgameDone = true;
  const rank = rankFor(game.week);
  const score = cityScore();
  const hall = hallOfFame();
  const prev = hall[game.size];
  const best = !prev || score > prev.score;
  if (best) {
    hall[game.size] = { score, week: game.week, rank: rank.id, at: Date.now() };
    try { localStorage.setItem(HALL_KEY, JSON.stringify(hall)); } catch { /* sem armazenamento */ }
  }
  const result = { rank, score, week: game.week, best, prev: prev || null };
  emit('endgame', result);
  return result;
}
