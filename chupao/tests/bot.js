// bot.js — jogador simulado para os testes: cava, vende e compra onde está o gargalo.
import * as G from '../src/sim.js';
import { findSpot } from '../src/terrain.js';
import { TOOLS } from '../src/items.js';

/** @param {G.Game} S @param {(S: G.Game) => boolean} stop */
export function play(S, stop) {
  /** @type {{ x: number, z: number } | null} */
  let spot = null;
  let last = S.time, gap = 0, n = 0;
  /** @type {{ t: number, id: string, wait: number }[]} */
  const log = [];
  while (!S.over && !stop(S) && S.time < 3 * 3600) {
    const wet = TOOLS[S.tool].wet;
    if (!spot || n % 30 === 0) spot = findSpot(S.T, wet && S.place.id !== 'deserto' ? 'wet' : 'dry', G.handLow(S), S.rand);
    if (spot && G.dig(S, spot.x, spot.z, G.DT) !== 'ok') spot = null;
    if (S.hauls.length < 3) G.sellCart(S); // joga sem vender na mão depois disso: é o caso mais lento
    if (n % 20 === 0) G.acceptCard(S);
    if (n % 10 === 0) {
      const jam = G.bottleneck(S), o = G.shop(S).filter((x) => !x.done && !x.lock && x.price <= S.money && (x.tab === jam || x.tab === 'melhorias'));
      const best = o.find((x) => x.id === 'licenca') || o.sort((a, b) => b.price - a.price)[0];
      if (best && G.buy(S, best.id)) { log.push({ t: S.time, id: best.id, wait: S.time - last }); if (S.left > S.T.total * 0.15) gap = Math.max(gap, S.time - last); last = S.time; } // no fim já não há o que comprar
    }
    G.step(S);
    S.events.length = 0;
    n++;
  }
  return { gap, log };
}
