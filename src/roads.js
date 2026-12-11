// roads.js — grafo viário: estradas, pontes, avenidas, mão única, rotatórias,
// semáforos e vias expressas. Mantém um índice célula → arestas para que achar
// vizinhos não precise varrer a rede inteira.
import { cellKey, edgeKey, isInside, isWater, blocksRoad } from './grid.js';
import { game, infinite, emit, nextId } from './state.js';

/** @typedef {import('./state.js').Edge} Edge */
/** @typedef {import('./config.js').StockKey} StockKey */

// ---------- estoque ----------
/** @param {StockKey} k */
export const hasStock = (k) => infinite() || (game.inventory[k] || 0) > 0;
/** @param {StockKey} k @param {number} [n] */
export function useStock(k, n = 1) {
  if (infinite()) return true;
  if ((game.inventory[k] || 0) < n) return false;
  game.inventory[k] -= n;
  emit('inventory');
  return true;
}
/** @param {StockKey} k @param {number} [n] */
export function refund(k, n = 1) {
  if (infinite()) return;
  game.inventory[k] = (game.inventory[k] || 0) + n;
  emit('inventory');
}

function changed() {
  game.graphVersion++;
  emit('graph');
}

// ---------- índice ----------
/** @param {string} ck @param {string} ek */
function link(ck, ek) {
  let s = game.adj.get(ck);
  if (!s) game.adj.set(ck, (s = new Set()));
  s.add(ek);
}
/** @param {string} ck @param {string} ek */
function unlink(ck, ek) {
  const s = game.adj.get(ck);
  if (!s) return;
  s.delete(ek);
  if (!s.size) game.adj.delete(ck);
}

/** Insere uma aresta sem cobrar estoque (cenários, carregar save). @param {Edge} e */
export function insertEdge(e) {
  const ek = edgeKey(e.a.x, e.a.y, e.b.x, e.b.y);
  if (game.edges.has(ek)) return;
  game.edges.set(ek, e);
  link(cellKey(e.a.x, e.a.y), ek);
  link(cellKey(e.b.x, e.b.y), ek);
  nodeAt(e.a.x, e.a.y);
  nodeAt(e.b.x, e.b.y);
}

/** @param {string} ek */
function deleteEdge(ek) {
  const e = game.edges.get(ek);
  if (!e) return;
  game.edges.delete(ek);
  unlink(cellKey(e.a.x, e.a.y), ek);
  unlink(cellKey(e.b.x, e.b.y), ek);
}

/** @param {number} x @param {number} y */
export function nodeAt(x, y) {
  const k = cellKey(x, y);
  let n = game.nodes.get(k);
  if (!n) game.nodes.set(k, (n = { x, y, type: 'none', phase: 'NS', timer: 0 }));
  return n;
}

/** @param {number} x @param {number} y */
export const hasRoadAt = (x, y) => game.adj.has(cellKey(x, y)) || game.motorways.some((m) => (m.a.x === x && m.a.y === y) || (m.b.x === x && m.b.y === y));

/** @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 */
export const edgeBetween = (x1, y1, x2, y2) => game.edges.get(edgeKey(x1, y1, x2, y2));

/**
 * Vizinhos alcançáveis a partir da célula.
 * @param {number} x @param {number} y @param {boolean} [respectOneWay]
 * @returns {{ x: number, y: number, edge?: Edge, motorway?: import('./state.js').Motorway }[]}
 */
export function neighbors(x, y, respectOneWay = true) {
  const out = [];
  const set = game.adj.get(cellKey(x, y));
  if (set) {
    for (const ek of set) {
      const e = /** @type {Edge} */ (game.edges.get(ek));
      const fromA = e.a.x === x && e.a.y === y;
      if (fromA) {
        if (!respectOneWay || e.oneWay !== -1) out.push({ x: e.b.x, y: e.b.y, edge: e });
      } else if (!respectOneWay || e.oneWay !== 1) {
        out.push({ x: e.a.x, y: e.a.y, edge: e });
      }
    }
  }
  for (const m of game.motorways) {
    if (m.a.x === x && m.a.y === y) out.push({ x: m.b.x, y: m.b.y, motorway: m });
    else if (m.b.x === x && m.b.y === y) out.push({ x: m.a.x, y: m.a.y, motorway: m });
  }
  return out;
}

/**
 * @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2
 * @returns {{ ok: boolean, isBridge?: boolean, reason?: string }}
 */
export function canBuildEdge(x1, y1, x2, y2) {
  if (!isInside(x1, y1) || !isInside(x2, y2)) return { ok: false, reason: 'fora' };
  const dx = Math.abs(x1 - x2), dy = Math.abs(y1 - y2);
  if (dx > 1 || dy > 1 || (dx === 0 && dy === 0)) return { ok: false, reason: 'longe' };
  if (game.edges.has(edgeKey(x1, y1, x2, y2))) return { ok: false, reason: 'existe' };
  if (blocksRoad(x1, y1) || blocksRoad(x2, y2)) return { ok: false, reason: 'predio' };
  // diagonal não corta a quina de um prédio
  if (dx && dy && (blocksRoad(x1, y2) || blocksRoad(x2, y1))) return { ok: false, reason: 'predio' };
  return { ok: true, isBridge: isWater(x1, y1) || isWater(x2, y2) };
}

/** Alguma ponte já chega nesta célula de água? @param {number} x @param {number} y */
function bridgeAt(x, y) {
  if (!isWater(x, y)) return false;
  for (const ek of game.adj.get(cellKey(x, y)) || []) if (/** @type {Edge} */ (game.edges.get(ek)).isBridge) return true;
  return false;
}

/**
 * O que custa construir este trecho: asfalto em terra; sobre a água, uma ponte
 * só quando começa uma ponte nova — continuar uma ponte e chegar na outra margem
 * é de graça, então atravessar o rio custa 1 ponte.
 * @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2
 * @returns {'road' | 'bridge' | null}
 */
export function edgeCost(x1, y1, x2, y2) {
  if (!isWater(x1, y1) && !isWater(x2, y2)) return 'road';
  return bridgeAt(x1, y1) || bridgeAt(x2, y2) ? null : 'bridge';
}

/** Constrói uma aresta cobrando asfalto ou ponte. @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 */
export function buildEdge(x1, y1, x2, y2) {
  const check = canBuildEdge(x1, y1, x2, y2);
  if (!check.ok) return false;
  const stock = edgeCost(x1, y1, x2, y2);
  if (stock && !hasStock(stock)) {
    emit('toast', check.isBridge ? 'Sem pontes no estoque!' : 'Sem asfalto no estoque!');
    emit('sound', 'alert');
    return false;
  }
  if (stock) useStock(stock);
  insertEdge({ a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, isBridge: Boolean(check.isBridge), isAvenue: false, oneWay: 0, heat: 0, paid: stock });
  emit('sound', check.isBridge ? 'bridge' : 'road');
  changed();
  return true;
}

/**
 * Passo a passo entre duas células (8 direções), para um arrasto rápido não pular células.
 * @param {{x:number,y:number}} from @param {{x:number,y:number}} to
 */
export function stepCells(from, to) {
  const cells = [];
  let { x, y } = from;
  while (x !== to.x || y !== to.y) {
    x += Math.sign(to.x - x);
    y += Math.sign(to.y - y);
    cells.push({ x, y });
  }
  return cells;
}

/** Estrada ao longo de pontos (cenários), sem cobrar. @param {[number, number][]} points */
export function layPath(points) {
  for (let i = 0; i < points.length - 1; i++) {
    let prev = { x: points[i][0], y: points[i][1] };
    for (const c of stepCells(prev, { x: points[i + 1][0], y: points[i + 1][1] })) {
      insertEdge({ a: prev, b: c, isBridge: isWater(prev.x, prev.y) || isWater(c.x, c.y), isAvenue: false, oneWay: 0, heat: 0 });
      prev = c;
    }
  }
  changed();
}

/** Vira avenida (cobra uma avenida) ou, se já for, alterna o sentido. @param {Edge} e @param {boolean} cycleIfAvenue */
export function upgradeAvenue(e, cycleIfAvenue) {
  if (!e.isAvenue) {
    if (!useStock('avenue')) {
      emit('toast', 'Sem avenidas no estoque!');
      emit('sound', 'alert');
      return false;
    }
    e.isAvenue = true;
    e.oneWay = 0;
    emit('sound', 'avenue');
    changed();
    return true;
  }
  if (!cycleIfAvenue) return false;
  e.oneWay = e.oneWay === 0 ? 1 : e.oneWay === 1 ? -1 : 0;
  emit('toast', e.oneWay === 0 ? 'Avenida em mão dupla' : 'Avenida em mão única (siga a seta)');
  emit('sound', 'avenue');
  changed();
  return true;
}

/** Mão única no sentido do arrasto. @param {Edge} e @param {{x:number,y:number}} dir */
export function setOneWay(e, dir) {
  if (!e.isAvenue && !upgradeAvenue(e, false)) return;
  const dot = (e.b.x - e.a.x) * dir.x + (e.b.y - e.a.y) * dir.y;
  if (Math.abs(dot) > 0.1) {
    e.oneWay = dot > 0 ? 1 : -1;
    changed();
  }
}

/** @param {number} x @param {number} y @param {'roundabout'|'light'} kind */
export function placeJunction(x, y, kind) {
  if (!isInside(x, y)) return false;
  if (neighbors(x, y, false).length < 3) {
    emit('toast', 'Coloque em um cruzamento (3 ou mais ruas se encontrando).');
    return false;
  }
  const n = nodeAt(x, y);
  if (n.type === 'light' && kind === 'light') {
    n.phase = n.phase === 'NS' ? 'EW' : 'NS';
    n.timer = 0;
    emit('toast', `Semáforo: ${n.phase === 'NS' ? 'Norte-Sul' : 'Leste-Oeste'} verde`);
    emit('sound', 'click');
    return true;
  }
  if (n.type !== 'none') {
    emit('toast', 'Este cruzamento já tem uma melhoria.');
    return false;
  }
  if (!useStock(kind)) {
    emit('toast', kind === 'light' ? 'Sem semáforos no estoque!' : 'Sem rotatórias no estoque!');
    emit('sound', 'alert');
    return false;
  }
  n.type = kind;
  n.phase = 'NS';
  n.timer = 0;
  emit('fx', { x, y, color: '#2563eb', n: 10 });
  emit('sound', 'junction');
  changed();
  return true;
}

/** @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
export function buildMotorway(a, b) {
  if (Math.hypot(a.x - b.x, a.y - b.y) < 3) {
    emit('toast', 'A Via Expressa precisa ligar pontos mais distantes.');
    return false;
  }
  if (!useStock('motorway')) {
    emit('toast', 'Sem vias expressas no estoque!');
    return false;
  }
  game.motorways.push({ id: nextId('VX'), a: { ...a }, b: { ...b }, heat: 0 });
  nodeAt(a.x, a.y);
  nodeAt(b.x, b.y);
  emit('fx', { x: a.x, y: a.y, color: '#8b5cf6', n: 12 });
  emit('fx', { x: b.x, y: b.y, color: '#8b5cf6', n: 12 });
  emit('sound', 'motorway');
  changed();
  return true;
}

/** Demole tudo o que toca a célula e devolve o material. @param {number} x @param {number} y */
export function eraseAt(x, y) {
  const k = cellKey(x, y);
  let removed = false;

  const stopIdx = game.busStops.findIndex((s) => s.x === x && s.y === y);
  if (stopIdx !== -1) {
    const stop = game.busStops[stopIdx];
    for (let i = game.busLines.length - 1; i >= 0; i--) {
      const line = game.busLines[i];
      if (line.stopA === stop || line.stopB === stop) {
        game.buses = game.buses.filter((b) => b.line !== line);
        game.busLines.splice(i, 1);
        for (const s of [line.stopA, line.stopB]) s.lineIds = s.lineIds.filter((id) => id !== line.id);
        refund('bus');
      }
    }
    game.busStops = game.busStops.filter((s) => s.lineIds.length > 0 && s !== stop);
    removed = true;
  }

  const n = game.nodes.get(k);
  if (n && n.type !== 'none') {
    refund(n.type);
    n.type = 'none';
    removed = true;
  }

  for (let i = game.motorways.length - 1; i >= 0; i--) {
    const m = game.motorways[i];
    if ((m.a.x === x && m.a.y === y) || (m.b.x === x && m.b.y === y)) {
      game.motorways.splice(i, 1);
      refund('motorway');
      removed = true;
    }
  }

  const set = game.adj.get(k);
  if (set) {
    for (const ek of [...set]) {
      const e = /** @type {Edge} */ (game.edges.get(ek));
      deleteEdge(ek);
      if (e.isAvenue) refund('avenue');
      if (e.paid) refund(e.paid);
      removed = true;
    }
  }

  if (removed) {
    // ponto de ônibus sem estrada não serve mais
    for (const s of [...game.busStops]) if (!hasRoadAt(s.x, s.y)) eraseAt(s.x, s.y);
    emit('sound', 'erase');
    changed();
  }
  return removed;
}

/** Aresta mais próxima de um ponto do mundo (para avenida). @param {number} wx @param {number} wy */
export function nearestEdge(wx, wy) {
  let best = null, bestD = 0.48;
  for (const e of game.edges.values()) {
    const d = segDist(wx, wy, e.a.x + 0.5, e.a.y + 0.5, e.b.x + 0.5, e.b.y + 0.5);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

/** @param {number} px @param {number} py @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 */
export function segDist(px, py, x1, y1, x2, y2) {
  const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  if (!l2) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}
