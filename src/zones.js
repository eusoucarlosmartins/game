// zones.js — as três zonas da cidade: residências (evoluem do nível 1 ao 4),
// fábricas (operários → cargas) e comércios (cargas + clientes → vendas).
import { SHIFT } from './lots.js';
import { COLS, ROWS, RESIDENTIAL_TIERS, ZONE_PALETTE } from './config.js';
import { game, emit, nextId, random } from './state.js';
import { isInside, isOccupied, isWater } from './grid.js';
import { hasRoadAt } from './roads.js';
import { createCar, createTruck } from './vehicles.js';
import { techMod, addRp, BASE } from './tech.js';

/** @typedef {import('./state.js').Home} Home */
/** @typedef {import('./state.js').Factory} Factory */
/** @typedef {import('./state.js').Shop} Shop */

/** @param {number} x @param {number} y */
export function addFactory(x, y, anim = 1) {
  /** @type {Factory} */
  const f = { id: nextId('IND'), x, y, entrance: { x, y: y + 1 }, workers: 1, crew: [SHIFT], goods: 1, maxGoods: BASE.factoryCap + techMod('factoryCap'), progress: 0, anim, truck: null, bornAt: game.time };
  f.truck = createTruck(f);
  game.trucks.push(f.truck);
  game.factories.push(f);
  return f;
}

/** @param {'supermarket'|'mall'} type @param {number} x @param {number} y */
export function addShop(type, x, y, anim = 1) {
  const mall = type === 'mall';
  /** @type {Shop} */
  const s = {
    id: nextId(mall ? 'SHOP' : 'MERC'), type, x, y, entrance: { x, y: y + 1 },
    goods: mall ? 4 : 3, maxGoods: (mall ? BASE.mallCap : BASE.supermarketCap) + techMod('shopCap'), queue: 2, maxQueue: (mall ? BASE.mallQueue : BASE.supermarketQueue) + techMod('queueCap'),
    shopperTimer: 5, alert: 0, anim, bornAt: game.time,
  };
  game.shops.push(s);
  return s;
}

/** @param {number} x @param {number} y */
export function addHome(x, y, anim = 1, tier = 1) {
  /** @type {Home} */
  const h = { id: nextId('RES'), x, y, tier, xp: 0, anim, cars: [], bornAt: game.time };
  syncFleet(h);
  game.homes.push(h);
  return h;
}

/** Área 5x5 livre de prédios, estradas e com a entrada em terra. @param {number} x @param {number} y */
function clearArea(x, y) {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy;
      if (!isInside(nx, ny) || isOccupied(nx, ny) || hasRoadAt(nx, ny)) return false;
    }
  }
  for (let dx = -1; dx <= 1; dx++) if (isWater(x + dx, y)) return false;
  return !isWater(x, y + 1);
}

/** @param {number} [minX] @param {number} [maxX] @param {number} [minY] @param {number} [maxY] */
export function spawnFactory(minX = 3, maxX = COLS - 4, minY = 3, maxY = ROWS - 3) {
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(minX + random() * (maxX - minX));
    const y = Math.floor(minY + random() * (maxY - minY));
    if (!clearArea(x, y)) continue;
    const f = addFactory(x, y, 0);
    emit('fx', { x, y, color: ZONE_PALETTE.industrial.main, n: 12 });
    emit('sound', 'spawn');
    emit('spawned', f);
    return f;
  }
  return null;
}

/** @param {'supermarket'|'mall'} type @param {number} [minX] @param {number} [maxX] @param {number} [minY] @param {number} [maxY] */
export function spawnShop(type, minX = 3, maxX = COLS - 4, minY = 3, maxY = ROWS - 3) {
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(minX + random() * (maxX - minX));
    const y = Math.floor(minY + random() * (maxY - minY));
    if (!clearArea(x, y)) continue;
    const s = addShop(type, x, y, 0);
    emit('fx', { x, y, color: ZONE_PALETTE[type].main, n: 12 });
    emit('sound', 'spawn');
    emit('spawned', s);
    return s;
  }
  return null;
}

/** @param {number | null} [nearX] @param {number | null} [nearY] @param {number} [radius] */
export function spawnHome(nearX = null, nearY = null, radius = 8) {
  for (let i = 0; i < 100; i++) {
    let x, y;
    if (nearX !== null && nearY !== null && i < 60) {
      x = Math.floor(nearX + (random() * 2 - 1) * radius);
      y = Math.floor(nearY + (random() * 2 - 1) * radius);
    } else {
      x = Math.floor(2 + random() * (COLS - 4));
      y = Math.floor(3 + random() * (ROWS - 6));
    }
    if (!isInside(x, y) || isOccupied(x, y) || hasRoadAt(x, y) || isWater(x, y)) continue;
    if (game.homes.some((r) => Math.hypot(r.x - x, r.y - y) < 2.1)) continue;
    const h = addHome(x, y, 0);
    emit('fx', { x, y, color: ZONE_PALETTE.residential.light, n: 9 });
    emit('spawned', h);
    return h;
  }
  return null;
}

/** Garante a frota de carros do nível atual. @param {Home} h */
export function syncFleet(h) {
  const cfg = RESIDENTIAL_TIERS[h.tier - 1];
  while (h.cars.length < cfg.maxCars) {
    const c = createCar(h);
    h.cars.push(c);
    game.cars.push(c);
  }
}

/** Viagem bem-sucedida dá experiência; ao completar, o prédio sobe de nível. @param {Home} h @param {number} [amount] */
export function grantXp(h, amount = 1) {
  if (!h || h.tier >= RESIDENTIAL_TIERS.length) return;
  h.xp += amount * (random() < techMod('carpool') ? 2 : 1);
  if (h.xp >= nextXp(h.tier)) { // limiares cumulativos: 4, 10, 20 viagens
    h.tier++;
    addRp(5);
    syncFleet(h);
    emit('levelup', h);
  }
}

/** Viagens acumuladas para sair do nível (o Plano Diretor reduz). @param {number} tier */
export const nextXp = (tier) => Math.ceil(RESIDENTIAL_TIERS[tier - 1].nextXp * (1 - techMod('xpDiscount')));

export const population = () => Math.floor(game.homes.reduce((s, h) => s + RESIDENTIAL_TIERS[h.tier - 1].pop, 0) * (1 + techMod('popBonus')));

/** Célula onde o prédio se liga à rua. @param {Home | Factory | Shop} b */
export const accessCell = (b) => ('entrance' in b ? b.entrance : { x: b.x, y: b.y });

/** O prédio está ligado a alguma estrada? @param {Home | Factory | Shop} b */
export function isConnected(b) {
  const c = accessCell(b);
  return hasRoadAt(c.x, c.y);
}
