// vehicles.js — carros (moradores indo trabalhar ou comprar), caminhões de carga
// (fábrica → comércio) e ônibus. Quem trabalha estaciona na fábrica e cumpre o
// turno; quem compra para na loja; o caminhão carrega e descarrega na doca. Todos andam pela faixa da direita, respeitam
// semáforo, freiam atrás de quem está na frente e recalculam a rota se travarem.
import { curveOf, along, nearest } from './express.js';
import { VEHICLE, TRUCK_LOAD, BUS_REACH, ZONE_PALETTE } from './config.js';
import { game, emit, random } from './state.js';
import { center, cellAt, cellKey, isInside, isWater, blocksRoad } from './grid.js';
import { edgeBetween, laneShift, ringOf } from './roads.js';
import { cachedPath, findPath, onNetwork, pathLength } from './pathfind.js';
import { grantXp } from './zones.js';
import { techMod, addRp, BASE } from './tech.js';
import { SPOTS, DOCKS, SHIFT, SHOPPING, PER_CRATE, parkIn, parkOut, dockIn, dockOut, exitCell, setAtDock, maneuver, freePlace, pull, aboutToHit, gateBusy } from './lots.js';
import { speedFactor, saleBonus } from './events.js';
import { leaveNow, flowNow } from './clock.js';
import { earn, EARN, depotBonus } from './economy.js';
import { orderLeft, takeForOrder } from './orders.js';

/** Caixas de matéria-prima por viagem. */
export const FARM_LOAD = 4;

const perCrate = () => PER_CRATE / (1 + techMod('dockSpeed'));

/** @typedef {{ x: number, y: number }} Cell */

/** @param {import('./state.js').Home} home */
export function createCar(home) {
  const p = center(home.x, home.y);
  return {
    kind: 'car', home, side: home.cars.length % 2, purpose: 'WORK', x: p.x, y: p.y, angle: 0, speed: 0,
    state: 'IDLE', target: null, path: /** @type {Cell[]} */ ([]), i: 0,
    lot: /** @type {any} prédio em cujo pátio está */ (null), spot: 0, moves: /** @type {import('./lots.js').Move[]} */ ([]), wait: 0,
    stuck: 0, rerouteIn: 0, cooldown: random() * 2, status: 'Na garagem',
  };
}

/** Com o Bitrem pesquisado, os caminhões viram carretas. */
const hasRig = () => game.tech.includes('bitrem');

/**
 * `factory` é a base do caminhão: a fábrica dona dele, a fazenda ou a transportadora.
 * @param {any} factory @param {'own' | 'farm' | 'depot'} [role] @param {number} [bay] doca na transportadora
 */
export function createTruck(factory, role = 'own', bay = 0) {
  const t = {
    kind: 'truck', factory, role, bay, ready: false, hay: role === 'farm', since: 0, done: false, way: 'volta', src: /** @type {any} fábrica onde a transportadora carrega */ (null), rig: role === 'own' && hasRig(), tow: 0, wheel: { x: 0, y: 0 }, from: null, x: 0, y: 0, angle: 0, speed: 0,
    state: 'IDLE', cargo: 0, target: null, path: /** @type {Cell[]} */ ([]), i: 0,
    lot: /** @type {any} */ (factory), spot: 0, moves: /** @type {import('./lots.js').Move[]} */ ([]), wait: 0, load: 0,
    stuck: 0, rerouteIn: 0, status: 'No pátio de carga',
  };
  t.spot = homeBay(t);
  setAtDock(t, factory, t.spot);
  return t;
}
/** Doca do caminhão na própria base: o da casa fica na faixa de dentro, e as visitas usam a outra. @param {any} t */
const homeBay = (t) => (t.role !== 'own' ? t.bay : 0);
/** Quantas unidades este caminhão leva por viagem. @param {any} t */
export const truckCap = (t) => (t.role === 'farm' ? FARM_LOAD + (t.factory.lvl > 1 ? 2 : 0) : TRUCK_LOAD + techMod('truckLoad') + (t.role === 'depot' ? depotBonus(t.factory) : 0));
/** Doca livre numa fábrica ou fazenda para um caminhão de fora, ou -1. @param {any} f */
function guestBay(f) {
  if (!('workers' in f)) { // na fazenda serve qualquer uma que esteja vazia
    if (!gate(f, null, 'in')) return -1;
    return [1, 0].find((i) => !game.trucks.some((t) => t.lot === f && t.spot === i)) ?? -1;
  }
  if (f.truck.ready || !gate(f, null, 'in')) return -1;
  return game.trucks.some((t) => t.lot === f && t.spot === 1) ? -1 : 1;
}
/**
 * O caminho está livre no pátio? Entrada e saída são separadas, então um entra enquanto o outro sai;
 * só a carreta, e quem contorna para sair pela entrada, precisam do pátio parado.
 * @param {any} b @param {any} me @param {'in' | import('./lots.js').Way} way
 */
const gate = (b, me, way) => !game.trucks.some((t) => t !== me && t.lot === b && (me?.rig || (t.moves.length > 0 && (t.rig || way === 'volta' || t.way === 'volta' || (t.state === 'DOCKING') === (way === 'in')))));
/** O portão de saída dá em alguma coisa: numa rua, ou em terra livre onde cabe o acesso próprio? @param {any} b */
export function exitOpen(b) { const c = exitCell(b, 'sul'); return isInside(c.x, c.y) && !isWater(c.x, c.y) && !blocksRoad(c.x, c.y) && !game.homes.some((h) => h.x === c.x && h.y === c.y); }
/** Por onde sair rumo a `goal`: de preferência pela rua do lado ou mais adiante, sem voltar pela entrada. @param {any} lot @param {Cell} goal @returns {import('./lots.js').Way} */
function wayOut(lot, goal) {
  const back = cachedPath(lot.entrance, goal), limit = back ? pathLength(back) + 5 : Infinity;
  let best = /** @type {import('./lots.js').Way} */ (lot.deep && exitOpen(lot) ? 'acesso' : 'volta'), len = limit;
  for (const way of /** @type {const} */ (['leste', 'sul'])) {
    if (lot.deep && way === 'leste') continue; // no pátio fundo só existe o portão da frente
    const c = exitCell(lot, way);
    if (!game.adj.get(cellKey(c.x, c.y))?.size || game.homes.some((h) => h.x === c.x && h.y === c.y)) continue;
    const path = cachedPath(c, goal);
    if (path && pathLength(path) < len) { best = way; len = pathLength(path); }
  }
  return best;
}
/** Rua fora do pátio: segue da saída direto para o trecho seguinte. @param {any} truck @param {Cell} goal */
function roadFrom(truck, goal) {
  const path = findPath(cellAt(truck.x, truck.y), goal);
  return { path, i: path && path.length > 1 && truck.way !== 'volta' ? 1 : 0 };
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
      if (v.state === 'IDLE' || v.lot) continue; // no pátio não atrapalha a rua
      const k = cellKey(Math.floor(v.x), Math.floor(v.y));
      let b = buckets.get(k);
      if (!b) buckets.set(k, (b = []));
      b.push(v);
      if (!v.rig) continue;
      // o baú também ocupa a rua, mesmo dobrado na curva
      for (const back of [0.3, 0.58]) {
        const x = v.x - Math.cos(v.tow) * back, y = v.y - Math.sin(v.tow) * back, q = cellKey(Math.floor(x), Math.floor(y));
        const part = { own: v, kind: 'trailer', x, y, angle: v.tow }, list2 = buckets.get(q);
        if (list2) list2.push(part); else buckets.set(q, [part]);
      }
    }
  }
}

/** Metade do comprimento de cada um, em células. */
export const HALF_LEN = { car: 0.195, truck: 0.34, bus: 0.44, trailer: 0.2 };
/** @param {any} v */
const halfOf = (v) => (v.rig ? 0.15 : HALF_LEN[/** @type {'car'} */ (v.kind)]);

/** Há alguém logo à frente, na mesma direção? @param {any} v @param {number} angle @param {number} gap espaço livre entre os dois @param {boolean} lanes duas faixas: quem está na outra não atrapalha @param {boolean} merge as faixas vão se juntar */
function blockedAhead(v, angle, gap, lanes, merge) {
  const cx = Math.floor(v.x), cy = Math.floor(v.y);
  const ca = Math.cos(angle), sa = Math.sin(angle);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (const o of buckets.get(cellKey(cx + dx, cy + dy)) || []) {
        if (o === v || o.own === v) continue;
        const headway = halfOf(v) + halfOf(o) + gap;
        const ox = o.x - v.x, oy = o.y - v.y;
        const d = Math.hypot(ox, oy);
        if (d >= headway || d < 0.03) continue;
        if (Math.cos(angle - o.angle) <= 0.65) continue;
        const along = ca * ox + sa * oy;
        if (merge ? along > 0.02 : along / d > 0.72 && !(lanes && Math.abs(ca * oy - sa * ox) > 0.15)) return true;
      }
    }
  }
  return false;
}

const TAU = Math.PI * 2;
/**
 * Volta na rotatória, sempre pela direita (anti-horária): onde entrar, quanto rodar e onde sair.
 * @param {Cell} t centro @param {number} raw direção de chegada @param {number} out direção de saída @param {number} shift faixa na chegada @param {number} next faixa na saída
 */
function ringPlan(t, raw, out, shift, next) {
  const { lanes } = ringOf(t.x, t.y), r = lanes.length > 1 && shift !== 0.105 ? lanes[1] : lanes[0];
  const turn = (((raw + Math.PI - out) % TAU) + TAU) % TAU || TAU; // de um braço ao outro
  const start = raw + Math.PI - Math.asin(Math.min(0.9, shift / r)), sweep = Math.max(0, turn - Math.asin(Math.min(0.9, shift / r)) - Math.asin(Math.min(0.9, next / r)));
  return { r, start, sweep };
}
/** Vem alguém rodando que chegaria junto nesta entrada? @param {any} v @param {Cell} t @param {number} start */
function ringBusy(v, t, start) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const o of buckets.get(cellKey(t.x + dx, t.y + dy)) || []) {
    if (o === v || o.own || !o.ring || o.ring.x !== t.x || o.ring.y !== t.y) continue;
    const back = (((o.ring.at - start) % TAU) + TAU) % TAU; // quanto falta para ele passar aqui
    if (back < 1.05 || back > TAU - 0.45) return true;
  }
  return false;
}

/** Traçado da via expressa com curvas entre dois pontos da rota (as retas não precisam). @param {Cell} p @param {Cell} t */
function bentRoute(p, t) {
  for (const m of game.motorways) {
    if (!m.via) continue;
    if (m.a.x === p.x && m.a.y === p.y && m.b.x === t.x && m.b.y === t.y) return { c: curveOf(m), back: false };
    if (m.b.x === p.x && m.b.y === p.y && m.a.x === t.x && m.a.y === t.y) return { c: curveOf(m), back: true };
  }
  return null;
}

/** A que distância do fim da rota o veículo já vira para o portão de entrada. @param {any} v @param {Cell} from @param {Cell} t */
function soon(v, from, t) {
  const b = v.kind === 'car' ? v.state === 'TO_TARGET' && v.target : v.state === 'TO_SHOP' ? v.target : v.state === 'TO_SRC' ? v.src : v.factory;
  if (!b?.deep || b.entrance.x !== t.x || b.entrance.y !== t.y) return 0;
  return from.x > t.x ? (v.rig ? 0.75 : v.kind === 'truck' ? 0.62 : 0.5) : from.x === t.x ? 0.35 : 0;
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
  const after = v.path[v.i + 1], from = prev && (prev.x !== t.x || prev.y !== t.y) ? prev : null;
  const bent = express && prev ? bentRoute(prev, t) : null, tip = bent ? along(bent.c, bent.back ? 0 : bent.c.len) : null, turnTo = after && (Math.abs(after.x - t.x) > 1 || Math.abs(after.y - t.y) > 1) ? bentRoute(t, after) : null;
  const raw = tip && bent ? Math.atan2(bent.back ? -tip.uy : tip.uy, bent.back ? -tip.ux : tip.ux) : from ? Math.atan2(t.y - from.y, t.x - from.x) : after ? Math.atan2(after.y - t.y, after.x - t.x) : Math.atan2(tc.y - v.y, tc.x - v.x);
  const shift = from || after ? laneShift(edge || (after && !express ? edgeBetween(t.x, t.y, after.x, after.y) : null) || null, v) : 0;
  let next = shift, cut = 0;
  if (after && from) {
    if (edge) next = laneShift(edgeBetween(t.x, t.y, after.x, after.y) || null, v);
    // na esquina, mira onde a faixa desta rua encontra a faixa da próxima
    const lead = turnTo ? along(turnTo.c, turnTo.back ? turnTo.c.len : 0) : null, side = turnTo?.back ? -1 : 1;
    const bend = (lead ? Math.atan2(lead.uy * side, lead.ux * side) : Math.atan2(after.y - t.y, after.x - t.x)) - raw, sin = Math.sin(bend);
    if (Math.abs(sin) > 0.3) cut = Math.max(-0.4, Math.min(0.4, (shift * Math.cos(bend) - next) / sin));
  }
  let tx = tc.x - Math.sin(raw) * shift + Math.cos(raw) * cut;
  let ty = tc.y + Math.cos(raw) * shift + Math.sin(raw) * cut;
  const node = game.nodes.get(cellKey(t.x, t.y));
  const ring = node && node.type === 'roundabout' && from && after && edge && Math.abs(after.x - t.x) <= 1 && Math.abs(after.y - t.y) <= 1 ? ringPlan(t, raw, Math.atan2(after.y - t.y, after.x - t.x), shift, next) : null;
  if (v.ring && (!ring || v.ring.x !== t.x || v.ring.y !== t.y)) v.ring = null; // a rota mudou
  if (ring && !v.ring) { tx = tc.x + Math.cos(ring.start) * ring.r; ty = tc.y + Math.sin(ring.start) * ring.r; }
  const dx = tx - v.x, dy = ty - v.y;
  const dist = Math.hypot(dx, dy);
  // chegando a um pátio de dois portões: o de entrada fica antes do meio da quadra para quem vem da direita
  if (from && !after && edge && !v.ring && v.kind !== 'bus' && (!node || node.type === 'none') && dist < soon(v, from, t)) { edge.flow = (edge.flow || 0) + 1; v.i++; return true; }
  if (!v.ring && dist < Math.max(ring ? 0.05 : 0.14, v.speed * dt)) {
    if (ring && ring.sweep > 0.05) {
      if (v.stuck < 1.8 && ringBusy(v, t, ring.start)) { v.speed = 0; v.stuck += dt; return false; } // dá a preferência a quem já está rodando
      v.x = tx; v.y = ty; v.ring = { x: t.x, y: t.y, at: ring.start, left: ring.sweep, r: ring.r };
      return false;
    }
    v.x = tx;
    v.y = ty;
    if (edge) edge.flow = (edge.flow || 0) + 1; // movimento da rua (mapa de calor)
    v.i++;
    return v.i >= v.path.length;
  }
  let aimX = dx, aimY = dy;
  if (bent && prev) { // na curva, mira um pouco à frente na própria pista
    const { c, back } = bent, was = v.ex && v.ex.c === c && v.ex.t === t ? v.ex.d : null, at = nearest(c, v.x, v.y, was === null ? 0 : was - (back ? 0.8 : 0.4), was === null ? c.len : was + (back ? 0.4 : 0.8)).d, ahead = back ? at - 0.4 : at + 0.4;
    v.ex = { c, t, d: at };
    if (ahead > 0 && ahead < c.len) { const q = along(c, ahead), s = back ? -shift : shift; aimX = q.x - q.uy * s - v.x; aimY = q.y + q.ux * s - v.y; }
  }
  const want = v.ring ? v.ring.at - Math.PI / 2 : Math.atan2(aimY, aimX);
  let diff = want - v.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  v.angle += diff * Math.min(1, dt * p.turn * (v.ring ? 2 : 1));

  let target = p.maxSpeed * (1 + techMod(v.kind === 'car' ? 'carSpeed' : v.kind === 'truck' ? 'truckSpeed' : 'busSpeed')) * speedFactor() * flowNow();
  if (express) target *= 1.85;
  else if (edge && edge.isAvenue) target *= 1.5;

  if (edge && edge.blocked) target = 0; // rua fechada: espera ou recalcula a rota
  else if (edge && edge.flooded) target *= 0.3; // quem já estava na rua alagada atravessa devagar

  if (dist < 0.85 || v.ring) {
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
  const wide = shift === 0.31 || shift === 0.105;
  if (v.stuck < 1.8 && blockedAhead(v, want, edge && edge.isAvenue ? 0.09 : p.gap, wide, wide && next !== shift && dist < 0.6)) target = 0;

  v.speed = v.speed < target ? Math.min(target, v.speed + dt * p.accel) : Math.max(target, v.speed - dt * p.decel);
  if (v.ring) {
    const q = v.ring, da = Math.min(q.left, (v.speed * dt) / q.r);
    q.at -= da; q.left -= da;
    v.x = tc.x + Math.cos(q.at) * q.r; v.y = tc.y + Math.sin(q.at) * q.r;
    if (q.left <= 1e-6) { v.ring = null; edge.flow = (edge.flow || 0) + 1; v.i++; return v.i >= v.path.length; }
  } else {
    v.x += Math.cos(want) * v.speed * dt;
    v.y += Math.sin(want) * v.speed * dt;
  }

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
    if (v.state === 'IDLE' || v.lot) continue;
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
  return v.state === 'TO_SHOP' && v.target ? v.target.entrance : v.state === 'TO_SRC' ? v.src.entrance : v.factory.entrance;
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
  for (const c of game.cars) if (c.state === 'TO_TARGET' || c.state === 'PARKING') incoming.set(c.target, (incoming.get(c.target) || 0) + 1);

  for (const car of game.cars) {
    if (car.state !== 'IDLE') continue;
    car.cooldown -= dt;
    if (car.cooldown > 0) continue;
    car.cooldown = (0.6 + random() * 0.8) * leaveNow();
    const home = { x: car.home.x, y: car.home.y };
    if (!onNetwork(home)) continue;
    // com ônibus perto de casa, parte dos moradores vai de ônibus
    const stopNear = game.busStops.some((s) => s.lineIds.length && Math.hypot(s.x - home.x, s.y - home.y) <= 3.8);
    if (stopNear && random() < 0.45 + techMod('busPref')) continue;

    let best = null, bestPath = null, bestScore = -Infinity, purpose = 'WORK';
    for (const f of game.factories) {
      // a fábrica chama gente conforme o espaço que falta encher, até lotar as vagas
      const need = Math.min(SPOTS.length, Math.ceil((f.maxGoods - f.goods) / 3));
      if (f.workers + (incoming.get(f) || 0) >= need) continue;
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

/** Quem está em algum pátio agora. @type {any[]} */
let inYards = [];
/** Manobra no pátio, dando a vez a quem está na frente (por no máximo alguns segundos, para nunca travar de vez). @param {any} v @param {number} dt */
function move(v, dt) {
  if (v.lot?.deep && v.moves.length) {
    if (aboutToHit(v, inYards)) { v.hold = (v.hold || 0) + dt; if (v.hold < 4) { v.speed = 0; return false; } } else v.hold = 0;
  }
  return maneuver(v, dt);
}
/** O portão de entrada deste pátio está livre? @param {any} b @param {any} me */
const gateFree = (b, me) => !b.deep || !gateBusy(b, [...game.trucks, ...game.cars], me);
/** Volta para casa a partir da entrada do prédio. @param {any} car */
function goHome(car) {
  car.lot = null;
  const back = findPath(cellAt(car.x, car.y), { x: car.home.x, y: car.home.y });
  if (back) Object.assign(car, { state: 'RETURNING', status: 'Voltando para casa', path: back, i: car.way && car.way !== 'volta' && back.length > 1 ? 1 : 0, stuck: 0, way: '' });
  else sleep(car);
}
/** @param {any} car */
function sleep(car) {
  Object.assign(car, { state: 'IDLE', target: null, lot: null, speed: 0, status: 'Na garagem' });
}

/** Fecha a compra. @param {any} car */
function buy(car) {
  const b = car.target;
  if (b.goods <= 0) return;
  b.goods--;
  b.queue = Math.max(0, b.queue - 1);
  const pts = (b.type === 'mall' ? 2 : 1) + (random() < techMod('doubleSale') ? 1 : 0) + saleBonus();
  game.sales += pts;
  earn('sales', pts * EARN.sale);
  grantXp(car.home, pts);
  trip();
  emit('sale', { x: b.x, y: b.y, text: `+${pts} 🛍️`, color: '#0284c7' });
}

/** Chegou à rua do destino, ou em casa. @param {any} car */
function arriveCar(car) {
  if (car.state !== 'TO_TARGET' || !car.target) { sleep(car); return; }
  const b = car.target, spot = freePlace(game.cars, b, SPOTS.length);
  if (spot >= 0 && !gateFree(b, car)) { car.speed = 0; return; }
  game.carTrips++;
  if (spot < 0) { // estacionamento cheio: compra rápida, da rua mesmo
    if (car.purpose === 'SHOP') buy(car);
    goHome(car);
    return;
  }
  Object.assign(car, { state: 'PARKING', status: 'Estacionando', lot: b, spot, moves: parkIn(b, spot, car), stuck: 0 });
}

/** Carro no pátio: estaciona, fica o tempo do turno ou da compra e sai. @param {any} car @param {number} dt */
function carInLot(car, dt) {
  const b = car.lot;
  if (car.state === 'PARKING') {
    if (!move(car, dt)) return;
    if (car.purpose === 'WORK') {
      b.workers++;
      Object.assign(car, { state: 'WORKING', wait: SHIFT, status: `Trabalhando (${b.id})` });
      grantXp(car.home, 1);
      trip();
      emit('sound', 'work');
      emit('fx', { x: b.x, y: b.y, color: ZONE_PALETTE.industrial.main, n: 6 });
    } else Object.assign(car, { state: 'SHOPPING', wait: SHOPPING, status: `Fazendo compras (${b.id})` });
  } else if (car.state === 'LEAVING') {
    if (move(car, dt)) goHome(car);
  } else {
    car.wait -= dt;
    if (car.wait > 0) return;
    car.way = b.deep ? wayOut(b, { x: car.home.x, y: car.home.y }) : '';
    if (b.deep && car.wait > -8 && inYards.some((v) => v.lot === b && v.moves.length && (v.state === 'DOCKING' || v.state === 'PARKING' || (car.way === 'volta' && v.kind === 'truck')))) return; // espera quem está entrando
    if (car.state === 'WORKING') {
      b.workers = Math.max(0, b.workers - 1);
      grantXp(car.home, 1);
      addRp(1);
    } else buy(car);
    Object.assign(car, { state: 'LEAVING', status: car.purpose === 'WORK' ? 'Fim do turno' : 'Saindo da loja', moves: parkOut(b, car.spot, car.way || 'volta') });
  }
}

// ---------- caminhões ----------
/** Loja que mais precisa da carga desta fábrica, e quanto levar. @param {any} f @param {number} [extra] carroceria ampliada */
function neediest(f, extra = 0) {
  let best = null, bestScore = -Infinity;
  // conta o que outros caminhões já estão levando, para não irem todos à mesma loja
  /** @type {Map<any, number>} */
  const coming = new Map();
  for (const t of game.trucks) if (t.target) coming.set(t.target, (coming.get(t.target) || 0) + (t.state === 'UNLOADING' ? t.cargo : t.load));
  for (const s of game.shops) {
    const wanted = orderLeft(s), free = s.maxGoods - s.goods + wanted - (coming.get(s) || 0);
    if (free < 2) continue;
    const path = cachedPath(f.entrance, s.entrance);
    if (!path) continue;
    // prateleira vazia com gente esperando passa na frente
    const urgent = s.queue > 0 && s.goods + (coming.get(s) || 0) === 0 ? 60 : 0;
    const score = free * 15 + s.queue * 6 + urgent + (wanted ? 8 : 0) - pathLength(path);
    if (score > bestScore) { bestScore = score; best = s; }
  }
  if (!best) return null;
  return { shop: best, load: Math.min(TRUCK_LOAD + techMod('truckLoad') + extra, Math.max(3, best.maxGoods - best.goods + orderLeft(best) - (coming.get(best) || 0))) };
}

/** Caminhão parado na doca da fábrica: há para onde levar carga? @param {any} truck */
function dispatchTruck(truck) {
  const f = truck.factory;
  if (f.goods < 3 || !game.shops.length) return;
  const go = neediest(f);
  if (go) Object.assign(truck, { state: 'LOADING', target: go.shop, load: go.load, wait: perCrate(), stuck: 0, status: `Carregando (${go.shop.id})` });
}

/** Caminhão da fazenda: leva para a fábrica com menos matéria-prima. @param {any} truck */
function dispatchFarm(truck) {
  const f = truck.factory;
  if (f.goods < 2) return;
  const go = hungriest(f, truckCap(truck));
  if (go) Object.assign(truck, { state: 'LOADING', target: go.shop, load: go.load, wait: perCrate(), stuck: 0, status: `Carregando (${go.shop.id})` });
}
/** Fábrica que mais precisa da matéria-prima desta fazenda, e quanto levar. @param {any} f @param {number} cap */
function hungriest(f, cap) {
  let best = null, bestScore = -Infinity, load = 0;
  for (const g of game.factories) {
    let free = BASE.rawCap - g.raw;
    for (const t of game.trucks) if (t.hay && t.target === g) free -= t.state === 'UNLOADING' ? t.cargo : t.load;
    if (free < 2) continue;
    const path = cachedPath(f.entrance, g.entrance);
    if (!path) continue;
    const score = free * 8 - pathLength(path);
    if (score > bestScore) { bestScore = score; best = g; load = Math.min(cap, Math.floor(free)); }
  }
  return best && { shop: best, load, starving: best.raw < 1 };
}

/** Transportadora: acha a fábrica com mais carga sobrando e a loja que precisa dela. @param {any} truck @param {{ x: number, y: number }} from @returns {boolean} */
function findJob(truck, from) {
  let src = null, go = null, bestScore = -Infinity, hay = false;
  /** Sobra no lugar, sem o que outro caminhão da frota já vem buscar. @param {any} f */
  const left = (f) => { let n = f.goods; for (const t of game.trucks) if (t !== truck && t.role === 'depot' && t.src === f && !(t.lot === f && t.cargo)) n -= t.load; return n; };
  for (const f of game.factories) {
    if (f === truck.lot) continue; // acabou de descarregar aqui
    let spare = left(f);
    if (f.truck.state === 'LOADING') spare -= f.truck.load - f.truck.cargo; // o que o caminhão da casa já vai levar
    if (spare < 3) continue;
    const path = cachedPath(from, f.entrance);
    if (!path) continue;
    const n = neediest(f, depotBonus(truck.factory)), score = spare * 4 - pathLength(path);
    if (n && score > bestScore) { bestScore = score; src = f; go = { shop: n.shop, load: Math.min(n.load, spare) }; }
  }
  // matéria-prima: quando não há mercadoria para levar, ou quando uma fábrica parou por falta dela
  if (game.chain) for (const f of game.farms) {
    let spare = left(f);
    for (const t of [f.truck, f.truck2]) if (t && t.state === 'LOADING') spare -= t.load - t.cargo;
    if (spare < 2) continue;
    const path = cachedPath(from, f.entrance), n = path && hungriest(f, truckCap(truck));
    if (!n) continue;
    const score = spare * 4 - pathLength(path) + (n.starving ? 40 : -60);
    if (score > bestScore) { bestScore = score; src = f; go = { shop: n.shop, load: Math.min(n.load, spare) }; hay = true; }
  }
  if (!src || !go) return false;
  Object.assign(truck, { src, target: go.shop, load: go.load, stuck: 0, hay });
  return true;
}
/** Sai do pátio atual rumo ao próximo ponto; devolve false se o caminho ainda está ocupado. @param {any} truck @param {any} lot @param {string} status */
function leave(truck, lot, status) {
  const way = wayOut(lot, (truck.src || truck.target || truck.factory).entrance);
  if (!gate(lot, truck, way)) return false;
  if (lot.deep && way === 'volta' && game.cars.some((c) => c.lot === lot && c.moves.length)) return false;
  Object.assign(truck, { state: 'LEAVING', way, moves: dockOut(lot, truck.spot, way, truck.rig), ready: false, status });
  return true;
}

/** Caminhão da transportadora dentro de um pátio. @param {any} truck @param {number} dt */
function depotInLot(truck, dt) {
  const { lot } = truck;
  switch (truck.state) {
    case 'IDLE':
      if (findJob(truck, lot.entrance) && !leave(truck, lot, `Buscando carga (${truck.src.id})`)) Object.assign(truck, { src: null, target: null, load: 0 });
      return;
    case 'DOCKING':
      if (!move(truck, dt)) return;
      if (lot === truck.factory) { truckHome(truck); return; }
      Object.assign(truck, lot === truck.src ? { state: 'LOADING', wait: perCrate(), stuck: 0, status: `Carregando (${lot.id})` } : { state: 'UNLOADING', wait: perCrate(), load: truck.cargo, status: `Descarregando (${lot.id})` });
      return;
    case 'LOADING':
      truck.wait -= dt;
      if (truck.wait > 0) return;
      if (truck.cargo < truck.load) {
        if (lot.goods > 0) { lot.goods--; truck.cargo++; truck.wait = perCrate(); return; }
        truck.stuck += dt;
        if (truck.stuck < (truck.cargo ? 3 : 6)) return; // espera a produção só um pouco
      }
      { const { src, target } = truck;
        truck.src = null;
        if (!truck.cargo) truck.target = null; // outro caminhão levou tudo
        if (!leave(truck, lot, 'Saindo do pátio')) Object.assign(truck, { src, target }); }
      return;
    case 'UNLOADING':
      if (!truck.done && !unload(truck, dt)) return;
      truck.done = true;
      if (!findJob(truck, lot.entrance)) truck.target = truck.src = null;
      if (leave(truck, lot, 'Saindo da doca')) truck.done = false;
      else truck.src = null; // não segura carga enquanto espera
      return;
    default: { // LEAVING
      if (!move(truck, dt)) return;
      truck.lot = null;
      const { src, target } = truck, goal = src || target || truck.factory;
      const { path, i } = roadFrom(truck, goal.entrance);
      if (!path) { truckHome(truck); return; }
      Object.assign(truck, { state: src ? 'TO_SRC' : target ? 'TO_SHOP' : 'RETURNING', path, i, stuck: 0, status: src ? `Buscando carga (${src.id})` : target ? `Levando ${truck.cargo} ${truck.hay ? 'caixas de matéria-prima' : 'cargas'} (${target.id})` : `Voltando para ${truck.factory.id}` });
    }
  }
}

/** A transportadora cobra um frete pequeno por caixa, seja mercadoria ou matéria-prima. */
const hauled = () => { game.depotGoods++; earn('freight', EARN.haul); };

/** Descarrega caixa por caixa. Devolve true quando acabou. @param {any} truck @param {number} dt */
function unload(truck, dt) {
  const s = truck.target;
  truck.wait -= dt;
  if (truck.wait > 0) return false;
  if (truck.cargo > 0) {
    truck.cargo--; truck.wait = perCrate();
    if (truck.hay) { s.raw = Math.min(BASE.rawCap, s.raw + 1); game.rawMoved++; if (truck.role === 'depot') hauled(); return false; }
    game.goods++;
    earn('freight', EARN.crate);
    if (truck.role === 'depot') hauled();
    if (!takeForOrder(s)) s.goods = Math.min(s.maxGoods, s.goods + 1);
    return false;
  }
  trip();
  addRp(1);
  emit('cargo', truck.hay ? { x: s.x, y: s.y, text: `+${truck.load} 🌾`, color: '#65a30d' } : { x: s.x, y: s.y, text: `+${truck.load} cargas`, color: '#f59e0b' });
  return true;
}

/** Desiste da entrega e volta a ficar parado na própria doca. @param {any} truck */
export function truckHome(truck) {
  const f = truck.factory, back = truck.role === 'depot' ? truck.src || (truck.hay ? game.farms : game.factories)[0] : f;
  if (back) back.goods = Math.min(back.maxGoods, back.goods + truck.cargo);
  Object.assign(truck, { state: 'IDLE', target: null, src: null, cargo: 0, load: 0, since: 0, done: false, hay: truck.role === 'farm', lot: f, spot: homeBay(truck), moves: [], ready: false, status: 'No pátio de carga' });
  setAtDock(truck, f, truck.spot);
}

/** Chegou à rua do comércio ou da fábrica. @param {any} truck */
function arriveTruck(truck) {
  if (!gateFree(truck.state === 'TO_SRC' ? truck.src : truck.state === 'TO_SHOP' ? truck.target : truck.factory, truck)) { truck.speed = 0; truck.status = 'Esperando o portão'; return; }
  const place = truck.state === 'TO_SRC' ? truck.src : truck.state === 'TO_SHOP' ? truck.target : null;
  if (place && !('queue' in place)) { // caminhão de fora entrando numa fábrica ou fazenda
    const bay = guestBay(place);
    if (bay < 0) {
      truck.status = 'Esperando a doca'; truck.speed = 0; truck.since ||= game.time;
      const back = truck.src && truck.hay && game.time - truck.since > 8 ? findPath(cellAt(truck.x, truck.y), truck.factory.entrance) : null;
      if (back) Object.assign(truck, { state: 'RETURNING', src: null, target: null, load: 0, since: 0, path: back, i: 0, status: `Voltando para ${truck.factory.id}` }); // fazenda cheia de caminhão: não fica travando a rua
      return;
    }
    Object.assign(truck, { state: 'DOCKING', since: 0, lot: place, spot: bay, moves: dockIn(place, bay, false, truck), status: 'Entrando na faixa de carga', stuck: 0 });
    return;
  }
  if (truck.state === 'TO_SHOP') {
    // a carreta precisa do pátio inteiro para manobrar
    const s = truck.target, others = game.trucks.filter((t) => t.lot === s);
    const spot = others.length && (truck.rig || others.some((t) => t.rig)) || !gate(s, truck, 'in') ? -1 : freePlace(game.trucks, s, DOCKS.length);
    if (spot < 0) { truck.status = 'Esperando a doca'; truck.speed = 0; return; }
    Object.assign(truck, { state: 'DOCKING', lot: s, spot, moves: dockIn(s, spot, truck.rig, truck), status: 'Entrando na faixa de carga', stuck: 0 });
  } else {
    if (!gate(truck.factory, truck, 'in')) { truck.status = 'Esperando o pátio'; truck.speed = 0; return; }
    const bay = homeBay(truck);
    if (truck.role === 'farm' && game.trucks.some((t) => t !== truck && t.lot === truck.factory && t.spot === bay)) { truck.status = 'Esperando a doca'; truck.speed = 0; return; } // a frota está carregando
    Object.assign(truck, { state: 'DOCKING', target: null, lot: truck.factory, spot: bay, moves: dockIn(truck.factory, bay, truck.rig, truck), status: 'Chegando ao pátio', stuck: 0 });
  }
}

/** Caminhão no pátio: carrega, descarrega, manobra. @param {any} truck @param {number} dt */
function truckInLot(truck, dt) {
  if (truck.role === 'depot') { depotInLot(truck, dt); return; }
  const f = truck.factory, s = truck.target;
  switch (truck.state) {
    case 'IDLE':
      if (truck.role === 'farm') { dispatchFarm(truck); return; }
      if (truck.rig !== hasRig()) { if (game.trucks.some((t) => t !== truck && t.lot === f)) return; truck.rig = hasRig(); truck.spot = homeBay(truck); setAtDock(truck, f, truck.spot); }
      dispatchTruck(truck);
      return;
    case 'LOADING':
      truck.wait -= dt;
      if (truck.wait > 0) return;
      if (truck.cargo < truck.load) {
        if (f.goods > 0) { f.goods--; truck.cargo++; truck.wait = perCrate(); return; }
        // acabou a mercadoria: espera a produção um pouco, mas não deixa a loja vazia esperando
        truck.stuck += dt;
        if (truck.cargo < 3 || (truck.stuck < 5 && s.goods > 0)) return;
      }
      if (!leave(truck, f, 'Saindo do pátio')) { truck.ready = true; truck.wait = 0; return; } // espera a visita acabar
      if (random() < 0.35) emit('sound', 'horn');
      return;
    case 'DOCKING':
      if (!move(truck, dt)) return;
      if (!s) { truckHome(truck); return; }
      Object.assign(truck, { state: 'UNLOADING', wait: perCrate(), load: truck.cargo, status: `Descarregando (${s.id})` });
      return;
    case 'UNLOADING':
      if (!truck.done && !unload(truck, dt)) return;
      truck.done = true; truck.target = null;
      if (leave(truck, truck.lot, 'Saindo da doca')) truck.done = false;
      return;
    default: { // LEAVING
      if (!move(truck, dt)) return;
      truck.lot = null;
      const { path, i } = roadFrom(truck, (s || f).entrance);
      if (!path) { truckHome(truck); return; }
      Object.assign(truck, { state: s ? 'TO_SHOP' : 'RETURNING', path, i, stuck: 0, status: s ? `Levando ${truck.cargo} cargas (${s.id})` : `Voltando para ${f.id}` });
    }
  }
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
      f.crew.push(SHIFT);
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
  // quem veio de ônibus (e o primeiro turno) também tem hora para sair
  for (const f of game.factories) {
    for (let i = f.crew.length - 1; i >= 0; i--) if ((f.crew[i] -= dt) <= 0) { f.crew.splice(i, 1); f.workers = Math.max(0, f.workers - 1); }
  }
  rebuildBuckets();
  dispatchCars(dt);
  inYards = [...game.trucks, ...game.cars].filter((v) => v.lot);
  for (const car of game.cars) {
    if (car.state === 'IDLE') continue;
    if (car.lot) { carInLot(car, dt); continue; }
    if (drive(car, dt, () => goalOf(car))) arriveCar(car);
  }
  for (const truck of game.trucks) {
    if (truck.lot) { truckInLot(truck, dt); continue; }
    const there = drive(truck, dt, () => goalOf(truck));
    if (truck.rig) pull(truck);
    if (there) arriveTruck(truck);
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
