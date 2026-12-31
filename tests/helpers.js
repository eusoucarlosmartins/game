// helpers.js — partida vazia e determinística para os testes.
import { loose } from '../src/arrivals.js';
import { accessCell } from '../src/zones.js';
import { game, newGame, setGame, setRandom, mulberry32 } from '../src/state.js';
import { generateTerrain, isWater } from '../src/grid.js';
import { buildEdge, canBuildEdge, hasRoadAt } from '../src/roads.js';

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

/** Menor caminho em células (8 direções) por onde dá para construir; água custa mais. @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
export function route(a, b) {
  const key = (/** @type {number} */ x, /** @type {number} */ y) => `${x},${y}`;
  const dist = new Map([[key(a.x, a.y), 0]]);
  const prev = new Map();
  const open = [{ x: a.x, y: a.y, d: 0 }];
  while (open.length) {
    open.sort((p, q) => p.d - q.d);
    const c = /** @type {{x:number,y:number,d:number}} */ (open.shift());
    if (c.x === b.x && c.y === b.y) break;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = c.x + dx, ny = c.y + dy;
      const ok = canBuildEdge(c.x, c.y, nx, ny);
      if (!ok.ok && ok.reason !== 'existe') continue;
      const d = c.d + (hasRoadAt(nx, ny) ? 0.2 : 1) + (isWater(nx, ny) ? 2 : 0);
      if (d < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), d);
        prev.set(key(nx, ny), c);
        open.push({ x: nx, y: ny, d });
      }
    }
  }
  const path = [b];
  for (let c = prev.get(key(b.x, b.y)); c; c = prev.get(key(c.x, c.y))) path.unshift(c);
  return path;
}

/** @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
export function connect(a, b) {
  const p = route(a, b);
  for (let i = 1; i < p.length; i++) buildEdge(p[i - 1].x, p[i - 1].y, p[i].x, p[i].y);
}


/** O jogador atento: liga à rede um prédio que ainda está solto. @returns {boolean} ligou alguém? */
export function linkNext() {
  const b = loose()[0], hub = (game.shops[0] || game.factories[0])?.entrance;
  if (b && hub) connect(accessCell(b), hub);
  return Boolean(b);
}
