// setup.js — começar uma partida (carreira, criativo ou cenário) e a verba semanal.
import { COLS, START_INVENTORY, SCENARIO_BY_ID, UPGRADE_POOL } from './config.js';
import { game, newGame, setGame, random } from './state.js';
import { generateTerrain } from './grid.js';
import { layPath, refund } from './roads.js';
import { addFactory, addHome, addShop, spawnFactory, spawnHome, spawnShop } from './zones.js';
import { cancelPendingStop } from './transit.js';
import { techMod } from './tech.js';

/** @typedef {{ mode: 'career'|'creative'|'scenarios', map?: string, scenarioId?: string }} StartOptions */

/** @param {StartOptions} opts */
export function startGame(opts) {
  cancelPendingStop();
  const g = newGame();
  setGame(g);
  g.mode = opts.mode;
  g.running = true;
  if (opts.mode === 'scenarios') {
    const sc = SCENARIO_BY_ID[opts.scenarioId || 'supply_chain'];
    g.scenarioId = sc.id;
    g.map = sc.map;
    g.water = generateTerrain(sc.map);
    g.inventory = { ...sc.inventory };
    g.goal = { ...sc.goal };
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
  } else {
    g.map = opts.map || 'valley';
    g.water = generateTerrain(g.map);
    g.inventory = opts.mode === 'creative'
      ? /** @type {any} */ (Object.fromEntries(Object.keys(START_INVENTORY).map((k) => [k, Infinity])))
      : { ...START_INVENTORY };
    const f = spawnFactory(Math.floor(COLS * 0.56), COLS - 4);
    const s = spawnShop('supermarket', 3, Math.floor(COLS * 0.42));
    if (s) {
      spawnHome(s.x, s.y, 7);
      spawnHome(s.x, s.y, 8);
    }
    if (f) spawnHome(f.x, f.y, 7);
    for (const b of [...g.homes, ...g.factories, ...g.shops]) b.anim = 1;
  }
  return g;
}

/** Dois pacotes sorteados para o fim da semana. */
export function weekPackages() {
  const pool = [...UPGRADE_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 2 + techMod('extraChoice'));
}

/** @param {typeof UPGRADE_POOL[number]} pkg */
export function choosePackage(pkg) {
  refund('road', pkg.road + techMod('weeklyRoad'));
  if (techMod('weeklyBridge')) refund('bridge', techMod('weeklyBridge'));
  refund(/** @type {import('./config.js').StockKey} */ (pkg.extra), pkg.qty);
  game.week++;
}
