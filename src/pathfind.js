// pathfind.js — rotas A* ponderadas (avenida, via expressa, rotatória e
// congestionamento pesam), com fila de prioridade, componentes conectados
// (descarta na hora destinos sem ligação) e cache curto de rotas.
import { cellKey } from './grid.js';
import { game } from './state.js';
import { curveOf } from './express.js';
import { neighbors } from './roads.js';
import { techMod } from './tech.js';

/** @typedef {{ x: number, y: number }} Cell */

class Heap {
  constructor() {
    /** @type {{ k: string, f: number }[]} */
    this.a = [];
  }
  get size() { return this.a.length; }
  /** @param {string} k @param {number} f */
  push(k, f) {
    const a = this.a;
    a.push({ k, f });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = /** @type {{k:string,f:number}} */ (a.pop());
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

// Estimativa nunca maior que o custo real: o trecho mais barato possível é via
// expressa (0,4) chegando numa rotatória (0,85). Sem isso o A* erra a rota.
const H = 0.4 * 0.85;

/** @param {string} k */
const parse = (k) => {
  const i = k.indexOf(',');
  return { x: +k.slice(0, i), y: +k.slice(i + 1) };
};

/**
 * Rota mais barata de start até goal, ou null se não houver ligação.
 * @param {Cell} start @param {Cell} goal
 * @returns {Cell[] | null}
 */
export function findPath(start, goal) {
  const sk = cellKey(start.x, start.y);
  const gk = cellKey(goal.x, goal.y);
  if (sk === gk) return [{ x: start.x, y: start.y }];
  if (!sameComponent(start, goal)) return null;

  const open = new Heap();
  /** @type {Map<string, string>} */
  const from = new Map();
  /** @type {Map<string, number>} */
  const g = new Map([[sk, 0]]);
  const closed = new Set();
  const jamWeight = 0.55 * (1 + techMod('smartRoutes'));
  open.push(sk, H * Math.hypot(goal.x - start.x, goal.y - start.y));

  while (open.size) {
    const { k } = open.pop();
    if (k === gk) {
      const path = [];
      for (let c = /** @type {string | undefined} */ (k); c; c = from.get(c)) path.unshift(parse(c));
      return path;
    }
    if (closed.has(k)) continue;
    closed.add(k);
    const cur = parse(k);
    const base = /** @type {number} */ (g.get(k));
    for (const nb of neighbors(cur.x, cur.y, true)) {
      const nk = cellKey(nb.x, nb.y);
      if (closed.has(nk)) continue;
      const dist = nb.motorway ? curveOf(nb.motorway).len : Math.hypot(nb.x - cur.x, nb.y - cur.y);
      let cost = nb.motorway ? dist * 0.4 : dist;
      if (nb.edge) {
        if (nb.edge.isAvenue) cost *= 0.6;
        if (nb.edge.heat > 0.45) cost += nb.edge.heat * jamWeight;
      }
      const node = game.nodes.get(nk);
      if (node && node.type === 'roundabout') cost *= 0.85;
      const t = base + cost;
      if (t < (g.get(nk) ?? Infinity)) {
        g.set(nk, t);
        from.set(nk, k);
        open.push(nk, t + H * Math.hypot(goal.x - nb.x, goal.y - nb.y));
      }
    }
  }
  return null;
}

// ---------- componentes conectados (ignorando o sentido) ----------
let compVersion = -1;
/** @type {object | null} partida dona do cache (cada partida recomeça a contar versões) */
let compGame = null;
/** @type {Map<string, number>} */
let comp = new Map();

function rebuildComponents() {
  comp = new Map();
  let id = 0;
  const cells = new Set([...game.adj.keys()]);
  for (const m of game.motorways) {
    cells.add(cellKey(m.a.x, m.a.y));
    cells.add(cellKey(m.b.x, m.b.y));
  }
  for (const start of cells) {
    if (comp.has(start)) continue;
    id++;
    const stack = [start];
    comp.set(start, id);
    while (stack.length) {
      const c = parse(/** @type {string} */ (stack.pop()));
      for (const nb of neighbors(c.x, c.y, false)) {
        const nk = cellKey(nb.x, nb.y);
        if (!comp.has(nk)) {
          comp.set(nk, id);
          stack.push(nk);
        }
      }
    }
  }
  compVersion = game.graphVersion;
  compGame = game;
}

/** @param {Cell} a @param {Cell} b */
export function sameComponent(a, b) {
  if (compVersion !== game.graphVersion || compGame !== game || comp.size === 0) rebuildComponents();
  const ca = comp.get(cellKey(a.x, a.y));
  return ca !== undefined && ca === comp.get(cellKey(b.x, b.y));
}

/** A célula está na rede viária? @param {Cell} c */
export function onNetwork(c) {
  if (compVersion !== game.graphVersion || compGame !== game) rebuildComponents();
  return comp.has(cellKey(c.x, c.y));
}

// ---------- cache de rotas (expira para o congestionamento contar) ----------
/** @type {Map<string, Cell[] | null>} */
const cache = new Map();
let cacheVersion = -1;
let cacheBorn = 0;
/** @type {object | null} */
let cacheGame = null;

/** findPath com cache por alguns segundos. @param {Cell} a @param {Cell} b */
export function cachedPath(a, b) {
  if (cacheVersion !== game.graphVersion || cacheGame !== game || game.time - cacheBorn > 5 || game.time < cacheBorn || cache.size > 4000) {
    cache.clear();
    cacheGame = game;
    cacheVersion = game.graphVersion;
    cacheBorn = game.time;
  }
  const k = `${a.x},${a.y}>${b.x},${b.y}`;
  if (!cache.has(k)) cache.set(k, findPath(a, b));
  const p = cache.get(k);
  return p ? p.slice() : null;
}

/** Comprimento ponderado simples de uma rota (em células). @param {Cell[]} path */
export function pathLength(path) {
  let s = 0;
  for (let i = 1; i < path.length; i++) s += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  return s;
}
