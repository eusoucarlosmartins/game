// zones.js — as três zonas da cidade: residências (evoluem do nível 1 ao 4),
// fábricas (operários → cargas) e comércios (cargas + clientes → vendas).
import { SHIFT, setAtDock } from './lots.js';
import { COLS, ROWS, RESIDENTIAL_TIERS, ZONE_PALETTE } from './config.js';
import { game, emit, nextId, random, works } from './state.js';
import { isInside, isOccupied, isWater, cellKey, underExpress, roomBehind } from './grid.js';
import { inZone, zonedForOther, zonedSpot } from './zoning.js';
import { hasRoadAt, hasStock, useStock, rec } from './roads.js';
import { createCar, createTruck } from './vehicles.js';
import { techMod, addRp, BASE } from './tech.js';

/** @typedef {import('./state.js').Home} Home */
/** @typedef {import('./state.js').Factory} Factory */
/** @typedef {import('./state.js').Shop} Shop */

/** @param {number} x @param {number} y */
export function addFactory(x, y, anim = 1) {
  /** @type {Factory} */
  const f = { id: nextId('IND'), x, y, entrance: { x, y: y + 1 }, deep: anim === 0 && roomBehind(x, y), workers: 1, crew: [SHIFT], goods: 1, maxGoods: BASE.factoryCap + techMod('factoryCap'), progress: 0, anim, truck: null, bornAt: game.time, lvl: 0, use: 0, raw: 4 };
  f.truck = createTruck(f);
  game.trucks.push(f.truck);
  game.factories.push(f);
  return f;
}

/** Fazenda: produz matéria-prima sozinha e tem o próprio caminhão. @param {number} x @param {number} y */
export function addFarm(x, y, anim = 1) {
  /** @type {import('./state.js').Farm} */
  const f = { id: nextId('FAZ'), x, y, entrance: { x, y: y + 1 }, deep: anim === 0 && roomBehind(x, y), goods: 2, maxGoods: BASE.farmCap, progress: 0, anim, truck: null, bornAt: game.time, lvl: 0, use: 0 };
  f.truck = createTruck(f, 'farm');
  game.trucks.push(f.truck);
  game.farms.push(f);
  return f;
}
/** Fazenda ampliada tem um segundo caminhão. */
export function farmTrucks() {
  for (const f of game.farms) if (f.lvl > 0 && !f.truck2 && !game.trucks.some((t) => t.lot === f && t !== f.truck)) { // espera a visita sair da vaga
    f.truck2 = createTruck(f, 'farm', 1); game.trucks.push(f.truck2); }
}

/** Transportadora: dois caminhões que servem qualquer fábrica. @param {number} x @param {number} y */
export function addDepot(x, y, anim = 1) {
  /** @type {import('./state.js').Depot} */
  const d = { id: nextId('FROTA'), x, y, entrance: { x, y: y + 1 }, deep: anim === 0 && roomBehind(x, y), anim, trucks: [], bornAt: game.time, lvl: 0, use: 0 };
  for (const bay of [0, 1]) { const t = createTruck(d, 'depot', bay); d.trucks.push(t); game.trucks.push(t); }
  game.depots.push(d);
  return d;
}

/** Cabe um prédio com pátio aqui, sem encostar em outro nem cair em rua ou água? @param {number} x @param {number} y */
export function fitsYard(x, y) {
  for (const [cx, cy] of [[x - 1, y], [x, y], [x + 1, y], [x, y + 1]]) if (!isInside(cx, cy) || isWater(cx, cy) || game.homes.some((h) => h.x === cx && h.y === cy)) return false;
  for (const cx of [x - 1, x, x + 1]) if (game.adj.get(cellKey(cx, y))?.size || underExpress(cx + 0.5, y + 0.5, 0.95)) return false;
  return !works().some((b) => (Math.abs(b.x - x) < 4 && Math.abs(b.y - y) < 2) || (b.y === y + 2 && (b.x === x || (b.deep && Math.abs(b.x - x) <= 2))));
}
/** Fase pronta ou cidade aberta: quem tem espaço livre atrás ganha o pátio fundo, com entrada e saída separadas. */
export function settleYards() {
  for (const b of works()) {
    const deep = roomBehind(b.x, b.y, b);
    if (deep === Boolean(b.deep)) continue;
    b.deep = deep;
    for (const t of game.trucks) if (t.lot === b) setAtDock(t, b, t.spot);
  }
  game.graphVersion++;
}
/** Por que não cabe aqui? @param {number} x @param {number} y */
export function yardProblem(x, y) {
  const lot = [[x - 1, y], [x, y], [x + 1, y], [x, y + 1]];
  if (lot.some(([a, b]) => !isInside(a, b))) return 'Muito perto da borda do mapa.';
  if (lot.some(([a, b]) => isWater(a, b))) return 'Tem água no terreno.';
  if ([x - 1, x, x + 1].some((a) => game.adj.get(cellKey(a, y))?.size || underExpress(a + 0.5, y + 0.5, 0.95))) return 'Tem rua passando no terreno.';
  return 'Muito perto de outro prédio.';
}
/** O jogador abre uma transportadora com o centro nesta célula. @param {number} x @param {number} y */
export function buildDepot(x, y) {
  if (!hasStock('depot')) { emit('toast', 'Sem transportadora no estoque: ganhe na verba da semana ou compre com pesquisa.'); return false; }
  if (!fitsYard(x, y)) { emit('toast', `${yardProblem(x, y)} Toque numa área verde.`); emit('sound', 'alert'); return false; }
  useStock('depot');
  const d = addDepot(x, y, 0);
  rec({ t: 'dpadd', d });
  emit('fx', { x, y, color: '#2563eb', n: 14 });
  emit('sound', 'spawn');
  emit('toast', 'Transportadora aberta: ligue a entrada à rede!');
  return true;
}

/** O terreno inteiro está na área certa e livre? @param {'I' | 'C'} kind */
const yardIn = (kind) => (/** @type {number} */ x, /** @type {number} */ y) => inZone(x - 1, y, kind) && inZone(x + 1, y, kind) && fitsYard(x, y);
/** @param {number} x @param {number} y */
const lotIn = (x, y) => !isOccupied(x, y) && !hasRoadAt(x, y) && !game.homes.some((r) => Math.hypot(r.x - x, r.y - y) < 1.9);

/** @param {'supermarket'|'mall'} type @param {number} x @param {number} y */
export function addShop(type, x, y, anim = 1) {
  const mall = type === 'mall';
  /** @type {Shop} */
  const s = {
    id: nextId(mall ? 'SHOP' : 'MERC'), type, x, y, entrance: { x, y: y + 1 }, deep: anim === 0 && roomBehind(x, y),
    goods: mall ? 4 : 3, maxGoods: (mall ? BASE.mallCap : BASE.supermarketCap) + techMod('shopCap'), queue: 2, maxQueue: (mall ? BASE.mallQueue : BASE.supermarketQueue) + techMod('queueCap'),
    shopperTimer: 5, alert: 0, anim, bornAt: game.time, lvl: 0, use: 0,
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

/** Terra firme atrás e no portão de saída? Os prédios novos preferem; na beira do rio o pátio avança num aterro. @param {number} x @param {number} y */
const firm = (x, y) => roomBehind(x, y) && ![[x - 1, y - 1], [x, y - 1], [x + 1, y - 1], [x - 1, y + 1]].some(([a, b]) => isWater(a, b));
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
  const z = zonedSpot('I', yardIn('I'));
  if (z) return born(addFactory(z.x, z.y, 0), ZONE_PALETTE.industrial.main);
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(minX + random() * (maxX - minX));
    const y = Math.floor(minY + random() * (maxY - minY));
    if (zonedForOther(x, y, 'I') || !clearArea(x, y) || (i < 60 && !firm(x, y))) continue;
    const f = addFactory(x, y, 0);
    emit('fx', { x, y, color: ZONE_PALETTE.industrial.main, n: 12 });
    emit('sound', 'spawn');
    emit('spawned', f);
    return f;
  }
  return null;
}

/** Prédio que nasceu na área planejada. @template {Home | Factory | Shop} B @param {B} b @param {string} color @returns {B} */
function born(b, color) {
  game.planned++;
  emit('fx', { x: b.x, y: b.y, color, n: 12 });
  emit('sound', 'spawn');
  emit('spawned', b);
  return b;
}

/** Fazenda perto de uma fábrica que ainda não tem a sua (nas áreas livres). */
export function spawnFarm() {
  const f = game.factories[game.farms.length % Math.max(1, game.factories.length)];
  for (let i = 0; i < 140; i++) {
    const near = f && i < 90, x = Math.floor(near ? f.x + (random() * 2 - 1) * 11 : 3 + random() * (COLS - 7)), y = Math.floor(near ? f.y + (random() * 2 - 1) * 9 : 3 + random() * (ROWS - 6));
    if (game.zones.has(cellKey(x, y)) || !clearArea(x, y) || (i < 60 && !firm(x, y))) continue;
    const a = addFarm(x, y, 0);
    emit('fx', { x, y, color: '#84cc16', n: 12 });
    emit('sound', 'spawn');
    emit('spawned', a);
    return a;
  }
  return null;
}

/** @param {'supermarket'|'mall'} type @param {number} [minX] @param {number} [maxX] @param {number} [minY] @param {number} [maxY] */
export function spawnShop(type, minX = 3, maxX = COLS - 4, minY = 3, maxY = ROWS - 3) {
  const z = zonedSpot('C', yardIn('C'));
  if (z) return born(addShop(type, z.x, z.y, 0), ZONE_PALETTE[type].main);
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(minX + random() * (maxX - minX));
    const y = Math.floor(minY + random() * (maxY - minY));
    if (zonedForOther(x, y, 'C') || !clearArea(x, y) || (i < 60 && !firm(x, y))) continue;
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
  const z = zonedSpot('R', lotIn);
  if (z) return born(addHome(z.x, z.y, 0), ZONE_PALETTE.residential.light);
  for (let i = 0; i < 100; i++) {
    let x, y;
    if (nearX !== null && nearY !== null && i < 60) {
      x = Math.floor(nearX + (random() * 2 - 1) * radius);
      y = Math.floor(nearY + (random() * 2 - 1) * radius);
    } else {
      x = Math.floor(2 + random() * (COLS - 4));
      y = Math.floor(3 + random() * (ROWS - 6));
    }
    if (!isInside(x, y) || isOccupied(x, y) || hasRoadAt(x, y) || isWater(x, y) || zonedForOther(x, y, 'R')) continue;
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

/** Célula onde o prédio se liga à rua. @param {Home | Factory | Shop | import('./state.js').Farm | import('./state.js').Depot} b */
export const accessCell = (b) => ('entrance' in b ? b.entrance : { x: b.x, y: b.y });

/** O prédio está ligado a alguma estrada? @param {Home | Factory | Shop | import('./state.js').Farm | import('./state.js').Depot} b */
export function isConnected(b) {
  const c = accessCell(b);
  return hasRoadAt(c.x, c.y);
}
