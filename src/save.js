// save.js — salva a cidade no aparelho e retoma depois. Veículos não são salvos:
// voltam para a garagem (a carga em trânsito volta para a fábrica).
import { game, newGame, setGame } from './state.js';
import { setTerrain } from './grid.js';
import { insertEdge, nodeAt, roadsAroundBuildings } from './roads.js';
import { addFactory, addHome, addShop, addFarm, addDepot, farmTrucks, settleYards } from './zones.js';
import { createBus } from './vehicles.js';
import { findPath } from './pathfind.js';
import { applySize } from './setup.js';
import { SHIFT, SPOTS } from './lots.js';
import { guessUse } from './economy.js';
import { restoreIncident } from './events.js';
import { COLS, ROWS, SCENARIO_BY_ID, SIZE_BY_ID } from './config.js';
import { applyTech } from './tech.js';
import { MAX_BENDS } from './express.js';
import { ensureDaily } from './daily.js';

export const SAVE_KEY = 'traffic-architect-save-v1';
const VERSION = 1;

/** @param {number} n */
const num = (n) => (n === Infinity ? 'inf' : n);
/** @param {any} n */
const unnum = (n) => (n === 'inf' ? Infinity : n);

export function serialize() {
  const g = game;
  return {
    v: VERSION,
    savedAt: Date.now(),
    mode: g.mode, map: g.map, scenarioId: g.scenarioId, size: g.size, cols: g.cols, seed: g.seed,
    time: g.time, week: g.week, weekTimer: g.weekTimer, spawnTimer: g.spawnTimer, spawnInterval: g.spawnInterval,
    nextId: g.nextId, tech: g.tech, rp: g.rp, milestones: g.milestones, rpBuys: g.rpBuys, event: g.event, eventTimer: g.eventTimer, eventCount: g.eventCount, goods: g.goods, sales: g.sales, helps: g.helps, busTrips: g.busTrips, carTrips: g.carTrips, goal: g.goal, tools: g.tools, campaign: g.campaign, endgameDone: g.endgameDone, goalHeld: g.goalHeld, arrived: g.arrived, scriptIdx: g.scriptIdx,
    inventory: Object.fromEntries(Object.entries(g.inventory).map(([k, n]) => [k, num(n)])),
    edges: [...g.edges.values()].map((e) => [e.a.x, e.a.y, e.b.x, e.b.y, e.isBridge ? 1 : 0, e.isAvenue ? 1 : 0, e.oneWay, e.paid || 0, e.flooded ? 1 : 0]),
    nodes: [...g.nodes.values()].filter((n) => n.type !== 'none').map((n) => [n.x, n.y, n.type, n.phase]),
    motorways: g.motorways.map((m) => [m.a.x, m.a.y, m.b.x, m.b.y, ...(m.via || []).flatMap((p) => [p.x, p.y])]),
    stops: g.busStops.map((s) => [s.id, s.x, s.y]),
    lines: g.busLines.map((l) => [l.id, l.color, l.stopA.id, l.stopB.id]),
    homes: g.homes.map((h) => [h.id, h.x, h.y, h.tier, h.xp]),
    factories: g.factories.map((f) => [f.id, f.x, f.y, f.workers, f.goods + (f.truck ? f.truck.cargo : 0) + g.trucks.reduce((n, t) => n + (t.role === 'depot' && !t.hay && t.cargo && (t.src || g.factories[0]) === f ? t.cargo : 0), 0), f.progress, f.raw, f.lvl, f.use]),
    farms: g.farms.map((f) => [f.id, f.x, f.y, f.goods + g.trucks.reduce((n, t) => n + (t.hay && (t.role === 'farm' ? t.factory : t.src || g.farms[0]) === f ? t.cargo : 0), 0), f.progress, f.lvl, f.use]),
    depots: g.depots.map((d) => [d.id, d.x, d.y, d.lvl, d.use]),
    zones: [...g.zones].map(([k, z]) => `${k},${z}`).join(' '),
    chain: g.chain, planned: g.planned, rawMoved: g.rawMoved, depotGoods: g.depotGoods, orders: g.orders, order: g.order, orderTimer: g.orderTimer, ordersDone: g.ordersDone, stage: g.stage,
    rush: g.rush, economy: g.economy, money: Math.round(g.money), ledger: g.ledger, report: g.report, bought: g.bought,
    shops: g.shops.map((s) => [s.id, s.type, s.x, s.y, s.goods, s.queue, s.alert, s.lvl, s.use]),
  };
}

/** Curvas da via expressa guardadas depois das duas pontas; valores estranhos são ignorados. @param {number[]} m */
function viaOf(m) {
  const via = [];
  for (let i = 4; i + 1 < m.length && via.length < MAX_BENDS; i += 2) if (m[i] >= 0 && m[i] <= COLS && m[i + 1] >= 0 && m[i + 1] <= ROWS) via.push({ x: m[i], y: m[i + 1] });
  return via.length ? { via } : {};
}

/** @param {any} d */
export function deserialize(d) {
  if (d) ensureDaily(d.scenarioId);
  if (!d || d.v !== VERSION) return false;
  const g = newGame();
  setGame(g);
  Object.assign(g, {
    mode: d.mode, map: d.map, scenarioId: d.scenarioId || '', time: d.time, week: d.week,
    weekTimer: d.weekTimer, spawnTimer: d.spawnTimer, spawnInterval: d.spawnInterval,
    goods: d.goods, sales: d.sales, busTrips: d.busTrips, carTrips: d.carTrips || 0, goal: d.goal || null, tools: d.tools || null, campaign: Boolean(d.campaign), endgameDone: Boolean(d.endgameDone), goalHeld: d.goalHeld || 0, helps: d.helps || 0, arrived: d.arrived ?? 99 /* salva antes das chegadas: termina como começou */, scriptIdx: d.scriptIdx || 0,
    tech: d.tech || [], rp: d.rp || 0, milestones: d.milestones || [], rpBuys: d.rpBuys || {}, event: d.event || null, eventTimer: d.eventTimer ?? 200, eventCount: d.eventCount ?? 0,
  });
  // cidades salvas antes dos pedidos e da transportadora: ganham os dois
  const old = d.zones === undefined, free = d.mode !== 'scenarios';
  Object.assign(g, { chain: d.chain || 0, planned: d.planned || 0, rawMoved: d.rawMoved || 0, depotGoods: d.depotGoods || 0, orders: old ? free : Boolean(d.orders), order: d.order || null, orderTimer: d.orderTimer ?? 100, ordersDone: d.ordersDone || 0, stage: d.stage || 0 });
  // cidades de antes do relógio e do caixa: a carreira e as fases em etapas ganham os dois
  const long = Boolean(SCENARIO_BY_ID[d.scenarioId]?.stages) && !free;
  Object.assign(g, { rush: d.rush ?? (free || long), economy: d.economy ?? (d.mode === 'career' || long), money: d.money ?? 300, ledger: { ...g.ledger, ...d.ledger }, report: d.report || null, bought: d.bought || {} });
  for (const z of String(d.zones || '').split(' ')) { const [x, y, k] = z.split(','); if (k === 'R' || k === 'I' || k === 'C') g.zones.set(`${Number(x)},${Number(y)}`, k); }
  g.inventory = /** @type {any} */ (Object.fromEntries(Object.entries(d.inventory).map(([k, n]) => [k, unnum(n)])));
  if (g.inventory.depot === undefined) g.inventory.depot = !old || !free ? 0 : d.mode === 'creative' ? Infinity : 1;
  g.seed = d.seed || 1;
  applySize(g, d.size || 'medium', d.cols !== SIZE_BY_ID[d.size || 'medium']?.cols); // sem `cols`: salvo antes de os mapas crescerem
  setTerrain(g, g.map, g.seed);
  for (const [ax, ay, bx, by, br, av, ow, paid, fl] of d.edges) {
    insertEdge({ a: { x: ax, y: ay }, b: { x: bx, y: by }, isBridge: !!br, isAvenue: !!av, oneWay: ow, heat: 0, paid: paid || null, flooded: Boolean(fl) });
  }
  for (const [x, y, type, phase] of d.nodes) Object.assign(nodeAt(x, y), { type, phase });
  g.motorways = d.motorways.map((/** @type {number[]} */ m, /** @type {number} */ i) => ({ id: `VX-s${i}`, a: { x: m[0], y: m[1] }, b: { x: m[2], y: m[3] }, heat: 0, ...viaOf(m) }));
  for (const [id, x, y, tier, xp] of d.homes) Object.assign(addHome(x, y, 1, tier), { id, xp });
  for (const [id, x, y, workers, goods, progress, raw, lvl, use] of d.factories) {
    // os carros voltam para casa ao carregar; quem estava no turno termina a metade que faltava
    const n = Math.min(SPOTS.length, workers);
    Object.assign(addFactory(x, y), { id, workers: n, crew: Array(n).fill(SHIFT / 2), goods, progress, raw: raw ?? 4, lvl: lvl || 0, use: use || 0 });
  }
  for (const [id, x, y, goods, progress, lvl, use] of d.farms || []) Object.assign(addFarm(x, y), { id, goods, progress, lvl: lvl || 0, use: use || 0 });
  for (const [id, x, y, lvl, use] of d.depots || []) Object.assign(addDepot(x, y), { id, lvl: lvl || 0, use: use || 0 });
  for (const [id, type, x, y, goods, queue, alert, lvl, use] of d.shops) Object.assign(addShop(type, x, y), { id, goods, queue, alert, lvl: lvl || 0, use: use || 0 });
  roadsAroundBuildings(); // cidade salva antes da regra: a rua sai de dentro dos prédios
  /** @type {Map<string, any>} */
  const stops = new Map();
  for (const [id, x, y] of d.stops) {
    const s = { id, x, y, lineIds: /** @type {string[]} */ ([]) };
    stops.set(id, s);
    g.busStops.push(s);
  }
  for (const [id, color, a, b] of d.lines) {
    const stopA = stops.get(a), stopB = stops.get(b);
    if (!stopA || !stopB) continue;
    const line = { id, color, stopA, stopB };
    g.busLines.push(line);
    stopA.lineIds.push(id);
    stopB.lineIds.push(id);
    g.buses.push(createBus(line, findPath(stopA, stopB) || [stopA]));
  }
  if ((d.shops[0] || d.factories[0] || []).length < 9) guessUse(); // cidade salva antes dos estágios
  farmTrucks();
  settleYards();
  applyTech(); // capacidades conforme a pesquisa e o tamanho de cada prédio
  restoreIncident();
  g.nextId = d.nextId; // depois de recriar os prédios, que consumiram ids
  g.graphVersion++;
  g.running = true;
  return true;
}

export function saveGame() {
  if (!game.running || game.over) return false;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(serialize()));
    return true;
  } catch {
    return false;
  }
}

/** @returns {any | null} */
export function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function loadGame() {
  const d = readSave();
  return d ? deserialize(d) : false;
}

export function deleteSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* sem armazenamento */ }
}
