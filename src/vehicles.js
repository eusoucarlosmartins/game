// vehicles.js — carros (moradores indo trabalhar ou comprar), caminhões de carga
// (fábrica → comércio) e ônibus. Todos andam pela faixa da direita, respeitam
// semáforo, freiam atrás de quem está na frente e recalculam a rota se travarem.
import { VEHICLE, TRUCK_LOAD, BUS_REACH, ZONE_PALETTE } from './config.js';
import { game, emit, random } from './state.js';
import { center, cellAt, cellKey } from './grid.js';
import { edgeBetween } from './roads.js';
import { cachedPath, findPath, onNetwork, pathLength } from './pathfind.js';
import { grantXp } from './zones.js';
import { techMod, addRp, BASE } from './tech.js';
import { speedFactor, saleBonus } from './events.js';

/** @typedef {{ x: number, y: number }} Cell */

/** @param {import('./state.js').Home} home */
export function createCar(home) {
  const p = center(home.x, home.y);
  return {
    kind: 'car', home, purpose: 'WORK', x: p.x, y: p.y, angle: 0, speed: 0,
    state: 'IDLE', target: null, path: /** @type {Cell[]} */ ([]), i: 0,
    stuck: 0, rerouteIn: 0, cooldown: random() * 2, status: 'Na garagem',
  };
}

/** @param {import('./state.js').Factory} factory */
export function createTruck(factory) {
  const p = center(factory.entrance.x, factory.entrance.y);
  return {
    kind: 'truck', factory, x: p.x, y: p.y, angle: 0, speed: 0,
    state: 'IDLE', cargo: 0, target: null, path: /** @type {Cell[]} */ ([]), i: 0,
    stuck: 0, rerouteIn: 0, status: 'No pátio de carga',
  };
}

/** @param {import('./state.js').BusLine} line @param {Cell[]} path */
export function createBus(line, path) {
  const p = center(line.stopA.x, line.stopA.y);
  return {
    kind: 'bus', line, x: p.x, y: p.y, angle: 0, speed: 0, state: 'RUN',
    passengers: /** @type {{ home: any, purpose: 'WORK'|'SHOP' }[]} */ ([]), capacity: BASE.busCap + techMod('busCap'),
    toB: true, path, i: 0, dwell: 0, stuck: 0, rerouteIn: 0, status: 'Em trânsito',
  };
}

// ---------- grade espacial dos veículos em movimento ----------
/** @type {Map<string, any[]>} */
let buckets = new Map();
function rebuildBuckets() {
  buckets = new Map();
  for (const list of [game.cars, game.trucks, game.buses]) {
    for (const v of list) {
      if (v.state === 'IDLE') continue;
      const k = cellKey(Math.floor(v.x), Math.floor(v.y));
      let b = buckets.get(k);
      if (!b) buckets.set(k, (b = []));
      b.push(v);
    }
  }
}

/** Há alguém logo à frente, na mesma direção? @param {any} v @param {number} angle @param {number} headway */
function blockedAhead(v, angle, headway) {
  const cx = Math.floor(v.x), cy = Math.floor(v.y);
  const ca = Math.cos(angle), sa = Math.sin(angle);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (const o of buckets.get(cellKey(cx + dx, cy + dy)) || []) {
        if (o === v) continue;
        const ox = o.x - v.x, oy = o.y - v.y;
        const d = Math.hypot(ox, oy);
        if (d >= headway || d < 0.03) continue;
        if ((ca * ox + sa * oy) / d > 0.72 && Math.cos(angle - o.angle) > 0.65) return true;
      }
    }
  }
  return false;
}

/**
 * Avança o veículo pela rota. Devolve true quando chegou ao fim dela.
 * @param {any} v @param {number} dt @param {() => Cell} goal destino, para recalcular se travar
 */
function drive(v, dt, goal) {
  if (v.i >= v.path.length) return true;
  const p = VEHICLE[/** @type {'car'|'truck'|'bus'} */ (v.kind)];
  const t = v.path[v.i];
  const tc = center(t.x, t.y);
  let edge = null, express = false;
  if (v.i > 0) {
    const prev = v.path[v.i - 1];
    if (Math.abs(t.x - prev.x) <= 1 && Math.abs(t.y - prev.y) <= 1) edge = edgeBetween(prev.x, prev.y, t.x, t.y);
    else express = true;
  }
  // mira na faixa da direita do trecho (pela direção da rua, não do carro:
  // senão o alvo gira junto e o carro fica orbitando o ponto)
  const prev = v.i > 0 ? v.path[v.i - 1] : null;
  const raw = prev && (prev.x !== t.x || prev.y !== t.y) ? Math.atan2(t.y - prev.y, t.x - prev.x) : Math.atan2(tc.y - v.y, tc.x - v.x);
  const shift = edge && edge.isAvenue ? 0.14 : 0.11;
  const tx = tc.x + Math.cos(raw + Math.PI / 2) * shift;
  const ty = tc.y + Math.sin(raw + Math.PI / 2) * shift;
  const dx = tx - v.x, dy = ty - v.y;
  const dist = Math.hypot(dx, dy);
  if (dist < Math.max(0.14, v.speed * dt)) {
    v.x = tx;
    v.y = ty;
    if (edge) edge.flow = (edge.flow || 0) + 1; // movimento da rua (mapa de calor)
    v.i++;
    return v.i >= v.path.length;
  }
  const want = Math.atan2(dy, dx);
  let diff = want - v.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  v.angle += diff * Math.min(1, dt * p.turn);

  let target = p.maxSpeed * (1 + techMod(v.kind === 'car' ? 'carSpeed' : v.kind === 'truck' ? 'truckSpeed' : 'busSpeed')) * speedFactor();
  if (express) target *= 1.85;
  else if (edge && edge.isAvenue) target *= 1.5;

  if (edge && edge.blocked) target = 0; // rua fechada: espera ou recalcula a rota
  else if (edge && edge.flooded) target *= 0.3; // quem já estava na rua alagada atravessa devagar

  const node = game.nodes.get(cellKey(t.x, t.y));
  if (dist < 0.85) {
    if (node && node.type === 'roundabout') target *= 0.94;
    else if (node && node.type === 'light') {
      const ns = Math.abs(Math.sin(want)) > 0.65;
      const green = (ns && node.phase === 'NS') || (!ns && node.phase === 'EW');
      if (!green && dist > 0.28) target = 0;
    } else {
      const ways = (game.adj.get(cellKey(t.x, t.y)) || { size: 0 }).size;
      if (ways >= 3) target *= 0.72;
    }
  }
  // depois de ~2s travado ignora quem está na frente (evita impasse eterno)
  if (v.stuck < 1.8 && blockedAhead(v, want, edge && edge.isAvenue ? 0.48 : p.headway)) target = 0;

  v.speed = v.speed < target ? Math.min(target, v.speed + dt * p.accel) : Math.max(target, v.speed - dt * p.decel);
  v.x += Math.cos(want) * v.speed * dt;
  v.y += Math.sin(want) * v.speed * dt;

  v.rerouteIn -= dt;
  if (v.speed < 0.3) {
    v.stuck += dt;
    if (edge) edge.heat = Math.min(1, edge.heat + dt * (edge.isAvenue ? 0.14 : 0.3) * (1 - techMod('heatGain')));
    if (v.stuck > 2.2 && v.rerouteIn <= 0) {
      v.rerouteIn = 1.5;
      const np = findPath(cellAt(v.x, v.y), goal());
      if (np && np.length) {
        v.path = np;
        v.i = 0;
      }
    }
  } else {
    v.stuck = 0;
  }
  return false;
}

/** Recalcula rotas depois de uma mudança na rede. */
export function rerouteAll() {
  for (const v of [...game.cars, ...game.trucks]) {
    if (v.state === 'IDLE') continue;
    const np = findPath(cellAt(v.x, v.y), goalOf(v));
    if (np && np.length) {
      v.path = np;
      v.i = 0;
    }
  }
  for (const b of game.buses) {
    const stop = b.toB ? b.line.stopB : b.line.stopA;
    const np = findPath(cellAt(b.x, b.y), stop);
    if (np && np.length) {
      b.path = np;
      b.i = 0;
    }
  }
}

/** @param {any} v @returns {Cell} */
function goalOf(v) {
  if (v.kind === 'car') return v.state === 'TO_TARGET' && v.target ? v.target.entrance : { x: v.home.x, y: v.home.y };
  return v.state === 'TO_SHOP' && v.target ? v.target.entrance : v.factory.entrance;
}

const trip = () => {
  game.trips.push(game.time);
  addRp(1);
};

// ---------- carros ----------
/** @param {number} dt */
function dispatchCars(dt) {
  /** @type {Map<any, number>} */
  const incoming = new Map();
  for (const c of game.cars) if (c.state === 'TO_TARGET') incoming.set(c.target, (incoming.get(c.target) || 0) + 1);

  for (const car of game.cars) {
    if (car.state !== 'IDLE') continue;
    car.cooldown -= dt;
    if (car.cooldown > 0) continue;
    car.cooldown = 0.6 + random() * 0.8;
    const home = { x: car.home.x, y: car.home.y };
    if (!onNetwork(home)) continue;
    // com ônibus perto de casa, parte dos moradores vai de ônibus
    const stopNear = game.busStops.some((s) => s.lineIds.length && Math.hypot(s.x - home.x, s.y - home.y) <= 3.8);
    if (stopNear && random() < 0.45 + techMod('busPref')) continue;

    let best = null, bestPath = null, bestScore = -Infinity, purpose = 'WORK';
    for (const f of game.factories) {
      if (f.goods >= f.maxGoods || (incoming.get(f) || 0) >= 3) continue;
      const path = cachedPath(home, f.entrance);
      if (!path) continue;
      const score = (f.maxGoods - f.goods) * 10 + (f.workers === 0 ? 25 : 0) - pathLength(path);
      if (score > bestScore) { bestScore = score; best = f; bestPath = path; purpose = 'WORK'; }
    }
    for (const s of game.shops) {
      if (s.goods <= 0 || s.queue <= 0 || (incoming.get(s) || 0) >= s.queue + 1) continue;
      const path = cachedPath(home, s.entrance);
      if (!path) continue;
      const score = s.queue * 11 + (s.type === 'mall' ? 12 : 6) - pathLength(path);
      if (score > bestScore) { bestScore = score; best = s; bestPath = path; purpose = 'SHOP'; }
    }
    if (!best || !bestPath) continue;
    incoming.set(best, (incoming.get(best) || 0) + 1);
    const c = center(home.x, home.y);
    Object.assign(car, { state: 'TO_TARGET', purpose, target: best, path: bestPath, i: 0, stuck: 0, x: c.x, y: c.y, speed: 0 });
    car.status = purpose === 'WORK' ? `Indo trabalhar (${best.id})` : `Indo às compras (${best.id})`;
  }
}

/** @param {any} car */
function arriveCar(car) {
  if (car.state === 'TO_TARGET' && car.target) {
    const b = car.target;
    game.carTrips++;
    if (car.purpose === 'WORK') {
      b.workers++;
      grantXp(car.home, 1);
      trip();
      emit('sound', 'work');
      emit('fx', { x: b.x, y: b.y, color: ZONE_PALETTE.industrial.main, n: 6 });
    } else if (b.goods > 0) {
      b.goods--;
      b.queue = Math.max(0, b.queue - 1);
      const pts = (b.type === 'mall' ? 2 : 1) + (random() < techMod('doubleSale') ? 1 : 0) + saleBonus();
      game.sales += pts;
      grantXp(car.home, pts);
      trip();
      emit('sale', { x: b.x, y: b.y, text: `+${pts} 🛍️`, color: '#0284c7' });
    }
    car.state = 'RETURNING';
    car.status = 'Voltando para casa';
    const back = findPath(cellAt(car.x, car.y), { x: car.home.x, y: car.home.y });
    if (back) {
      car.path = back;
      car.i = 0;
      return;
    }
  }
  car.state = 'IDLE';
  car.target = null;
  car.speed = 0;
  car.status = 'Na garagem';
}

// ---------- caminhões ----------
/** @param {any} truck */
function dispatchTruck(truck) {
  const f = truck.factory;
  if (f.goods < 3 || !game.shops.length) return;
  let best = null, bestPath = null, bestScore = -Infinity;
  for (const s of game.shops) {
    const free = s.maxGoods - s.goods;
    if (free < 2) continue;
    const path = cachedPath(f.entrance, s.entrance);
    if (!path) continue;
    const score = free * 15 + s.queue * 6 - pathLength(path);
    if (score > bestScore) { bestScore = score; best = s; bestPath = path; }
  }
  if (!best || !bestPath) return;
  const load = Math.min(TRUCK_LOAD + techMod('truckLoad'), f.goods);
  f.goods -= load;
  const c = center(f.entrance.x, f.entrance.y);
  Object.assign(truck, { cargo: load, state: 'TO_SHOP', target: best, path: bestPath, i: 0, stuck: 0, x: c.x, y: c.y, speed: 0 });
  truck.status = `Levando ${load} cargas (${best.id})`;
  if (random() < 0.35) emit('sound', 'horn');
}

/** @param {any} truck */
function arriveTruck(truck) {
  if (truck.state === 'TO_SHOP') {
    const s = truck.target;
    if (s) {
      const n = truck.cargo;
      s.goods = Math.min(s.maxGoods, s.goods + n);
      game.goods += n;
      trip();
      addRp(1);
      emit('cargo', { x: s.x, y: s.y, text: `+${n} cargas`, color: '#f59e0b' });
    }
    truck.cargo = 0;
    truck.state = 'RETURNING';
    truck.status = `Voltando para ${truck.factory.id}`;
    const back = findPath(cellAt(truck.x, truck.y), truck.factory.entrance);
    if (back) {
      truck.path = back;
      truck.i = 0;
      return;
    }
  }
  truck.state = 'IDLE';
  truck.target = null;
  truck.speed = 0;
  truck.status = 'No pátio de carga';
}

// ---------- ônibus ----------
/** @param {any} bus @param {import('./state.js').BusStop} stop */
function serveStop(bus, stop) {
  let delivered = 0;
  for (let i = bus.passengers.length - 1; i >= 0; i--) {
    const pax = bus.passengers[i];
    if (pax.purpose === 'WORK') {
      const f = game.factories.find((b) => Math.hypot(b.x - stop.x, b.y - stop.y) <= BUS_REACH + techMod('busReach'));
      if (!f) continue;
      f.workers++;
    } else {
      const s = game.shops.find((b) => b.goods > 0 && b.queue > 0 && Math.hypot(b.x - stop.x, b.y - stop.y) <= BUS_REACH + techMod('busReach'));
      if (!s) continue;
      s.goods--;
      s.queue = Math.max(0, s.queue - 1);
      game.sales++;
    }
    bus.passengers.splice(i, 1);
    grantXp(pax.home, 1);
    game.busTrips++;
    delivered++;
    trip();
  }
  if (delivered) emit('sale', { x: stop.x, y: stop.y, text: `+${delivered} 🚌`, color: '#10b981' });

  // embarca moradores do entorno rumo ao que existe no outro ponto
  const other = bus.toB ? bus.line.stopA : bus.line.stopB;
  const work = game.factories.some((f) => Math.hypot(f.x - other.x, f.y - other.y) <= BUS_REACH + techMod('busReach'));
  const shop = game.shops.some((s) => s.goods > 0 && Math.hypot(s.x - other.x, s.y - other.y) <= BUS_REACH + techMod('busReach'));
  if (!work && !shop) return;
  for (const h of game.homes) {
    if (bus.passengers.length >= bus.capacity) break;
    if (Math.hypot(h.x - stop.x, h.y - stop.y) > 4.2 + techMod('busReach')) continue;
    bus.passengers.push({ home: h, purpose: work ? 'WORK' : 'SHOP' });
    emit('fx', { x: h.x, y: h.y, color: work ? '#10b981' : '#0284c7', n: 4 });
  }
}

/** @param {number} dt */
export function updateVehicles(dt) {
  rebuildBuckets();
  dispatchCars(dt);
  for (const car of game.cars) {
    if (car.state === 'IDLE') continue;
    if (drive(car, dt, () => goalOf(car))) arriveCar(car);
  }
  for (const truck of game.trucks) {
    if (truck.state === 'IDLE') {
      dispatchTruck(truck);
      continue;
    }
    if (drive(truck, dt, () => goalOf(truck))) arriveTruck(truck);
  }
  for (const bus of game.buses) {
    if (bus.dwell > 0) {
      bus.dwell -= dt;
      bus.speed = 0;
      bus.status = 'Embarque e desembarque';
      continue;
    }
    const goal = bus.toB ? bus.line.stopB : bus.line.stopA;
    bus.status = `Linha ${bus.line.id} (${bus.passengers.length}/${bus.capacity} passageiros)`;
    if (!drive(bus, dt, () => goal)) continue;
    serveStop(bus, goal);
    bus.toB = !bus.toB;
    const next = bus.toB ? bus.line.stopB : bus.line.stopA;
    const np = findPath(goal, next);
    if (np) {
      bus.path = np;
      bus.i = 0;
    }
    bus.dwell = 1;
  }
}
