// roads.js — grafo viário: estradas, pontes, avenidas, mão única, rotatórias,
// semáforos e vias expressas. Mantém um índice célula → arestas para que achar
// vizinhos não precise varrer a rede inteira.
import { curveOf, along, nearest, smooth, knots, tooSharp } from './express.js';
import { truckHome } from './vehicles.js';
import { cellKey, edgeKey, isInside, isWater, blocksRoad, footprint, onYard } from './grid.js';
import { game, infinite, emit, nextId, works } from './state.js';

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

// ---------- desfazer ----------
// Cada traço/toque do jogador é uma ação: as mudanças na rede vão para um diário
// e, ao desfazer, voltam na ordem inversa junto com a diferença de estoque.
/** @typedef {{ t: 'add' | 'del', e: Edge } | { t: 'av', e: Edge, isAvenue: boolean, oneWay: 0 | 1 | -1 } | { t: 'node', n: import('./state.js').RoadNode, type: 'none' | 'roundabout' | 'light' } | { t: 'mwvia', m: import('./state.js').Motorway, via: {x:number,y:number}[] | undefined } | { t: 'mwadd' | 'mwdel', m: import('./state.js').Motorway } | { t: 'dpadd' | 'dpdel', d: import('./state.js').Depot } | { t: 'zone', z: typeof game.zones }} Op */
/** @type {Op[] | null} */
let journal = null;
/** @type {Record<string, number>} */
let inv0 = {};
/** @type {{ ops: Op[], delta: Record<string, number> }[]} */
const undoStack = [];
const UNDO_MAX = 30;

/** @param {Op} op */
export function rec(op) {
  if (journal) journal.push(op);
}

/** Começa a registrar uma ação do jogador. */
export function beginAction() {
  journal = [];
  inv0 = { ...game.inventory };
}

/** Fecha a ação (só entra no histórico se mudou algo). */
export function endAction() {
  if (journal && journal.length) {
    /** @type {Record<string, number>} */
    const delta = {};
    for (const k of Object.keys(game.inventory)) {
      const d = /** @type {any} */ (game.inventory)[k] - (inv0[k] || 0);
      if (k !== 'bus' && Number.isFinite(d) && d) delta[k] = d; // linha de ônibus demolida não volta
    }
    undoStack.push({ ops: journal, delta });
    if (undoStack.length > UNDO_MAX) undoStack.shift();
    emit('undo');
  }
  journal = null;
}

export const canUndo = () => undoStack.length > 0;
export function clearUndo() {
  undoStack.length = 0;
  emit('undo');
}

/** Desfaz a última ação. */
export function undo() {
  const act = undoStack.pop();
  if (!act) return false;
  for (const op of [...act.ops].reverse()) {
    if (op.t === 'add') {
      const ek = edgeKey(op.e.a.x, op.e.a.y, op.e.b.x, op.e.b.y);
      if (game.edges.get(ek) === op.e) deleteEdge(ek);
    } else if (op.t === 'del') {
      // se um prédio nasceu no lugar, a estrada não volta e o material fica com você
      if (blocksRoad(op.e.a.x, op.e.a.y) || blocksRoad(op.e.b.x, op.e.b.y)) {
        if (op.e.paid) act.delta[op.e.paid] = (act.delta[op.e.paid] || 0) - 1;
        if (op.e.isAvenue) act.delta.avenue = (act.delta.avenue || 0) - 1;
      } else insertEdge(op.e);
    } else if (op.t === 'av') {
      op.e.isAvenue = op.isAvenue;
      op.e.oneWay = op.oneWay;
    } else if (op.t === 'node') {
      op.n.type = op.type;
    } else if (op.t === 'mwadd') {
      game.motorways = game.motorways.filter((m) => m !== op.m);
    } else if (op.t === 'mwvia') {
      op.m.via = op.via;
    } else if (op.t === 'dpadd') {
      removeDepot(op.d);
    } else if (op.t === 'dpdel') {
      game.depots.push(op.d); game.trucks.push(...op.d.trucks);
    } else if (op.t === 'zone') {
      game.zones = op.z;
    } else if (op.t === 'mwdel') {
      game.motorways.push(op.m);
    }
  }
  if (!infinite()) {
    for (const [k, d] of Object.entries(act.delta)) {
      const key = /** @type {StockKey} */ (k);
      game.inventory[key] = Math.max(0, game.inventory[key] - d);
    }
  }
  emit('inventory');
  emit('sound', 'erase');
  changed();
  emit('undo');
  return true;
}

/** Alaga ou seca trechos (muda as rotas). @param {Edge[]} edges @param {boolean} on */
export function setFlooded(edges, on) {
  for (const e of edges) e.flooded = on;
  changed();
}

/** Marca ou libera um trecho por incidente (muda as rotas). @param {Edge} e @param {'acidente' | 'ponte' | null} kind */
export function setBlocked(e, kind) {
  e.blocked = kind;
  changed();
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
      if (respectOneWay && (e.blocked || e.flooded)) continue; // incidente ou alagamento: as rotas desviam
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

/** @param {number} x @param {number} y */
export const homeAt = (x, y) => game.homes.some((h) => h.x === x && h.y === y);
/** Quantas ruas chegam na célula. @param {number} x @param {number} y */
export const ways = (x, y) => (game.adj.get(cellKey(x, y)) || { size: 0 }).size;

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
  // a rua termina na casa: cada uma tem uma entrada só, e ninguém passa por dentro dela
  const h1 = homeAt(x1, y1), h2 = homeAt(x2, y2);
  if ((h1 && h2) || (h1 && ways(x1, y1)) || (h2 && ways(x2, y2))) return { ok: false, reason: 'casa' };
  // diagonal não corta a quina de um prédio
  if (dx && dy && (blocksRoad(x1, y2) || blocksRoad(x2, y1))) return { ok: false, reason: 'predio' };
  const isBridge = isWater(x1, y1) || isWater(x2, y2);
  // durante a chuva forte a margem está alagada: só dá para fazer ponte
  if (!isBridge && game.event && game.event.id === 'chuva' && (bank(x1, y1) || bank(x2, y2))) return { ok: false, reason: 'alagado' };
  return { ok: true, isBridge };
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

/** Célula de terra na beira da água. @param {number} x @param {number} y */
function bank(x, y) {
  if (isWater(x, y)) return false;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isWater(x + dx, y + dy)) return true;
  return false;
}

/** Constrói uma aresta cobrando asfalto ou ponte. @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 */
export function buildEdge(x1, y1, x2, y2) {
  const check = canBuildEdge(x1, y1, x2, y2);
  if (check.reason === 'alagado') emit('toast', '🌧️ A margem está alagada: espere a chuva passar para construir aqui.');
  if (!check.ok) return false;
  const stock = edgeCost(x1, y1, x2, y2);
  if (stock && !hasStock(stock)) {
    emit('toast', check.isBridge ? 'Sem pontes no estoque!' : 'Sem asfalto no estoque!');
    emit('sound', 'alert');
    return false;
  }
  if (stock) useStock(stock);
  const e = /** @type {Edge} */ ({ a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, isBridge: Boolean(check.isBridge), isAvenue: false, oneWay: 0, heat: 0, paid: stock });
  insertEdge(e);
  rec({ t: 'add', e });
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

/**
 * Menor caminho por fora de prédios e casas; aproveita rua que já existe e evita água.
 * @param {{x:number,y:number}} from @param {{x:number,y:number}} to @param {boolean} [bridges] pode passar por água
 * @returns {{x:number,y:number}[] | null} células depois de `from`, até `to`
 */
export function detour(from, to, bridges = false) {
  const x0 = Math.min(from.x, to.x) - 6, x1 = Math.max(from.x, to.x) + 6, y0 = Math.min(from.y, to.y) - 6, y1 = Math.max(from.y, to.y) + 6;
  const dist = new Map([[cellKey(from.x, from.y), 0]]), prev = new Map(), open = [{ ...from, d: 0 }];
  while (open.length) {
    let m = 0;
    for (let i = 1; i < open.length; i++) if (open[i].d < open[m].d) m = i;
    const c = open.splice(m, 1)[0];
    if (c.x === to.x && c.y === to.y) {
      const out = [];
      for (let q = c; q && (q.x !== from.x || q.y !== from.y); q = prev.get(cellKey(q.x, q.y))) out.unshift({ x: q.x, y: q.y });
      return out;
    }
    if (c.d > (dist.get(cellKey(c.x, c.y)) ?? Infinity)) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = c.x + dx, y = c.y + dy, end = x === to.x && y === to.y;
      if ((!dx && !dy) || x < x0 || x > x1 || y < y0 || y > y1 || !isInside(x, y) || blocksRoad(x, y) || (!end && homeAt(x, y))) continue;
      if (dx && dy && [[c.x, y], [x, c.y]].some(([qx, qy]) => blocksRoad(qx, qy) || homeAt(qx, qy))) continue;
      const wet = isWater(x, y);
      if (wet && !bridges) continue;
      const has = game.edges.has(edgeKey(c.x, c.y, x, y));
      if (!has && end && homeAt(x, y) && ways(x, y)) continue;
      const d = c.d + (dx && dy ? 1.42 : 1) * (has ? 0.3 : 1) + (wet && !has ? 6 : 0), k = cellKey(x, y);
      if (d < (dist.get(k) ?? Infinity)) { dist.set(k, d); prev.set(k, c); open.push({ x, y, d }); }
    }
  }
  return null;
}

/** Por dentro de um prédio, ou cortando a quina dele? @param {Edge} e @param {{x:number,y:number}[]} cells */
const crosses = (e, cells) => cells.some((c) => (c.x === e.a.x && c.y === e.a.y) || (c.x === e.b.x && c.y === e.b.y)
  || (e.a.x !== e.b.x && e.a.y !== e.b.y && ((c.x === e.a.x && c.y === e.b.y) || (c.x === e.b.x && c.y === e.a.y))));

/**
 * Refaz por fora toda rua que atravessa um prédio ou uma casa (traçado das fases e cidades
 * salvas antes desta regra). Não cobra nada; se não houver por onde contornar, deixa como está.
 * @returns {number} quantos trechos foram refeitos
 */
export function roadsAroundBuildings() {
  let fixed = 0;
  /** @param {{x:number,y:number}[]} cells @param {{x:number,y:number} | null} home */
  const around = (cells, home) => {
    const old = [...game.edges.values()].filter((e) => (home ? (e.a.x === home.x && e.a.y === home.y) || (e.b.x === home.x && e.b.y === home.y) : crosses(e, cells)));
    if (home ? old.length < 2 : !old.length) return;
    const ends = [], seen = new Set(), added = /** @type {string[]} */ ([]);
    for (const e of old) for (const p of [e.a, e.b]) { const k = cellKey(p.x, p.y); if (!seen.has(k) && !cells.some((c) => c.x === p.x && c.y === p.y)) { seen.add(k); ends.push(p); } }
    ends.sort((p, q) => Number(homeAt(p.x, p.y)) - Number(homeAt(q.x, q.y))); // começa por uma rua, não por uma casa
    for (const e of old) deleteEdge(edgeKey(e.a.x, e.a.y, e.b.x, e.b.y));
    const isAvenue = old.some((e) => e.isAvenue);
    /** @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
    const lay = (a, b) => {
      const k = edgeKey(a.x, a.y, b.x, b.y);
      if (game.edges.has(k)) return;
      insertEdge({ a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, isBridge: isWater(a.x, a.y) || isWater(b.x, b.y), isAvenue, oneWay: 0, heat: 0, paid: null });
      added.push(k);
    };
    let ok = true;
    for (const p of ends.slice(1)) {
      const way = detour(ends[0], p, true);
      if (!way) { ok = false; break; }
      let q = ends[0];
      for (const c of way) { lay(q, c); q = c; }
    }
    if (ok && home && ends.length) lay(ends[0], home);
    if (!ok) { for (const k of added) deleteEdge(k); for (const e of old) insertEdge(e); return; }
    for (const c of cells) { // semáforo ou rotatória que ficou sem cruzamento volta para o estoque
      const n = game.nodes.get(cellKey(c.x, c.y));
      if (n && n.type !== 'none') { game.inventory[n.type] = (game.inventory[n.type] || 0) + 1; n.type = 'none'; }
    }
    fixed++;
  };
  for (const b of works()) around(footprint(b), null);
  for (const h of game.homes) around([{ x: h.x, y: h.y }], h);
  if (fixed) changed();
  return fixed;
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
  const before = /** @type {Op} */ ({ t: 'av', e, isAvenue: e.isAvenue, oneWay: e.oneWay });
  if (!e.isAvenue) {
    if (!useStock('avenue')) {
      emit('toast', 'Sem avenidas no estoque!');
      emit('sound', 'alert');
      return false;
    }
    rec(before);
    e.isAvenue = true;
    e.oneWay = 0;
    emit('sound', 'avenue');
    changed();
    return true;
  }
  if (!cycleIfAvenue) return false;
  rec(before);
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
    rec({ t: 'av', e, isAvenue: true, oneWay: e.oneWay });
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
  rec({ t: 'node', n, type: 'none' });
  n.type = kind;
  n.phase = 'NS';
  n.timer = 0;
  emit('fx', { x, y, color: '#2563eb', n: 10 });
  emit('sound', 'junction');
  changed();
  return true;
}

/** Esta curva serve? Devolve o motivo quando não. @param {import('./state.js').Motorway} m @param {{x:number,y:number}[]} via @returns {'' | 'predio' | 'fechada' | 'fora'} */
export function bendProblem(m, via) {
  const c = smooth(knots({ ...m, via }));
  if (c.pts.some((p) => !isInside(Math.floor(p.x), Math.floor(p.y)))) return 'fora';
  return tooSharp(c) ? 'fechada' : expressHits(m.a, m.b, via) ? 'predio' : '';
}
/** Menor curva que desvia dos prédios entre dois pontos. @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
function dodge(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), m = { id: '', a, b, heat: 0 };
  for (let off = 1; off <= Math.min(6, len * 0.45); off += 0.5) for (const t of [0.5, 0.33, 0.67]) for (const s of [1, -1]) {
    const via = [{ x: a.x + 0.5 + dx * t - (dy / len) * off * s, y: a.y + 0.5 + dy * t + (dx / len) * off * s }];
    if (!bendProblem(m, via)) return via;
  }
  return null;
}
/** Muda as curvas de uma via expressa pronta (de graça, dá para desfazer). @param {import('./state.js').Motorway} m @param {{x:number,y:number}[]} via */
export function bendMotorway(m, via) {
  if (bendProblem(m, via)) return false;
  rec({ t: 'mwvia', m, via: m.via });
  m.via = via.length ? via : undefined;
  emit('sound', 'click');
  changed();
  return true;
}

/** @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
export function buildMotorway(a, b) {
  if (Math.hypot(a.x - b.x, a.y - b.y) < 3) {
    emit('toast', 'A Via Expressa precisa ligar pontos mais distantes.');
    return false;
  }
  const via = expressHits(a, b) ? dodge(a, b) : [];
  if (!via) {
    emit('toast', 'Não achei caminho para a Via Expressa entre os prédios. Escolha outro ponto.');
    emit('sound', 'alert');
    return false;
  }
  if (!useStock('motorway')) {
    emit('toast', 'Sem vias expressas no estoque!');
    return false;
  }
  /** @type {import('./state.js').Motorway} */ const m = { id: nextId('VX'), a: { ...a }, b: { ...b }, heat: 0, ...(via.length ? { via } : {}) };
  game.motorways.push(m);
  rec({ t: 'mwadd', m });
  nodeAt(a.x, a.y);
  nodeAt(b.x, b.y);
  emit('fx', { x: a.x, y: a.y, color: '#8b5cf6', n: 12 });
  emit('fx', { x: b.x, y: b.y, color: '#8b5cf6', n: 12 });
  emit('sound', 'motorway');
  changed();
  return true;
}

/** @param {import('./state.js').Depot} d */
function removeDepot(d) {
  game.depots = game.depots.filter((o) => o !== d);
  game.trucks = game.trucks.filter((t) => t.factory !== d);
}

/**
 * Demole o que está na célula e devolve o material. Primeiro as melhorias (ponto
 * de ônibus, rotatória/semáforo, via expressa); se não houver nenhuma, as ruas.
 * @param {number} x @param {number} y
 */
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

  const dep = game.depots.find((d) => Math.abs(d.x - x) <= 1 && (d.y === y || (d.deep && d.y - 1 === y)));
  if (dep) {
    for (const t of dep.trucks) if (t.lot !== dep || t.state !== 'IDLE') truckHome(t);
    removeDepot(dep);
    rec({ t: 'dpdel', d: dep });
    refund('depot');
    removed = true;
  }

  const n = game.nodes.get(k);
  if (n && n.type !== 'none') {
    rec({ t: 'node', n, type: n.type });
    refund(n.type);
    n.type = 'none';
    removed = true;
  }

  for (let i = game.motorways.length - 1; i >= 0; i--) {
    const m = game.motorways[i];
    if ((m.a.x === x && m.a.y === y) || (m.b.x === x && m.b.y === y)) {
      rec({ t: 'mwdel', m });
      game.motorways.splice(i, 1);
      refund('motorway');
      removed = true;
    }
  }

  // demolição em camadas: se havia ponto de ônibus, cruzamento ou via expressa
  // aqui, este toque tira só isso; a rua sai no toque seguinte
  const set = removed ? null : game.adj.get(k);
  if (set) {
    for (const ek of [...set]) {
      const e = /** @type {Edge} */ (game.edges.get(ek));
      deleteEdge(ek);
      rec({ t: 'del', e });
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

// ---------- medidas da rua (1 célula ≈ 11 m) ----------
/** Avenida em diagonal colada numa casa: fica com uma faixa de cada lado, para não passar por cima dela. @param {Edge} e */
function squeezed(e) {
  if (e.a.x === e.b.x || e.a.y === e.b.y) return false;
  return game.homes.some((h) => (h.x === e.a.x && h.y === e.b.y) || (h.x === e.b.x && h.y === e.a.y));
}
/** Metade da largura do asfalto. @param {Edge} e */
export const roadHalf = (e) => (e.isAvenue ? (squeezed(e) ? 0.31 : 0.44) : 0.29);
/** Distância da faixa ao meio da rua. Na avenida, caminhão e ônibus vão pela direita e os carros se dividem. @param {Edge | null} e @param {any} v */
export function laneShift(e, v) {
  if (!e || !e.isAvenue) return 0.145;
  if (squeezed(e)) return 0.155;
  return v.kind === 'car' && v.side ? 0.105 : 0.31;
}

/**
 * Medidas da rotatória: raio do asfalto e das faixas. Com avenida chegando ela alarga
 * e ganha duas faixas; colada num prédio, alarga menos e fica com uma.
 * @param {number} x @param {number} y
 */
export function ringOf(x, y) {
  let avenue = false;
  for (const k of game.adj.get(cellKey(x, y)) || []) if (game.edges.get(k)?.isAvenue) avenue = true;
  if (!avenue) return { r: 0.59, lanes: [0.405], island: 1 };
  const tight = game.homes.some((h) => Math.abs(h.x - x) + Math.abs(h.y - y) === 1) || works().some((b) => Math.abs(b.x - x) <= 2 && y - b.y <= 1 && y - b.y >= (b.deep ? -2 : -1));
  return tight ? { r: 0.62, lanes: [0.43], island: 1.1 } : { r: 0.73, lanes: [0.375, 0.57], island: 1.15 };
}

/** Toque com a ferramenta Avenida na rotatória: alarga todas as ruas que chegam nela, até onde o estoque der. @param {number} x @param {number} y */
export function widenRoundabout(x, y) {
  if (game.nodes.get(cellKey(x, y))?.type !== 'roundabout') return false;
  const legs = [...(game.adj.get(cellKey(x, y)) || [])].map((k) => game.edges.get(k)).filter((e) => e && !e.isAvenue);
  if (!legs.length) { emit('toast', 'Esta rotatória já é de avenida.'); return true; }
  let n = 0;
  for (const e of legs) { if (!upgradeAvenue(/** @type {Edge} */ (e), false)) break; n++; }
  if (n) emit('toast', n === legs.length ? 'Rotatória alargada: virou avenida!' : `Faltou avenida no estoque: ${n} de ${legs.length} ruas alargadas.`);
  return true;
}

/** Distância de um ponto até a beira da pista mais próxima (negativo: em cima dela). Não conta as vias expressas. @param {number} x @param {number} y */
export function clearOfRoads(x, y) {
  let d = 9;
  for (let cy = Math.floor(y) - 1; cy <= Math.floor(y) + 1; cy++) for (let cx = Math.floor(x) - 1; cx <= Math.floor(x) + 1; cx++) {
    for (const k of game.adj.get(cellKey(cx, cy)) || []) { const e = /** @type {Edge} */ (game.edges.get(k)); d = Math.min(d, segDist(x, y, e.a.x + 0.5, e.a.y + 0.5, e.b.x + 0.5, e.b.y + 0.5) - roadHalf(e)); }
    if (game.nodes.get(cellKey(cx, cy))?.type === 'roundabout') d = Math.min(d, Math.hypot(x - cx - 0.5, y - cy - 0.5) - ringOf(cx, cy).r);
  }
  return d;
}

/** @type {WeakMap<object, { v: number, ends: [number, number] }>} */ const endsOf = new WeakMap();
/** Quanto a via expressa anda no chão em cada ponta, até sair do cruzamento, antes de a rampa subir. @param {import('./state.js').Motorway} m @returns {[number, number]} */
export function expressEnds(m) {
  const had = endsOf.get(m);
  if (had && had.v === game.graphVersion) return had.ends;
  const c = curveOf(m), max = Math.max(0, Math.min(1.8, (c.len - 3) / 2));
  const flat = (/** @type {boolean} */ back) => {
    let last = 0;
    for (let d = 0.5; d <= max + 0.45 && d - last < 0.8; d += 0.1) { const p = along(c, back ? c.len - d : d); if ([-0.34, 0, 0.34].some((o) => clearOfRoads(p.x - p.uy * o, p.y + p.ux * o) < 0)) last = d; }
    return Math.min(max, Math.max(0, last - 0.45));
  };
  /** @type {[number, number]} */ const ends = [flat(false), flat(true)];
  endsOf.set(m, { v: game.graphVersion, ends });
  return ends;
}

/** A via expressa de `a` até `b` (passando por `via`) entraria num prédio, casa ou pátio? @param {{x:number,y:number}} a @param {{x:number,y:number}} b @param {{x:number,y:number}[]} [via] */
export function expressHits(a, b, via = []) {
  const c = smooth(knots({ a, b, via })), n = Math.ceil(c.len * 10);
  for (let i = 0; i <= n; i++) {
    const p = along(c, (c.len * i) / n), x = p.x - 0.5, y = p.y - 0.5;
    if (game.homes.some((h) => Math.abs(h.x - x) < 0.72 && Math.abs(h.y - y) < 0.72)) return true;
    if (works().some((q) => onYard(q, p.x, p.y, 1.85, 0.85))) return true;
  }
  return false;
}

/**
 * Onde fica o abrigo do ponto de ônibus: na calçada livre mais perto da célula, de frente
 * para a rua, sem cair em pista, prédio, pátio, água nem poste.
 * @param {{ x: number, y: number }} s @param {{ x: number, z: number }[]} [posts]
 * @returns {{ x: number, y: number, a: number, free: number }} a = giro; free = folga até a pista mais próxima (negativo: em cima dela)
 */
export function stopSpot(s, posts = []) {
  const cx = s.x + 0.5, cy = s.y + 0.5, near = [], rings = [];
  for (const e of game.edges.values()) if (Math.abs(e.a.x - s.x) <= 3 && Math.abs(e.a.y - s.y) <= 3) near.push(e);
  for (const n of game.nodes.values()) if (n.type === 'roundabout' && Math.abs(n.x - s.x) <= 3 && Math.abs(n.y - s.y) <= 3) rings.push({ x: n.x + 0.5, y: n.y + 0.5, r: ringOf(n.x, n.y).r });
  /** @param {number} x @param {number} y */
  const clear = (x, y) => {
    let d = 9;
    for (const e of near) d = Math.min(d, segDist(x, y, e.a.x + 0.5, e.a.y + 0.5, e.b.x + 0.5, e.b.y + 0.5) - roadHalf(e));
    for (const g of rings) d = Math.min(d, Math.hypot(x - g.x, y - g.y) - g.r);
    for (const m of game.motorways) d = Math.min(d, nearest(curveOf(m), x, y).dist - 0.36);
    return d;
  };
  /** @param {number} x @param {number} y */
  const taken = (x, y) => isWater(Math.floor(x), Math.floor(y)) || !isInside(Math.floor(x), Math.floor(y))
    || game.homes.some((h) => Math.abs(x - h.x - 0.5) < 0.5 && Math.abs(y - h.y - 0.5) < 0.52)
    || works().some((b) => onYard(b, x, y, 1.66, 0.68));
  let best = { x: cx, y: cy - 0.46, a: 0, free: -9 }, score = -Infinity;
  for (const k of game.adj.get(cellKey(s.x, s.y)) || []) {
    const e = /** @type {Edge} */ (game.edges.get(k)), o = e.a.x === s.x && e.a.y === s.y ? e.b : e.a, len = Math.hypot(o.x - s.x, o.y - s.y), ux = (o.x - s.x) / len, uy = (o.y - s.y) / len;
    for (const side of [1, -1]) for (let t = -0.3; t <= 1.01; t += 0.1) {
      const nx = -uy * side, ny = ux * side, off = roadHalf(e) + 0.19, x = cx + ux * t + nx * off, y = cy + uy * t + ny * off;
      // cantos do abrigo (0,58 de comprido, com a placa numa ponta)
      const pts = [[-0.24, -0.13], [-0.24, 0.12], [0.03, -0.13], [0.03, 0.12], [0.33, -0.13], [0.33, 0.12]].map(([u, v]) => [x - ny * u - nx * v, y + nx * u - ny * v]);
      const free = Math.min(...pts.map(([px, py]) => clear(px, py))), bad = pts.some(([px, py]) => taken(px, py)), post = posts.some((q) => Math.hypot(q.x - x, q.z - y) < 0.38);
      const value = (free > 0.02 ? 0 : free * 20 - 5) - (bad ? 8 : 0) - (post ? 2 : 0) - Math.abs(t) + (ny < 0 ? 0.05 : 0);
      if (value > score) { score = value; best = { x, y, a: Math.atan2(-nx, -ny), free }; }
    }
  }
  return best;
}
