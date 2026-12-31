// arrivals-solutions.js — o conserto de cada missão e as linhas de ônibus do Expresso Operário.
import { buildEdge, edgeBetween, eraseAt, upgradeAvenue } from '../src/roads.js';
import { busClick } from '../src/transit.js';
import { connect } from './helpers.js';
import { game } from '../src/state.js';
/** Constrói em linha reta, cobrando estoque. @param {[number, number][]} pts */
function road(pts) {
  for (let i = 0; i < pts.length - 1; i++) {
    let [x, y] = pts[i];
    const [tx, ty] = pts[i + 1];
    while (x !== tx || y !== ty) {
      const nx = x + Math.sign(tx - x), ny = y + Math.sign(ty - y);
      if (!buildEdge(x, y, nx, ny) && !edgeBetween(x, y, nx, ny)) throw new Error(`não deu para construir ${x},${y} → ${nx},${ny}`);
      x = nx;
      y = ny;
    }
  }
}

/** Soluções de referência: o que um jogador faria para consertar cada missão. */
export const SOL = {
  transit_corridor: () => { const hub = game.shops[0].entrance; for (const f of game.factories) connect(f.entrance, hub); for (const h of game.homes) connect(h, hub); for (const h of game.homes) if (game.inventory.bus > 0) { busClick(h.x, h.y); busClick(hub.x, hub.y); } },
  fix_detour: () => road([[7, 12], [29, 12]]),
  fix_oneway: () => {
    for (let x = 5; x < 29; x++) {
      const e = /** @type {any} */ (edgeBetween(x, 11, x + 1, 11));
      while (e.oneWay !== 0) upgradeAvenue(e, true);
    }
  },
  fix_isolated: () => {
    for (const [x, y] of [[25, 9], [27, 6], [24, 4], [29, 9], [30, 4]]) connect({ x, y }, { x: 14, y: 15 });
  },
  fix_bus: () => {
    eraseAt(16, 11);
    eraseAt(10, 11);
    busClick(5, 9);
    busClick(28, 8);
    busClick(5, 13);
    busClick(28, 14);
  },
  fix_bridge: () => road([[9, 14], [27, 14]]),
};

