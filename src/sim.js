// sim.js — o pulso da cidade: produção das fábricas, clientes chegando no
// comércio, crescimento urbano, semanas, derrota e metas de cenário.
import { WEEK_DURATION, COLS, ROWS, SCENARIO_BY_ID } from './config.js';
import { game, emit, random } from './state.js';
import { spawnFactory, spawnHome, spawnShop, spawnFarm, population, isConnected } from './zones.js';
import { updateVehicles } from './vehicles.js';
import { SPOTS, WORK_RATE } from './lots.js';
import { cities } from './sc.js';
import { techMod } from './tech.js';
import { shoppersNow } from './clock.js';
import { closeWeek, used, DEMAND } from './economy.js';
import { updateOrders } from './orders.js';
import { thrift } from './thrift.js';
import { stagesOf, stageGoal, giveReward } from './stages.js';
import { updateArrivals, arrivalsOf, linkedCount, cityDone } from './arrivals.js';
import { checkMilestones } from './milestones.js';
import { checkEndgame } from './endgame.js';
import { updateEvents, onStrike, shopperFactor, calmShoppers } from './events.js';

/** Velocidade com que a loja lotada caminha para o colapso (~30 s até estourar). */
export const ALERT_RATE = 0.033;
/** Segundos para a fazenda colher uma caixa. */
export const FARM_TIME = 3.2;
/** Semana em que as fazendas aparecem na carreira. */
const FARM_WEEK = 4;

/** Fração das viagens feitas de ônibus (0–100). */
export function busShare() {
  // viagens de moradores (trabalho e compras); cargas de caminhão não contam
  const total = game.carTrips + game.busTrips;
  return total > 0 ? Math.round((game.busTrips / total) * 100) : 0;
}

/** Viagens no último minuto de simulação. */
export function tripsPerMinute() {
  const cut = game.time - 60;
  while (game.trips.length && game.trips[0] < cut) game.trips.shift();
  return game.trips.length;
}

/** Quanto falta para a próxima zona nascer (0–1). */
export const expansionProgress = () => Math.min(1, Math.max(0, (game.spawnInterval - game.spawnTimer) / game.spawnInterval));

/** @param {number} dt */
function updateCity(dt) {
  // o calor do trânsito dissipa; congestionamento é a média
  let heat = 0;
  for (const e of game.edges.values()) {
    e.heat = Math.max(0, e.heat - dt * 0.16);
    if (e.flow) e.flow *= Math.exp(-dt / 20); // movimento recente: some em ~20 s sem tráfego
    heat += e.heat;
  }
  game.congestion = game.edges.size ? Math.min(100, Math.round((heat / game.edges.size) * 140)) : 0;

  for (const n of game.nodes.values()) {
    if (n.type !== 'light') continue;
    n.timer += dt;
    if (n.timer >= 4.5) {
      n.timer = 0;
      n.phase = n.phase === 'NS' ? 'EW' : 'NS';
    }
  }

  for (const f of game.factories) {
    if (f.anim < 1) f.anim = Math.min(1, f.anim + dt * 3);
    const fed = game.chain > 0 && f.raw > 0;
    if (f.workers > 0 && f.goods < f.maxGoods && !onStrike(f) && (fed || game.chain < 2)) {
      // com matéria-prima da fazenda a produção anda mais depressa; cada unidade rende 2 cargas
      f.progress += dt * Math.min(SPOTS.length, f.workers) * WORK_RATE * (1 + techMod('factoryRate') + (fed ? 0.5 : 0) + f.lvl * 0.3);
      if (f.progress >= 1) {
        f.progress = 0;
        if (fed) f.raw = Math.max(0, f.raw - 0.5);
        f.goods++;
        used('factory', f);
        emit('fx', { x: f.x, y: f.y, color: '#fbbf24', n: 5 });
      }
    }
  }

  for (const f of game.farms) {
    if (f.anim < 1) f.anim = Math.min(1, f.anim + dt * 3);
    if (f.goods >= f.maxGoods) continue;
    f.progress += (dt / FARM_TIME) * (1 + f.lvl * 0.35);
    if (f.progress >= 1) { f.progress = 0; f.goods++; used('farm', f); }
  }
  for (const d of game.depots) if (d.anim < 1) d.anim = Math.min(1, d.anim + dt * 3);

  for (const s of game.shops) {
    if (s.anim < 1) s.anim = Math.min(1, s.anim + dt * 3);
    // loja sem estrada ainda não tem clientes: nada de alerta antes de o jogador ligá-la
    if (!isConnected(s)) {
      s.alert = Math.max(0, s.alert - dt * 0.15);
      continue;
    }
    s.shopperTimer -= dt * shopperFactor() * shoppersNow() * (1 + s.lvl * DEMAND) * ((game.goal && game.goal.demand) || 1);
    if (s.shopperTimer <= 0) {
      s.shopperTimer = Math.max(4.2, (s.type === 'mall' ? 6.5 : 8) - game.week * 0.25) + random() * 2.5;
      if (s.queue < s.maxQueue + 2) s.queue++;
    }
    if (s.queue >= s.maxQueue - 1 && !calmShoppers()) {
      s.alert += dt * ALERT_RATE * (1 - techMod('patience'));
      if (s.alert >= 1 && (game.mode === 'career' || (game.goal && game.goal.collapse))) {
        lose(s.goods === 0
          ? `${s.id} ficou sem mercadoria para atender os clientes!`
          : `${s.id} ficou superlotado: os clientes não conseguiram chegar.`);
        return;
      }
    } else {
      s.alert = Math.max(0, s.alert - dt * 0.15);
    }
  }

  for (const h of game.homes) if (h.anim < 1) h.anim = Math.min(1, h.anim + dt * 3);

  updateEvents(dt);
  updateOrders(dt);
  game.milestoneTimer += dt;
  if (game.milestoneTimer >= 1) {
    game.milestoneTimer = 0;
    checkMilestones();
    checkEndgame();
  }

  if (game.mode === 'scenarios') {
    updateArrivals(dt);
    checkGoal(dt);
    if (!game.running) return;
    // fases que crescem como a carreira (campanha)
    const sc = SCENARIO_BY_ID[game.scenarioId];
    if (sc && sc.grow) grow(dt);
    if (!sc || !sc.weekly) return;
  } else grow(dt);
  game.weekTimer += dt;
  if (game.weekTimer >= WEEK_DURATION) {
    game.weekTimer = 0;
    closeWeek();
    emit('weekend', game.week);
  }
}

/** Em Santa Catarina, indústria e comércio abrem na próxima cidade do caminho, e não em qualquer canto do estado. @returns {[number, number, number, number] | null} */
function nextCity() {
  if (game.map !== 'sc') return null;
  const list = cities(), work = [...game.factories, ...game.shops];
  // cada cidade recebe uma fábrica ou loja; depois todas voltam a crescer
  const c = list.find((q) => !work.some((b) => Math.hypot(b.x - q.x, b.y - q.y) < 4.5)) || list[Math.floor(random() * list.length)];
  return [Math.max(2, Math.floor(c.x - 3)), Math.min(COLS - 3, Math.ceil(c.x + 4)), Math.max(3, Math.floor(c.y - 3)), Math.min(ROWS - 3, Math.ceil(c.y + 4))];
}

/** Nova zona a cada ~30s, equilibrando bairros, indústria e comércio. @param {number} dt */
function grow(dt) {
  game.spawnTimer -= dt;
  if (game.spawnTimer > 0) return;
  game.spawnInterval = Math.max(24, 36 - game.week * 1.2);
  game.spawnTimer = game.spawnInterval;
  const work = [...game.factories, ...game.shops];
  // mapa maior comporta mais indústria e comércio (o médio, 34×22, é a base)
  const area = (COLS * ROWS) / (34 * 22);
  if (game.mode === 'career' && !game.chain && game.week >= FARM_WEEK) game.chain = 1;
  if (game.chain && game.farms.length < (game.chain > 1 ? game.factories.length : Math.floor(game.factories.length / 2)) && spawnFarm()) return;
  if (game.homes.length < work.length * 2.5) {
    const ref = work[Math.floor(random() * work.length)];
    spawnHome(ref ? ref.x : null, ref ? ref.y : null, 9);
  } else if (game.factories.length <= game.shops.length && game.factories.length < Math.round(5 * area)) {
    const a = nextCity(); if (!a || !spawnFactory(...a)) spawnFactory();
  } else if (game.shops.length < Math.round(6 * area)) {
    const noMall = !game.shops.some((s) => s.type === 'mall');
    const type = game.week >= 2 && noMall ? 'mall' : random() < 0.35 ? 'mall' : 'supermarket', a = nextCity();
    if (!a || !spawnShop(type, ...a)) spawnShop(type);
  } else {
    spawnHome();
  }
}

/** Progresso das metas do cenário (texto) e vitória. */
/** @param {number} s */
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * Progresso das metas. `met` = condições cumpridas agora; `done` = venceu
 * (com `hold`, elas precisam ficar cumpridas por alguns segundos seguidos).
 */
/** As metas em peças curtas, para o cartão do alto da tela. @returns {{ icon: string, text: string, ok: boolean }[]} */
/** Nas duas primeiras fases, só o essencial na tela. */
const EARLY = ['c_first', 'c_river'];
export function goalChips() {
  const g = game.goal, out = /** @type {{ icon: string, text: string, ok: boolean }[]} */ ([]);
  if (!g) return out;
  const add = (/** @type {string} */ icon, /** @type {number} */ now, /** @type {number | undefined} */ need) => { if (need) out.push({ icon, text: `${Math.min(now, need)}/${need}`, ok: now >= need }); };
  add('🛍️', game.sales, g.sales); add('🚛', game.goods, g.goods); add('🏠', population(), g.pop); add('🗺️', game.planned, g.planned);
  add('🌾', game.rawMoved, g.raw); add('🚚', game.depotGoods, g.fleet); add('📦', game.ordersDone, g.orders);
  if (arrivalsOf().length) { const l = linkedCount(); out.push({ icon: '🔗', text: `${l.now}/${l.total}`, ok: cityDone() }); }
  if (game.scenarioId && !EARLY.includes(game.scenarioId)) { const r = thrift(); if (r.max) out.push({ icon: '🛣️', text: r.ok ? `🛣️ ${r.now}/${r.max}` : `${r.now}/${r.max}`, ok: r.ok }); }
  if (g.minBusShare) out.push({ icon: '🚌', text: `${busShare()}/${g.minBusShare}%`, ok: busShare() >= g.minBusShare });
  if (g.maxCongestion < 100) out.push({ icon: '🚦', text: `${game.congestion}% < ${g.maxCongestion}%`, ok: game.congestion < g.maxCongestion });
  if (g.survive) out.push({ icon: '🛡️', text: `${clock(Math.min(game.time, g.survive))}/${clock(g.survive)}`, ok: game.time >= g.survive });
  if (g.timeLimit) out.push({ icon: '⌛', text: clock(Math.max(0, g.timeLimit - game.time)), ok: false });
  if (g.hold) out.push({ icon: '⏱️', text: `${Math.floor(game.goalHeld)}/${g.hold}s`, ok: game.goalHeld >= g.hold });
  return out;
}

export function goalStatus() {
  const g = game.goal;
  if (!g) return { done: false, met: false, text: '' };
  const pop = population();
  const bus = busShare();
  const parts = [];
  if (g.pop) parts.push(`População ${pop}/${g.pop}`);
  if (g.goods) parts.push(`Cargas ${game.goods}/${g.goods}`);
  if (g.sales) parts.push(`Vendas ${game.sales}/${g.sales}`);
  if (g.planned) parts.push(`Prédios na área certa ${game.planned}/${g.planned}`);
  if (g.raw) parts.push(`Matéria-prima ${game.rawMoved}/${g.raw}`);
  if (g.fleet) parts.push(`Cargas da frota ${game.depotGoods}/${g.fleet}`);
  if (g.orders) parts.push(`Pedidos ${game.ordersDone}/${g.orders}`);
  if (arrivalsOf().length) { const l = linkedCount(); parts.push(`Prédios ligados ${l.now}/${l.total}`); }
  if (g.minBusShare) parts.push(`Ônibus ${bus}%/${g.minBusShare}%`);
  if (g.maxCongestion < 100) parts.push(`Trânsito ${game.congestion}% (máx ${g.maxCongestion}%)`);
  if (g.survive) parts.push(`Aguente até ${clock(g.survive)} (${clock(game.time)})`);
  if (g.timeLimit) parts.push(`Prazo ${clock(Math.max(0, g.timeLimit - game.time))}`);
  const met = cityDone() && game.goods >= g.goods && game.sales >= g.sales && pop >= g.pop && game.congestion < g.maxCongestion
    && game.planned >= (g.planned || 0) && game.rawMoved >= (g.raw || 0) && game.depotGoods >= (g.fleet || 0) && game.ordersDone >= (g.orders || 0)
    && bus >= g.minBusShare && game.time >= (g.survive || 0);
  if (g.hold) parts.push(`Segure ${Math.floor(game.goalHeld)}/${g.hold}s`);
  return { done: met && game.goalHeld >= (g.hold || 0), met, text: parts.join(' • ') };
}

/** @param {number} dt */
function checkGoal(dt) {
  const g = game.goal;
  if (!g) return;
  const st = goalStatus();
  game.goalHeld = st.met ? game.goalHeld + dt : 0;
  if (goalStatus().done) {
    const list = stagesOf(game.scenarioId);
    if (game.stage < list.length - 1) { // fase longa: entrega o material e segue para a próxima etapa
      const done = list[game.stage++], next = list[game.stage];
      giveReward(done.reward);
      game.goal = stageGoal(next);
      game.goalHeld = 0;
      if (next.chain) game.chain = next.chain;
      emit('stage', { done, next });
      return;
    }
    game.running = false;
    game.over = true;
    emit('victory');
  } else if (g.timeLimit && game.time > g.timeLimit) {
    lose('O prazo da missão acabou antes de a cidade cumprir a meta.');
  }
}

/** @param {string} reason */
function lose(reason) {
  game.running = false;
  game.over = true;
  emit('gameover', reason);
}

/** Um passo da simulação. @param {number} dt */
export function step(dt) {
  if (!game.running || dt <= 0) return;
  game.time += dt;
  updateCity(dt);
  if (!game.running) return;
  updateVehicles(dt);
}
