// campaign.js — progresso da campanha: uma fase libera a seguinte quando é vencida
// (as estrelas são as mesmas dos cenários, guardadas em stars.js).
import { CAMPAIGN_PHASES, SCENARIO_BY_ID } from './config.js';
import { bestStars } from './stars.js';

/** Índice da fase na campanha (-1 se não for da campanha). @param {string} id */
export const phaseIndex = (id) => CAMPAIGN_PHASES.findIndex((p) => p.id === id);

/** A fase já pode ser jogada? @param {number} i @param {Record<string, { stars: number }>} [best] */
export function phaseUnlocked(i, best = bestStars()) {
  return i === 0 || Boolean(best[CAMPAIGN_PHASES[i - 1]?.id]);
}

/** Ferramentas da fase (a campanha pode restringir mais que o cenário). @param {string} id */
export function phaseTools(id) {
  const p = CAMPAIGN_PHASES[phaseIndex(id)];
  return (p && p.tools) || SCENARIO_BY_ID[id]?.tools || null;
}

/** Próxima fase depois desta, se houver. @param {string} id */
export function nextPhase(id) {
  const i = phaseIndex(id);
  return i >= 0 && i < CAMPAIGN_PHASES.length - 1 ? CAMPAIGN_PHASES[i + 1].id : null;
}

/** Progresso geral: fases vencidas, estrelas e tempo somado dos recordes. */
export function campaignProgress() {
  const best = bestStars();
  let stars = 0, won = 0, time = 0;
  for (const p of CAMPAIGN_PHASES) {
    const b = best[p.id];
    if (!b) continue;
    won++;
    stars += b.stars;
    time += b.time;
  }
  return { won, stars, time, total: CAMPAIGN_PHASES.length, done: won === CAMPAIGN_PHASES.length };
}

/** Primeira fase ainda não vencida (onde continuar). */
export function currentPhase() {
  const best = bestStars();
  const p = CAMPAIGN_PHASES.find((x) => !best[x.id]);
  return (p || CAMPAIGN_PHASES[CAMPAIGN_PHASES.length - 1]).id;
}
