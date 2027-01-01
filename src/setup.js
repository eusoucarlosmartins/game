// setup.js — começar uma partida (carreira, criativo ou cenário) e a verba semanal.
import { COLS, ROWS, START_INVENTORY, SCENARIO_BY_ID, UPGRADE_POOL, SIZE_BY_ID, TIGHT, setMapSize } from './config.js';
import { game, newGame, setGame, random, works } from './state.js';
import { cities, isSC } from './sc.js';
import { setTerrain } from './grid.js';
import { layPath, refund, edgeBetween, nodeAt, roadsAroundBuildings } from './roads.js';
import { addFactory, addHome, addShop, spawnFactory, spawnHome, spawnShop, spawnFarm, settleYards } from './zones.js';
import { cancelPendingStop, addBusLine } from './transit.js';
import { stageGoal } from './stages.js';
import { techMod, giveGrant, applyTech, TECH_BY_ID } from './tech.js';

/** @typedef {{ mode: 'career'|'creative'|'scenarios', map?: string, scenarioId?: string, size?: string, seed?: number, tools?: string[] | null, campaign?: boolean, perm?: string[] }} StartOptions */

/** Ajusta o tamanho do mapa (estado + grade). @param {import('./state.js').Game} g @param {string} sizeId @param {boolean} [old] fase pronta ou jogo salvo na grade antiga */
export function applySize(g, sizeId, old = false) {
  const sz = SIZE_BY_ID[sizeId] || SIZE_BY_ID.medium;
  g.size = sz.id;
  [g.cols, g.rows] = old && sz.old ? sz.old : [sz.cols, sz.rows];
  setMapSize(g.cols, g.rows);
}

/** @type {import('./config.js').Inventory} */
const EMPTY = { road: 0, avenue: 0, bridge: 0, roundabout: 0, light: 0, bus: 0, motorway: 0, depot: 0 };

/** @param {StartOptions} opts */
export function startGame(opts) {
  cancelPendingStop();
  const g = newGame();
  setGame(g);
  g.mode = opts.mode;
  g.tech = [...(opts.perm || [])]; // melhorias permanentes: já valem para os prédios que nascem agora
  g.running = true;
  g.seed = opts.seed || 1;
  const sc = opts.mode === 'scenarios' ? SCENARIO_BY_ID[opts.scenarioId || 'supply_chain'] : null;
  // cenários definem o próprio tamanho (o padrão é o médio)
  applySize(g, sc ? sc.size || 'medium' : opts.map === 'sc' ? 'huge' : opts.size || 'medium', Boolean(sc));
  if (sc && sc.startLike === 'career') {
    // fase que cresce como a carreira, mas com metas
    g.scenarioId = sc.id;
    g.map = sc.map;
    g.seed = sc.seed || 1;
    setTerrain(g, sc.map, g.seed);
    g.inventory = { ...EMPTY, ...sc.inventory };
    g.goal = sc.stages ? stageGoal(sc.stages[0]) : { ...sc.goal };
    g.tools = sc.tools || null;
    g.chain = sc.chain || 0;
    g.orders = Boolean(sc.orders);
    g.rush = g.economy = Boolean(sc.stages);
    spawnStart(g);
    if (g.chain) { const a = spawnFarm(); if (a) a.anim = 1; }
  } else if (sc) {
    g.scenarioId = sc.id;
    g.map = sc.map;
    setTerrain(g, sc.map, sc.seed || 1);
    g.inventory = { ...EMPTY, ...sc.inventory };
    g.goal = { ...sc.goal };
    g.tools = sc.tools || null;
    for (const [x, y] of sc.factories) {
      const f = addFactory(x, y);
      if (sc.factoryStock) f.goods = sc.factoryStock;
    }
    for (const [x, y] of sc.supermarkets) addShop('supermarket', x, y);
    for (const [x, y] of sc.malls) {
      const s = addShop('mall', x, y);
      if (sc.mallQueue) s.queue = sc.mallQueue;
    }
    for (const [x, y, xp] of sc.homes) {
      const h = addHome(x, y);
      if (xp) h.xp = xp;
    }
    for (const p of sc.paths) layPath(/** @type {[number, number][]} */ (p));
    roadsAroundBuildings();
    // cidade já construída (missões de consertar)
    for (const [x1, y1, x2, y2, ow] of sc.avenues || []) {
      const e = edgeBetween(x1, y1, x2, y2);
      if (e) { e.isAvenue = true; e.oneWay = ow || 0; }
    }
    for (const [x, y] of sc.lights || []) nodeAt(x, y).type = 'light';
    for (const [x, y] of sc.roundabouts || []) nodeAt(x, y).type = 'roundabout';
    for (const [ax, ay, bx, by] of sc.motorways || []) g.motorways.push({ id: `VX-m${g.motorways.length}`, a: { x: ax, y: ay }, b: { x: bx, y: by }, heat: 0 });
    g.graphVersion++;
    for (const [ax, ay, bx, by] of sc.busLines || []) addBusLine({ x: ax, y: ay }, { x: bx, y: by });
  } else {
    g.map = opts.map || 'valley';
    setTerrain(g, g.map, g.seed);
    g.inventory = opts.mode === 'creative'
      ? /** @type {any} */ (Object.fromEntries(Object.keys(START_INVENTORY).map((k) => [k, Infinity])))
      : { ...START_INVENTORY };
    g.orders = g.rush = true;
    g.economy = opts.mode === 'career';
    if (opts.mode === 'creative') g.chain = 1;
    spawnStart(g);
  }
  if (opts.tools !== undefined && opts.tools !== null) g.tools = opts.tools;
  g.campaign = Boolean(opts.campaign);
  settleYards();
  for (const id of g.tech) giveGrant(TECH_BY_ID[id]);
  return g;
}

/** Cidade salva do Mundo: aplica o que foi aberto na árvore depois que ela começou. @param {string[]} perm @returns {number} quantas entraram */
export function addPermanent(perm) {
  const fresh = perm.filter((id) => !game.tech.includes(id));
  if (!fresh.length || game.over) return 0;
  for (const id of fresh) { game.tech.push(id); giveGrant(TECH_BY_ID[id]); }
  applyTech();
  return fresh.length;
}

/** Em Santa Catarina a cidade nasce em volta do nome dela: Blumenau no mapa inteiro, ou a cidade do recorte. @param {any} g */
function startInCity(g) {
  const all = cities(), c = all.find((q) => g.map === `sc:${q.id}`) || all[0], x = Math.floor(c.x), y = Math.floor(c.y);
  const near = (/** @type {(...a: [number, number, number, number]) => any} */ make, /** @type {number[][]} */ boxes) => { for (const [a, b, d, e] of boxes) { const r = make(Math.max(2, x + a), Math.min(COLS - 2, x + b), Math.max(3, y + d), Math.min(ROWS - 3, y + e)); if (r) return r; } return null; };
  const f = near(spawnFactory, [[-6, 1, -2, 5], [-9, 3, -3, 8], [-12, 12, -9, 9]]);
  const s = near((...a) => spawnShop('supermarket', ...a), [[-1, 5, -1, 6], [-9, 6, -3, 9], [-12, 12, -9, 9]]);
  for (const b of [s, s, f]) if (b) spawnHome(b.x, b.y, 5);
  for (const b of [...g.homes, ...works()]) b.anim = 1;
}

/** Começo da carreira: fábrica, mercado e casas numa área central. @param {import('./state.js').Game} g */
function spawnStart(g) {
  if (isSC(g.map)) { startInCity(g); return; }
  // a cidade começa numa área central do tamanho do mapa médio: no mapa grande,
  // fábrica e mercado em cantos opostos deixam o caminhão longe demais
  const w = Math.min(COLS, 34), h = Math.min(ROWS, 22);
  const x0 = Math.floor((COLS - w) / 2), y0 = Math.floor((ROWS - h) / 2);
  const f = spawnFactory(x0 + Math.floor(w * 0.56), x0 + w - 4, y0 + 3, y0 + h - 3)
    || spawnFactory(Math.floor(COLS * 0.5), COLS - 4);
  const s = spawnShop('supermarket', x0 + 3, x0 + Math.floor(w * 0.42), y0 + 3, y0 + h - 3)
    || spawnShop('supermarket', 3, Math.floor(COLS * 0.5));
  if (s) {
    spawnHome(s.x, s.y, 7);
    spawnHome(s.x, s.y, 8);
  }
  if (f) spawnHome(f.x, f.y, 7);
  for (const b of [...g.homes, ...works()]) b.anim = 1;
}

/** Dois pacotes sorteados para o fim da semana. */
export function weekPackages() {
  // a transportadora só aparece na verba da carreira e das fases longas
  const fleet = game.mode === 'career' || Boolean(SCENARIO_BY_ID[game.scenarioId]?.stages);
  const pool = UPGRADE_POOL.filter((p) => fleet || p.extra !== 'depot');
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const sc = game.mode === 'scenarios' ? SCENARIO_BY_ID[game.scenarioId] : null, part = sc ? sc.weekRoads ?? TIGHT : 0.75;
  return pool.slice(0, 2 + techMod('extraChoice')).map((p) => ({ ...p, road: Math.round(p.road * part) }));
}

/** @param {typeof UPGRADE_POOL[number]} pkg */
export function choosePackage(pkg) {
  refund('road', pkg.road + techMod('weeklyRoad'));
  if (techMod('weeklyBridge')) refund('bridge', techMod('weeklyBridge'));
  if (techMod('weeklyAvenue')) refund('avenue', techMod('weeklyAvenue'));
  refund(/** @type {import('./config.js').StockKey} */ (pkg.extra), pkg.qty);
  game.week++;
}
