// world.js — lê o mapa de letras, diz o que é parede, calcula linha de visão
// e caminhos (para os monstros).

/** @typedef {{ w: number, h: number, tiles: string[][], start: {x:number,y:number},
 *   exit: {x:number,y:number}, notes: {x:number,y:number}[], items: {x:number,y:number,kind:number}[],
 *   keys: {x:number,y:number,door:'D'|'Q'}[], gen: {x:number,y:number} | null, checkpoints: {x:number,y:number}[], lockers: {x:number,y:number}[],
 *   lamps: {x:number,y:number}[], spawns: {x:number,y:number,kind:'gosma'|'robo'}[],
 *   points: Record<string, {x:number,y:number}> }} World */

const SOLID = new Set(['#', 'x', 'D', 'Q', 'T', 'E', 'P']); // P: porta com enigma (pega-pega)

/**
 * Espelha o mapa (para a fase não ficar decorada).
 * @param {string[]} map @param {boolean} fx espelha na horizontal @param {boolean} fy espelha na vertical
 */
export function flip(map, fx, fy) {
  let m = fx ? map.map((row) => [...row].reverse().join('')) : [...map];
  if (fy) m = m.reverse();
  return m;
}

/** @param {string[]} map @returns {World} */
export function parse(map) {
  const h = map.length, w = map[0].length;
  /** @type {World} */
  const W = { w, h, tiles: [], start: { x: 1, y: 1 }, exit: { x: 0, y: 0 }, notes: [], items: [], keys: [], gen: null, checkpoints: [], lockers: [], lamps: [], spawns: [], points: {} };
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      const c = map[y][x];
      const at = { x: x + 0.5, y: y + 0.5 };
      let t = c;
      if (c === 'S') { W.start = at; t = '.'; }
      else if (c === 'E') W.exit = { x, y };
      else if (c === 'N' || c === 'G') t = '.'; // sorteados a cada partida
      else if (c === 'K') { W.keys.push({ ...at, door: 'D' }); t = '.'; }
      else if (c === 'J') { W.keys.push({ ...at, door: 'Q' }); t = '.'; }
      else if (c === 'T') W.gen = { x, y };
      else if (c === 'C') { W.checkpoints.push(at); t = 'C'; }
      else if (c === 'H') { W.lockers.push(at); t = 'H'; }
      else if (c === 'L') { W.lamps.push(at); t = '.'; }
      else if (c === 'M' || c === 'R') { W.spawns.push({ ...at, kind: c === 'M' ? 'gosma' : 'robo' }); t = '.'; }
      else if (c >= '1' && c <= '9') { W.points[c] = at; t = '.'; }
      row.push(t);
    }
    W.tiles.push(row);
  }
  return W;
}

/** @param {World} W @param {number} x @param {number} y */
export function tileAt(W, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= W.w || ty >= W.h) return '#';
  return W.tiles[ty][tx];
}

/** @param {World} W @param {number} tx @param {number} ty */
export const solid = (W, tx, ty) => SOLID.has(tileAt(W, tx + 0.5, ty + 0.5));

/**
 * Move um círculo de raio r tentando ir de (x,y) por (dx,dy), parando nas paredes
 * (um eixo de cada vez, para deslizar ao longo delas).
 * @param {World} W @param {{x:number,y:number}} o @param {number} dx @param {number} dy @param {number} r
 */
export function moveCircle(W, o, dx, dy, r) {
  const hits = (/** @type {number} */ x, /** @type {number} */ y) => {
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        if (!solid(W, tx, ty)) continue;
        // distância do centro ao quadrado da parede
        const cx = Math.max(tx, Math.min(x, tx + 1)), cy = Math.max(ty, Math.min(y, ty + 1));
        if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return true;
      }
    }
    return false;
  };
  // passos pequenos para nunca atravessar parede
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (r * 0.5)));
  for (let i = 0; i < n; i++) {
    if (!hits(o.x + dx / n, o.y)) o.x += dx / n;
    if (!hits(o.x, o.y + dy / n)) o.y += dy / n;
  }
}

/** Linha de visão livre entre dois pontos (paredes e caixotes bloqueiam). @param {World} W */
export function canSee(W, ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.ceil(d * 4);
  for (let i = 1; i < n; i++) {
    const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
    if (SOLID.has(tileAt(W, x, y))) return false;
  }
  return true;
}

/**
 * Caminho em casas (BFS) de a até b; devolve a lista de centros das casas,
 * sem a casa de partida. Vazio se não houver caminho.
 * @param {World} W @param {{x:number,y:number}} a @param {{x:number,y:number}} b
 * @param {(tx:number, ty:number) => boolean} [blocked]
 */
export function path(W, a, b, blocked = (tx, ty) => solid(W, tx, ty)) {
  const sx = Math.floor(a.x), sy = Math.floor(a.y), gx = Math.floor(b.x), gy = Math.floor(b.y);
  if (sx === gx && sy === gy) return [];
  const prev = new Int32Array(W.w * W.h).fill(-1);
  const start = sy * W.w + sx;
  prev[start] = start;
  const q = [start];
  for (let qi = 0; qi < q.length; qi++) {
    const cur = q[qi];
    const cx = cur % W.w, cy = (cur - cx) / W.w;
    if (cx === gx && cy === gy) break;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + ox, ny = cy + oy;
      if (nx < 0 || ny < 0 || nx >= W.w || ny >= W.h) continue;
      const id = ny * W.w + nx;
      if (prev[id] !== -1 || blocked(nx, ny)) continue;
      prev[id] = cur;
      q.push(id);
    }
  }
  const goal = gy * W.w + gx;
  if (prev[goal] === -1) return [];
  const out = [];
  for (let c = goal; c !== start; c = prev[c]) out.push({ x: (c % W.w) + 0.5, y: Math.floor(c / W.w) + 0.5 });
  return out.reverse();
}
