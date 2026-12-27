// events.js — acontecimentos que mexem com a cidade de tempos em tempos
// (carreira e criativo): chuva, liquidação, greve numa fábrica e mutirão.
import { game, emit, random, infinite } from './state.js';
import { SCENARIO_BY_ID } from './config.js';
import { setBlocked, setFlooded } from './roads.js';
import { techMod } from './tech.js';
import { edgeKey, isWater } from './grid.js';

/**
 * @typedef {{ id: string, name: string, icon: string, desc: string, duration: number, good: boolean }} EventDef
 * @typedef {{ id: string, left: number, total: number, target: string | null }} ActiveEvent
 */

/** @type {EventDef[]} */
export const EVENTS = [
  { id: 'chuva', name: 'Chuva forte', icon: '🌧️', desc: 'Veículos 30% mais lentos e ruas na beira da água alagam até a chuva passar.', duration: 40, good: false },
  { id: 'liquidacao', name: 'Liquidação', icon: '🏷️', desc: 'Clientes chegam 50% mais rápido, ninguém se irrita e cada compra vale +1 venda.', duration: 35, good: true },
  { id: 'greve', name: 'Greve', icon: '✊', desc: 'Uma fábrica parou a produção.', duration: 30, good: false },
  { id: 'mutirao', name: 'Mutirão', icon: '🦺', desc: 'Moradores doaram 12 asfaltos!', duration: 6, good: true },
  { id: 'acidente', name: 'Acidente', icon: '💥', desc: 'Uma batida fechou uma rua movimentada. Toque nela para liberar (2 asfaltos) ou espere.', duration: 30, good: false },
  { id: 'ponte', name: 'Ponte interditada', icon: '🌉', desc: 'Uma rachadura fechou uma ponte. Toque nela para consertar (1 ponte) ou espere.', duration: 55, good: false },
];

/** @typedef {import('./state.js').Edge} Edge */

/** Rua para o acidente: uma das mais movimentadas (fora das pontes). @returns {Edge | null} */
function busyEdge() {
  const edges = [...game.edges.values()].filter((e) => !e.isBridge && !e.blocked);
  if (edges.length < 12) return null; // cidade ainda pequena
  const used = new Map();
  for (const v of [...game.cars, ...game.trucks]) {
    if (v.state === 'IDLE') continue;
    for (let i = Math.max(1, v.i); i < v.path.length; i++) {
      const a = v.path[i - 1], b = v.path[i];
      const k = edgeKey(a.x, a.y, b.x, b.y);
      used.set(k, (used.get(k) || 0) + 1);
    }
  }
  const ranked = edges.map((e) => ({ e, n: (used.get(edgeKey(e.a.x, e.a.y, e.b.x, e.b.y)) || 0) + e.heat * 3 })).filter((r) => r.n > 0).sort((p, q) => q.n - p.n);
  const top = ranked.slice(0, 5);
  return top.length ? top[Math.floor(random() * top.length)].e : null;
}

/** Célula na beira da água (alguma vizinha é água)? @param {number} x @param {number} y */
function nearWater(x, y) {
  if (isWater(x, y)) return false;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isWater(x + dx, y + dy)) return true;
  return false;
}

/**
 * Chuva forte alaga um trecho de rua na margem: começa num trecho na beira da
 * água e se espalha pelos vizinhos que também estão na margem (até 6). Pontes
 * não alagam.
 */
export function flood() {
  const bank = [...game.edges.values()].filter((e) => !e.isBridge && !e.blocked && (nearWater(e.a.x, e.a.y) || nearWater(e.b.x, e.b.y)));
  if (!bank.length) return [];
  const start = bank[Math.floor(random() * bank.length)];
  const wet = new Set([start]);
  const queue = [start];
  while (queue.length && wet.size < 6) {
    const e = /** @type {Edge} */ (queue.shift());
    for (const o of bank) {
      if (wet.has(o) || wet.size >= 6) continue;
      const touches = [o.a, o.b].some((p) => (p.x === e.a.x && p.y === e.a.y) || (p.x === e.b.x && p.y === e.b.y));
      if (touches) { wet.add(o); queue.push(o); }
    }
  }
  setFlooded([...wet], true);
  emit('flood', [...wet]);
  return [...wet];
}

/** Trecho de ponte para interditar. @returns {Edge | null} */
function bridgeEdge() {
  const bridges = [...game.edges.values()].filter((e) => e.isBridge && !e.blocked);
  return bridges.length ? bridges[Math.floor(random() * bridges.length)] : null;
}

/** Trecho do incidente ativo, se houver. @returns {Edge | null} */
export function incidentEdge() {
  const ev = game.event;
  if (!ev || (ev.id !== 'acidente' && ev.id !== 'ponte') || !ev.target) return null;
  return game.edges.get(ev.target) || null;
}

/** Libera o incidente agora, pagando o reparo. @returns {'ok' | 'none' | 'stock'} */
export function repairIncident() {
  const e = incidentEdge();
  if (!e || !game.event) return 'none';
  const stock = game.event.id === 'ponte' ? 'bridge' : 'road';
  const cost = stock === 'bridge' ? 1 : 2;
  if (!infinite()) {
    if (game.inventory[stock] < cost) return 'stock';
    game.inventory[stock] -= cost;
    emit('inventory');
  }
  endEvent();
  emit('repaired', { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 });
  return 'ok';
}

function endEvent() {
  const e = incidentEdge();
  if (e) setBlocked(e, null);
  const wet = [...game.edges.values()].filter((x) => x.flooded);
  if (wet.length) setFlooded(wet, false); // a água baixa
  game.event = null;
  emit('eventEnd');
}

/** Ao carregar um save: volta a fechar o trecho do incidente salvo. */
export function restoreIncident() {
  const e = incidentEdge();
  if (e && game.event) e.blocked = /** @type {'acidente' | 'ponte'} */ (game.event.id);
}
export const EVENT_BY_ID = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

/** Primeiro evento depois de ~3 min (sempre um bom); os seguintes a cada 70–130 s. */
export const FIRST_EVENT = 200;
const nextGap = () => 70 + random() * 60;

/** @param {string} id */
export const eventOn = (id) => Boolean(game.event && game.event.id === id);

/** Multiplicador de velocidade dos veículos. */
export const speedFactor = () => (eventOn('chuva') ? (techMod('dryRoads') ? 0.92 : 0.7) : 1);
/** Clientes chegando no comércio. */
export const shopperFactor = () => (eventOn('liquidacao') ? 1.5 : 1);
/** Na liquidação os clientes não se irritam (o alerta da loja não sobe). */
export const calmShoppers = () => eventOn('liquidacao');
/** Venda extra por compra. */
export const saleBonus = () => (eventOn('liquidacao') ? 1 : 0);
/** A fábrica está parada? @param {{ id: string }} f */
export const onStrike = (f) => Boolean(game.event && game.event.id === 'greve' && game.event.target === f.id);

/** Começa um evento (sorteado, ou o pedido). @param {string} [id] @param {number} [duration] @param {[number, number, number, number]} [edge] trecho exato (missões) */
export function startEvent(id, duration, edge) {
  const pool = EVENTS.filter((e) => (e.id !== 'greve' || game.factories.length > 0) && (e.id !== 'liquidacao' || game.shops.length > 0)
    && (e.id !== 'ponte' || bridgeEdge()) && (e.id !== 'acidente' || busyEdge()) && (game.eventCount > 0 || e.good));
  const def = id ? EVENT_BY_ID[id] : pool[Math.floor(random() * pool.length)];
  if (!def) return null;
  let target = null;
  if (def.id === 'greve') target = game.factories[Math.floor(random() * game.factories.length)]?.id ?? null;
  if (def.id === 'mutirao' && !infinite()) {
    game.inventory.road += 12;
    emit('inventory');
  }
  if (def.id === 'acidente' || def.id === 'ponte') {
    const e = edge ? game.edges.get(edgeKey(...edge)) || null : def.id === 'acidente' ? busyEdge() : bridgeEdge();
    if (!e) return null;
    target = edgeKey(e.a.x, e.a.y, e.b.x, e.b.y);
    setBlocked(e, def.id);
  }
  const dur = (duration || def.duration) * (def.good ? 1 : 1 - techMod('shortEvents'));
  if (def.id === 'chuva' && !techMod('dryRoads')) flood();
  game.event = { id: def.id, left: dur, total: dur, target };
  game.eventCount++;
  emit('event', { def, target });
  return game.event;
}

/** @param {number} dt */
export function updateEvents(dt) {
  const scen = game.mode === 'scenarios' ? SCENARIO_BY_ID[game.scenarioId] : null;
  if (scen && !scen.events) {
    // cenários: só os acontecimentos programados da missão
    const sc = scen;
    const next = sc && sc.script && sc.script[game.scriptIdx];
    if (next && game.time >= next.at && !game.event) {
      game.scriptIdx++;
      startEvent(next.event, next.duration, next.edge);
    }
    if (game.event) {
      game.event.left -= dt;
      if (game.event.left <= 0) endEvent();
    }
    return;
  }
  if (game.event) {
    game.event.left -= dt;
    if (game.event.left <= 0) endEvent();
    return;
  }
  game.eventTimer -= dt;
  if (game.eventTimer <= 0) {
    game.eventTimer = nextGap();
    startEvent();
  }
}
