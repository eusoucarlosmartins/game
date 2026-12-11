// helpers.js — partida vazia e determinística para os testes.
import { newGame, setGame, setRandom, mulberry32 } from '../src/state.js';
import { generateTerrain } from '../src/grid.js';

/** @param {{ map?: string, seed?: number, mode?: 'career'|'creative'|'scenarios' }} [o] */
export function blankGame(o = {}) {
  setRandom(mulberry32(o.seed ?? 7));
  const g = newGame();
  g.mode = o.mode || 'career';
  g.water = generateTerrain(o.map || 'none');
  g.running = true;
  setGame(g);
  return g;
}

/** Roda a simulação por `seconds` em passos de 50 ms. @param {(dt: number) => void} step @param {number} seconds */
export function run(step, seconds) {
  for (let t = 0; t < seconds; t += 0.05) step(0.05);
}
