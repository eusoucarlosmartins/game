// save.js — salva a cidade no aparelho e retoma depois. Veículos não são salvos:
// voltam para a garagem (a carga em trânsito volta para a fábrica).
import { game, newGame, setGame } from './state.js';
import { setTerrain } from './grid.js';
import { insertEdge, nodeAt, roadsAroundBuildings } from './roads.js';
import { addFactory, addHome, addShop } from './zones.js';
import { createBus } from './vehicles.js';
import { findPath } from './pathfind.js';
import { applySize } from './setup.js';
import { SHIFT, SPOTS } from './lots.js';
import { restoreIncident } from './events.js';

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
    mode: g.mode, map: g.map, scenarioId: g.scenarioId, size: g.size, seed: g.seed,
    time: g.time, week: g.week, weekTimer: g.weekTimer, spawnTimer: g.spawnTimer, spawnInterval: g.spawnInterval,
    nextId: g.nextId, tech: g.tech, rp: g.rp, milestones: g.milestones, rpBuys: g.rpBuys, event: g.event, eventTimer: g.eventTimer, eventCount: g.eventCount, goods: g.goods, sales: g.sales, busTrips: g.busTrips, carTrips: g.carTrips, goal: g.goal, tools: g.tools, campaign: g.campaign, endgameDone: g.endgameDone, goalHeld: g.goalHeld, scriptIdx: g.scriptIdx,
    inventory: Object.fromEntries(Object.entries(g.inventory).map(([k, n]) => [k, num(n)])),
    edges: [...g.edges.values()].map((e) => [e.a.x, e.a.y, e.b.x, e.b.y, e.isBridge ? 1 : 0, e.isAvenue ? 1 : 0, e.oneWay, e.paid || 0, e.flooded ? 1 : 0]),
    nodes: [...g.nodes.values()].filter((n) => n.type !== 'none').map((n) => [n.x, n.y, n.type, n.phase]),
    motorways: g.motorways.map((m) => [m.a.x, m.a.y, m.b.x, m.b.y]),
    stops: g.busStops.map((s) => [s.id, s.x, s.y]),
    lines: g.busLines.map((l) => [l.id, l.color, l.stopA.id, l.stopB.id]),
    homes: g.homes.map((h) => [h.id, h.x, h.y, h.tier, h.xp]),
    factories: g.factories.map((f) => [f.id, f.x, f.y, f.workers, f.goods + (f.truck ? f.truck.cargo : 0), f.progress]),
    shops: g.shops.map((s) => [s.id, s.type, s.x, s.y, s.goods, s.queue, s.alert]),
  };
}

/** @param {any} d */
export function deserialize(d) {
  if (!d || d.v !== VERSION) return false;
  const g = newGame();
  setGame(g);
  Object.assign(g, {
    mode: d.mode, map: d.map, scenarioId: d.scenarioId || '', time: d.time, week: d.week,
    weekTimer: d.weekTimer, spawnTimer: d.spawnTimer, spawnInterval: d.spawnInterval,
    goods: d.goods, sales: d.sales, busTrips: d.busTrips, carTrips: d.carTrips || 0, goal: d.goal || null, tools: d.tools || null, campaign: Boolean(d.campaign), endgameDone: Boolean(d.endgameDone), goalHeld: d.goalHeld || 0, scriptIdx: d.scriptIdx || 0,
    tech: d.tech || [], rp: d.rp || 0, milestones: d.milestones || [], rpBuys: d.rpBuys || {}, event: d.event || null, eventTimer: d.eventTimer ?? 200, eventCount: d.eventCount ?? 0,
  });
  g.inventory = /** @type {any} */ (Object.fromEntries(Object.entries(d.inventory).map(([k, n]) => [k, unnum(n)])));
  g.seed = d.seed || 1;
  applySize(g, d.size || 'medium');
  setTerrain(g, g.map, g.seed);
  for (const [ax, ay, bx, by, br, av, ow, paid, fl] of d.edges) {
    insertEdge({ a: { x: ax, y: ay }, b: { x: bx, y: by }, isBridge: !!br, isAvenue: !!av, oneWay: ow, heat: 0, paid: paid || null, flooded: Boolean(fl) });
  }
  for (const [x, y, type, phase] of d.nodes) Object.assign(nodeAt(x, y), { type, phase });
  g.motorways = d.motorways.map((/** @type {number[]} */ m, /** @type {number} */ i) => ({ id: `VX-s${i}`, a: { x: m[0], y: m[1] }, b: { x: m[2], y: m[3] }, heat: 0 }));
  for (const [id, x, y, tier, xp] of d.homes) Object.assign(addHome(x, y, 1, tier), { id, xp });
  for (const [id, x, y, workers, goods, progress] of d.factories) {
    // os carros voltam para casa ao carregar; quem estava no turno termina a metade que faltava
    const n = Math.min(SPOTS.length, workers);
    Object.assign(addFactory(x, y), { id, workers: n, crew: Array(n).fill(SHIFT / 2), goods, progress });
  }
  for (const [id, type, x, y, goods, queue, alert] of d.shops) Object.assign(addShop(type, x, y), { id, goods, queue, alert });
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
