// ui.js — tudo o que é HTML: barra de ferramentas, placar, inspetor, painel de
// estatísticas, menus e avisos.
import { arrivalsOf, cityDone } from './arrivals.js';
import { TOOLS, TOOL_BY_ID, MODES, MAPS, MAP_SIZES, SIZE_BY_ID, SCENARIOS, RESIDENTIAL_TIERS, ZONE_PALETTE, STOCK_LABEL, WEEK_DURATION } from './config.js';
import { game, infinite } from './state.js';
import { hasStock } from './roads.js';
import { newSeed, onYard } from './grid.js';
import { busShare, tripsPerMinute, expansionProgress, goalChips } from './sim.js';
import { cancelPendingStop } from './transit.js';
import { ui } from './render.js';
import { TECH_BY_ID, BRANCHES, TECHS, techStatus, techCost, research, RP_SHOP, shopCost, buyWithRp, BASE } from './tech.js';
import { MILESTONES, progress as milestoneProgress } from './milestones.js';
import { EVENT_BY_ID } from './events.js';
import { bestStars, starText, timeFor3 } from './stars.js';
import { view, worldToScreen, panBy } from './camera.js';
import { tutorial, steps } from './tutorial.js';
import { CAMPAIGN, CAMPAIGN_PHASES, SCENARIO_BY_ID, countLabel } from './config.js';
import { native } from './native.js';
import { locked, rescued, rescuesLeft, full, helpsLeft, PRICE, MAX_RESCUE } from './offers.js';
import { dailyId, ensureDaily, streak, month, missed, LEVELS } from './daily.js';
import { PRIZES, STEPS, prizeCount, looks, loadLooks, useLook } from './prizes.js';
import { roadRule } from './thrift.js';
import { WORLD, WORLD_BY_ID } from './world-cities.js';
import { outline } from './sc.js';
import { worldProgress, cityOpen, nextCityId, permanent, permStatus, buyPermanent, resetPermanent, STAR_COST, CITIES_FOR, PHASES_PER_CITY, isWorld } from './world.js';
import { phaseIndex, phaseUnlocked, campaignProgress, currentPhase, phaseTools } from './campaign.js';
import { endgameTarget, cityScore, hallOfFame } from './endgame.js';
import { nextXp, population } from './zones.js';
import { ZONE_KINDS } from './zoning.js';
import { orderLeft } from './orders.js';
import { MARKET, price, buy, upkeep, EARN, upgradeCost, upgradeBuilding, GAIN, gainOf, MAX_LVL, NEED, USE_LABEL, stageName } from './economy.js';
import { hour, rush } from './clock.js';
import { truckCap, exitOpen } from './vehicles.js';

/** @param {string} id */
export const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const ICONS = {
  road: '<path d="M4 19 8 5"/><path d="M16 5l4 14"/><path d="M12 8v2"/><path d="M12 14v2"/>',
  avenue: '<path d="M3 19 7 5"/><path d="M17 5l4 14"/><path d="M10 7v10"/><path d="M14 7v10"/>',
  bridge: '<path d="M2 16h20"/><path d="M4 16c2-5 14-5 16 0"/><path d="M6 16v4"/><path d="M18 16v4"/>',
  roundabout: '<circle cx="12" cy="12" r="5"/><path d="M12 2v5"/><path d="M12 17v5"/><path d="M2 12h5"/><path d="M17 12h5"/>',
  light: '<rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="7" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="17" r="1.5"/>',
  bus: '<rect x="3" y="4" width="18" height="13" rx="3"/><path d="M3 10h18"/><circle cx="7" cy="19" r="2"/><circle cx="17" cy="19" r="2"/>',
  motorway: '<path d="M3 17c4-8 14-8 18 0"/><path d="M7 17v3"/><path d="M17 17v3"/>',
  depot: '<path d="M2 6h11v10H2z"/><path d="M13 9h4l4 4v3h-8z"/><circle cx="6.5" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  zone: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><path d="M17 13v8"/><path d="M13 17h8"/>',
  erase: '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
  pan: '<path d="M18 11V6a2 2 0 0 0-4 0v1"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
};

// ---------- aviso rápido ----------
let toastTimer = 0;
/** Altura logo abaixo de um cartão visível, para um aviso não cobrir o outro. @param {string} id */
const below = (id) => { const r = $(id).getBoundingClientRect(); return r.height ? `${Math.round(r.bottom + 8)}px` : ''; };
/** @param {string} text */
export function toast(text) {
  const el = $('toastMsg');
  el.textContent = text;
  el.style.top = below('eventBanner') || below('scenarioBanner');
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 2800);
}

// ---------- ferramentas ----------
export function buildDock() {
  $('zoneBar').innerHTML = [...ZONE_KINDS, { id: '', name: 'Limpar', icon: '🧽', color: '#94a3b8' }].map((z) => `<button type="button" class="zone-btn" data-zone="${z.id}" style="--zc:${z.color}">${z.icon} ${z.name}</button>`).join('');
  $('zoneBar').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-zone]'));
    if (b) { ui.zoneBrush = /** @type {any} */ (b.dataset.zone || null); updateZoneBar(); }
  });
  $('dock').innerHTML = TOOLS.map((t) => `
    <button type="button" class="tool-btn${t.id === 'erase' ? ' delete-tool' : ''}${t.id === 'pan' ? ' pan-tool' : ''}" data-tool="${t.id}" title="${t.name} (${t.key})">
      <span class="tool-hotkey">${t.key}</span>
      ${t.stock ? `<span class="tool-badge" data-badge="${t.stock}"></span>` : ''}
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONS[/** @type {keyof typeof ICONS} */ (t.id)]}</svg>
      <span class="tool-name">${t.name}</span>
    </button>`).join('');
  $('dock').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-tool]'));
    if (!b) return;
    const id = /** @type {string} */ (b.dataset.tool);
    // tocar de novo na ferramenta ativa a desmarca: o arrasto passa a mover o mapa
    if (id === ui.tool && id !== 'pan') {
      selectTool('pan');
      toast('Ferramenta desmarcada: arraste para mover o mapa');
    } else selectTool(id);
  });
}

function updateZoneBar() {
  $('zoneBar').classList.toggle('hidden', ui.tool !== 'zone');
  document.body.classList.toggle('zoning', ui.tool === 'zone');
  $('toolHint').classList.toggle('hidden', ui.tool === 'zone');
  for (const b of document.querySelectorAll('.zone-btn')) b.classList.toggle('on', (/** @type {HTMLElement} */ (b).dataset.zone || null) === ui.zoneBrush);
}
/** Ferramentas que não servem nesta partida somem da barra. @param {string} id */
const toolUseless = (id) => {
  const sc = game.mode === 'scenarios' ? SCENARIO_BY_ID[game.scenarioId] : null;
  if (!sc) return false;
  return id === 'zone' ? !sc.grow : id === 'depot' ? !sc.stages && !game.depots.length && !(game.inventory.depot > 0) : false;
};
/** A ferramenta está liberada nesta partida? (Demolir e Mover sempre.) @param {string} id */
export const toolOpen = (id) => !game.tools || id === 'erase' || id === 'pan' || game.tools.includes(id);

let hintTimer = 0;
export function selectTool(id) {
  if (!TOOL_BY_ID[id] || toolUseless(id)) return;
  if (!toolOpen(id)) {
    toast(`🔒 ${TOOL_BY_ID[id].name} é liberada mais adiante na campanha.`);
    return;
  }
  ui.tool = id;
  ui.motorwayStart = null;
  cancelPendingStop();
  document.querySelectorAll('.tool-btn').forEach((b) => b.classList.toggle('active', /** @type {HTMLElement} */ (b).dataset.tool === id));
  $('toolHint').textContent = TOOL_BY_ID[id].hint;
  $('toolHint').classList.remove('quiet'); // no celular a dica some depois de lida
  clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => $('toolHint').classList.add('quiet'), 5000);
  ui.zoneFrom = null;
  updateZoneBar();
  const btn = document.querySelector(`.tool-btn[data-tool="${id}"]`);
  if (btn) btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function updateInventory() {
  for (const el of document.querySelectorAll('[data-badge]')) {
    const k = /** @type {import('./config.js').StockKey} */ (/** @type {HTMLElement} */ (el).dataset.badge);
    el.textContent = infinite() ? '∞' : String(game.inventory[k] ?? 0);
    // Avenida sem estoque ainda serve para mudar o sentido das avenidas que já existem
    const usable = hasStock(k) || (k === 'avenue' && [...game.edges.values()].some((e) => e.isAvenue)) || (k === 'motorway' && game.motorways.length > 0);
    el.closest('.tool-btn')?.classList.toggle('disabled', !usable);
  }
  for (const b of document.querySelectorAll('.tool-btn')) {
    b.classList.toggle('hidden', toolUseless(/** @type {string} */ (/** @type {HTMLElement} */ (b).dataset.tool)) || !toolOpen(/** @type {string} */ (/** @type {HTMLElement} */ (b).dataset.tool)));
  }
}

// ---------- placar ----------
/** Número curto para o placar: 1500 → 1,5k; 12400 → 12k. @param {number} n */
export function short(n) {
  if (n < 1000) return String(n);
  if (n < 10000) return `${(Math.floor(n / 100) / 10).toLocaleString('pt-BR')}k`;
  if (n < 1e6) return `${Math.floor(n / 1000)}k`;
  return `${(Math.floor(n / 1e5) / 10).toLocaleString('pt-BR')}M`;
}
/** Balanço em linhas. @param {NonNullable<typeof game.report>} l @param {number} keep manutenção */
const ledgerHtml = (l, keep, title = '') => {
  const line = (/** @type {string} */ name, /** @type {number} */ n) => `<div><span>${name}</span><b class="${n < 0 ? 'bad' : ''}">${n < 0 ? '−' : '+'}$ ${short(Math.abs(Math.round(n)))}</b></div>`;
  const total = l.sales + l.freight + l.orders + l.tax - keep;
  return `${title ? `<strong>${title}</strong>` : ''}${line('🛍️ Vendas', l.sales)}${line('🚛 Fretes', l.freight)}${l.orders ? line('📦 Pedidos', l.orders) : ''}${line('🏠 Impostos', l.tax)}${line('🔧 Manutenção', -keep)}<div class="sum"><span>${total < 0 ? 'Prejuízo' : 'Lucro'}</span><b class="${total < 0 ? 'bad' : ''}">$ ${short(Math.round(total))}</b></div>`;
};
export function renderMoney() {
  $('moneyNow').textContent = `$ ${short(Math.floor(game.money))}`;
  $('ledgerBox').innerHTML = ledgerHtml({ ...game.ledger, tax: Math.round(population() * EARN.tax) }, upkeep(), 'Previsão desta semana');
  $('marketGrid').innerHTML = MARKET.map((it) => {
    const cost = price(it.k), ok = game.money >= cost && toolOpen(it.k);
    return `<button type="button" class="rp-item-buy" data-market="${it.k}" ${ok ? '' : 'disabled'}><span>${it.icon} +${it.qty} ${it.name}</span><b>$ ${short(cost)}</b></button>`;
  }).join('');
}
export function openMoney() {
  if (!game.economy) return;
  renderMoney();
  modal('moneyModal', true);
}
export function bindMoney() {
  $('moneyItem').addEventListener('click', openMoney);
  $('btnMoneyClose').addEventListener('click', () => modal('moneyModal', false));
  $('moneyModal').addEventListener('click', (e) => {
    if (e.target === $('moneyModal')) { modal('moneyModal', false); return; }
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-market]'));
    if (b && buy(/** @type {string} */ (b.dataset.market))) renderMoney();
  });
  $('btnUpgrade').addEventListener('click', () => {
    if (!inspected) return;
    if (upgradeBuilding(/** @type {any} */ (inspected.kind), inspected.ref)) { toast(`⭐ Ampliado: agora é ${stageName(/** @type {any} */ (inspected.kind), inspected.ref)}!`); updateHud(); updateInspector(); } else toast('O caixa ainda não dá para essa ampliação.');
  });
}
/** Botão de ampliar no cartão do prédio (fixo, para o toque não se perder quando o texto atualiza). */
function updateUpgrade() {
  const btn = $('btnUpgrade'), kind = inspected ? inspected.kind : '', can = game.economy && kind in GAIN;
  btn.classList.toggle('hidden', !can);
  if (!can || !inspected) return;
  const r = inspected.ref, top = r.lvl >= MAX_LVL, cost = upgradeCost(/** @type {any} */ (kind), r);
  const text = top ? '⭐⭐ Tamanho máximo' : `⬆️ Ampliar por $ ${cost} · ${gainOf(/** @type {any} */ (kind), r)}`;
  if (btn.textContent !== text) btn.textContent = text;
  btn.classList.toggle('off', top || game.money < cost);
}

export function updateHud() {
  $('popVal').textContent = short(population());
  $('goodsVal').textContent = short(game.goods);
  $('salesVal').textContent = short(game.sales);
  $('weekVal').textContent = String(game.week);
  $('moneyItem').classList.toggle('hidden', !game.economy);
  document.body.classList.toggle('has-money', game.economy);
  $('moneyVal').textContent = short(Math.floor(game.money));
  $('rpVal').textContent = infinite() ? '∞' : short(game.rp);
  const help = !tutorial.active && game.scenarioId !== 'c_first' && helpsLeft() > 0;
  $('btnHelp').classList.toggle('hidden', !help);
  $('btnHelp').classList.toggle('low', help && game.inventory.road < 5);
  updateEventBanner();
  updateTutorial();
  const canBuy = TECHS.some((t) => techStatus(t.id) === 'ok');
  $('rpDot').classList.toggle('hidden', !canBuy || infinite());
  if (!permView && !$('techModal').classList.contains('hidden')) renderTech();
  const scen = game.mode === 'scenarios';
  $('expansionWidget').style.display = scen ? 'none' : '';
  $('expansionFill').style.width = `${Math.round(expansionProgress() * 100)}%`;
  const prog = Math.min(1, game.weekTimer / WEEK_DURATION);
  const busy = rush();
  $('dayLabel').textContent = `${String(Math.floor(hour())).padStart(2, '0')}h`;
  $('dayLabel').parentElement?.classList.toggle('rush', Boolean(busy));
  $('weekRing').style.strokeDashoffset = String(97.4 * (1 - prog));
  const h = `${Math.floor(hour())}h`;
  $('rushChip').className = `rush-chip${busy ? '' : ' calm'}`;
  $('rushChip').textContent = busy ? `🚗 Rush da ${busy === 'manha' ? 'manhã' : 'tarde'} · ${h}` : `${hour() >= 6 && hour() < 18 ? '☀️' : '🌙'} ${h}`;
  $('scenarioBanner').classList.toggle('hidden', !scen);
  document.body.classList.toggle('mission', scen); // a meta já mostra cargas e vendas
  document.body.classList.toggle('early', Boolean(scen && game.campaign && phaseIndex(game.scenarioId || '') < 2 && phaseIndex(game.scenarioId || '') >= 0));
  if (scen) {
    const sc = SCENARIO_BY_ID[game.scenarioId];
    $('scenarioTitle').textContent = sc ? plain(sc.name) + (sc.stages ? ` · etapa ${game.stage + 1}/${sc.stages.length}` : '') : '';
    const chips = goalChips().map((q) => `<span class="goal-chip${q.ok ? ' ok' : ''}">${q.ok ? '✅' : q.icon} ${q.text}</span>`).join('');
    if ($('scenarioProgress').innerHTML !== chips) $('scenarioProgress').innerHTML = chips;
  }
  updateHurry();
}

/** Tudo ligado e ninguém mais para chegar: só falta o contador. Aí o 3x aparece também no celular. */
export const hurry = { told: false };
function updateHurry() {
  const only = game.mode === 'scenarios' && game.running && arrivalsOf().length > 0 && cityDone();
  document.body.classList.toggle('hurry', only);
  if (only && !hurry.told) { hurry.told = true; toast('✅ Cidade completa! Toque em 3x para terminar mais rápido.'); }
}

export function updateSpeed() {
  document.querySelectorAll('.speed-btn').forEach((b) => b.classList.toggle('active', Number(/** @type {HTMLElement} */ (b).dataset.speed) === game.speed));
}

// ---------- inspetor ----------
/** @type {{ kind: string, ref: any } | null} */
export let inspected = null;
export const follow = { on: false };

/** Acha o que está sob o ponto do mundo. @param {number} wx @param {number} wy */
export function pick(wx, wy) {
  const near = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r) => Math.hypot(x - wx, y - wy) < r;
  for (const t of game.trucks) if (!t.lot && t.state !== 'IDLE' && near(t.x, t.y, 0.55)) return { kind: 'truck', ref: t };
  for (const b of game.buses) if (near(b.x, b.y, 0.55)) return { kind: 'bus', ref: b };
  for (const c of game.cars) if (!c.lot && c.state !== 'IDLE' && near(c.x, c.y, 0.45)) return { kind: 'car', ref: c };
  for (const f of game.factories) if (near(f.x + 0.5, f.y + 0.5, 1) || (f.deep && onYard(f, wx, wy, 1.5, 0.5))) return { kind: 'factory', ref: f };
  for (const f of game.farms) if (near(f.x + 0.5, f.y + 0.5, 1) || (f.deep && onYard(f, wx, wy, 1.5, 0.5))) return { kind: 'farm', ref: f };
  for (const d of game.depots) if (near(d.x + 0.5, d.y + 0.5, 1) || (d.deep && onYard(d, wx, wy, 1.5, 0.5))) return { kind: 'depot', ref: d };
  for (const s of game.shops) if (near(s.x + 0.5, s.y + 0.5, 1.05) || (s.deep && onYard(s, wx, wy, 1.5, 0.5))) return { kind: 'shop', ref: s };
  for (const h of game.homes) if (near(h.x + 0.5, h.y + 0.5, 0.55)) return { kind: 'home', ref: h };
  return null;
}

/** @param {{ kind: string, ref: any }} ent */
export function openInspector(ent) {
  inspected = ent;
  ui.selected = ent.ref;
  follow.on = false;
  const r = ent.ref;
  // cada título só é montado para o seu tipo: casa e caminhão não têm estágio
  const titles = {
    truck: () => [`${r.role === 'depot' ? 'Caminhão da frota' : r.role === 'farm' ? 'Caminhão da fazenda' : 'Caminhão'} · ${r.factory?.id}`, r.role === 'depot' ? '#2563eb' : r.role === 'farm' ? '#65a30d' : '#ea580c'],
    farm: () => [`${stageName('farm', r)} ${r.id}`, '#84cc16'],
    depot: () => [`${stageName('depot', r)} ${r.id}`, '#2563eb'],
    bus: () => [`Ônibus da linha ${r.line?.id}`, r.line?.color],
    car: () => [`Carro de ${r.home?.id}`, r.purpose === 'WORK' ? '#f59e0b' : '#38bdf8'],
    factory: () => [`${stageName('factory', r)} ${r.id}`, ZONE_PALETTE.industrial.main],
    shop: () => [`${stageName('shop', r)} ${r.id}`, r.type === 'mall' ? ZONE_PALETTE.mall.main : ZONE_PALETTE.supermarket.main],
    home: () => [`Residência ${r.id}`, ZONE_PALETTE.residential.main],
  };
  const [title, color] = titles[/** @type {keyof typeof titles} */ (ent.kind)]();
  $('inspTitle').textContent = title;
  $('inspDot').style.background = color;
  const moving = ['car', 'truck', 'bus'].includes(ent.kind);
  $('btnFollow').style.display = moving ? '' : 'none';
  $('btnFollow').classList.remove('following');
  $('btnFollow').textContent = 'Seguir veículo';
  $('inspectorCard').classList.remove('hidden');
  updateInspector();
  const top = $('inspectorCard').getBoundingClientRect().top; // no celular o painel sobe de baixo: o prédio não pode ficar escondido atrás dele
  if (view.w < 700 && top > 0 && !moving) { const at = worldToScreen(r.x + 0.5, r.y + 1.6); if (at.y > top - 12) panBy(0, top - 12 - at.y); }
}

export function closeInspector() {
  inspected = null;
  ui.selected = null;
  follow.on = false;
  $('inspectorCard').classList.add('hidden');
  $('btnUpgrade').classList.add('hidden');
}

/** @param {string} label @param {string} value */
const row = (label, value) => `<div class="inspector-row"><span class="inspector-lbl">${label}</span><span class="inspector-val">${value}</span></div>`;

/** Barra de crescimento do prédio. @param {import('./economy.js').Kind} kind @param {any} b */
function growth(kind, b) {
  const top = b.lvl >= MAX_LVL, from = b.lvl ? NEED[kind][b.lvl - 1] : 0, to = NEED[kind][b.lvl], pct = top ? 100 : Math.max(0, Math.min(100, Math.round(((b.use - from) / (to - from)) * 100)));
  return `<div class="xp-bar-wrap"><div class="xp-head"><span>ESTÁGIO ${b.lvl + 1} DE ${MAX_LVL + 1}</span><span>${top ? 'MÁXIMO' : `${b.use}/${to} ${USE_LABEL[kind]} → ${stageName(kind, b, b.lvl + 1)}`}</span></div><div class="xp-bar-track"><div class="xp-bar-fill" style="width:${pct}%"></div></div></div>`;
}

export function updateInspector() {
  updateUpgrade();
  if (!inspected) return;
  const r = inspected.ref;
  let html = '';
  if (inspected.kind === 'home') {
    const cfg = RESIDENTIAL_TIERS[r.tier - 1];
    const prevXp = r.tier > 1 ? nextXp(r.tier - 1) : 0;
    const goal = r.tier >= 4 ? 0 : nextXp(r.tier);
    const pct = r.tier >= 4 ? 100 : Math.max(0, Math.min(100, Math.round(((r.xp - prevXp) / (goal - prevXp)) * 100)));
    html = row('Tipo', `${cfg.title} (nível ${r.tier})`) + row('Moradores e frota', `${cfg.pop} hab • ${cfg.maxCars} carros`)
      + `<div class="xp-bar-wrap"><div class="xp-head"><span>EVOLUÇÃO</span><span>${r.tier >= 4 ? 'MÁXIMO' : `${r.xp}/${goal} viagens`}</span></div><div class="xp-bar-track"><div class="xp-bar-fill" style="width:${pct}%"></div></div></div>`;
  } else if (inspected.kind === 'factory') {
    html = row('Trabalhando agora', String(r.workers)) + row('Cargas prontas', `${r.goods} / ${r.maxGoods}`)
      + (game.chain ? row('Matéria-prima', `${Math.ceil(r.raw)} / ${BASE.rawCap}${r.raw <= 0 && game.chain > 1 ? ' <b class="bad">parada!</b>' : ''}`) : '')
      + row('Caminhão', r.truck ? r.truck.status : '—');
  } else if (inspected.kind === 'farm') {
    html = row('Colheita pronta', `${r.goods} / ${r.maxGoods}`) + row(r.truck2 ? 'Caminhão 1' : 'Caminhão', r.truck.status) + (r.truck2 ? row('Caminhão 2', r.truck2.status) : '');
  } else if (inspected.kind === 'depot') {
    html = r.trucks.map((/** @type {any} */ t, /** @type {number} */ i) => row(`Caminhão ${i + 1}`, t.status)).join('') + row('Cargas levadas pela frota', String(game.depotGoods)) + (game.economy ? row('Frete da frota', `$ ${EARN.haul} por caixa`) : '');
  } else if (inspected.kind === 'shop') {
    html = row('Estoque na loja', `${r.goods} / ${r.maxGoods}`) + row('Clientes na fila', `${r.queue} / ${r.maxQueue}`)
      + (orderLeft(r) && game.order ? row('Pedido', `${game.order.got} / ${game.order.need} em ${Math.ceil(game.order.left)} s`) : '')
      + (r.alert > 0 ? row('Situação', `<b class="bad">${r.goods === 0 ? 'sem mercadoria!' : 'fila crescendo!'}</b>`) : '');
  } else if (inspected.kind === 'truck') {
    html = row('Carga', `${r.cargo} / ${truckCap(r)}${r.hay && r.cargo ? ' 🌾' : ''}`) + row('Situação', r.status);
  } else if (inspected.kind === 'car') {
    html = row('Motivo', r.purpose === 'WORK' ? 'Trabalho (fábrica)' : 'Compras (comércio)') + row('Situação', r.status)
      + (r.state === 'WORKING' ? row('Fim do turno em', `${Math.ceil(r.wait)} s`) : '');
  } else if (inspected.kind === 'bus') {
    html = row('Lotação', `${r.passengers.length} / ${r.capacity}`) + row('Situação', r.status);
  }
  if (inspected.kind in NEED) html += growth(/** @type {any} */ (inspected.kind), r);
  if (!exitOpen(r)) html += row('Portão de saída', 'fechado: não há terra livre na frente');
  if (inspected.ref.state === 'IDLE' && ['car', 'truck'].includes(inspected.kind)) closeInspector();
  else $('inspectorBody').innerHTML = html;
}

// ---------- estatísticas ----------
/** @type {number[]} */
const spark = Array(20).fill(0);
let sparkTimer = 0;
/** @param {number} dt */
export function updateStats(dt) {
  sparkTimer += dt;
  if (sparkTimer < 3) return;
  sparkTimer = 0;
  const tpm = tripsPerMinute();
  spark.push(tpm);
  spark.shift();
  if ($('statsDrawer').classList.contains('hidden')) return;
  const ep = $('endgameProgress');
  if (game.mode === 'career') {
    const target = endgameTarget();
    const pop = population();
    const hall = hallOfFame()[game.size];
    ep.innerHTML = game.endgameDone
      ? `🏙️ <b>Megalópole alcançada!</b> Pontuação atual ${cityScore().toLocaleString('pt-BR')}`
      : `<div class="ep-head"><span>RUMO À MEGALÓPOLE</span><span>${pop}/${target} hab</span></div><div class="ep-track"><div style="width:${Math.min(100, (pop / target) * 100)}%"></div></div>${hall ? `<div class="ep-hall">Recorde neste mapa: ${hall.score.toLocaleString('pt-BR')} (semana ${hall.week})</div>` : ''}`;
    ep.classList.remove('hidden');
  } else ep.classList.add('hidden');
  const avg = game.homes.length ? (game.homes.reduce((s, h) => s + h.tier, 0) / game.homes.length).toFixed(1) : '1.0';
  $('kpiDensity').textContent = `Nível ${avg}`;
  $('kpiTrips').textContent = String(tpm);
  $('kpiBus').textContent = `${busShare()}%`;
  $('kpiJam').textContent = `${game.congestion}%`;
  const max = Math.max(5, ...spark);
  $('sparkMax').textContent = `Pico: ${max}/min`;
  $('sparkLine').setAttribute('points', spark.map((v, i) => `${((i / (spark.length - 1)) * 260).toFixed(1)},${(44 - (v / max) * 38).toFixed(1)}`).join(' '));
}

// ---------- menu inicial ----------
export const menu = { level: '', /** dia perdido escolhido no calendário (0: hoje) */ day: 0, phase: currentPhase(), mode: bestStars().vertical_city || Object.keys(bestStars()).some((k) => k.startsWith('w_')) ? 'world' : 'campaign', city: nextCityId() || 'w_blumenau', map: 'valley', scenario: 'supply_chain', size: 'medium', seed: newSeed() };

/** @param {string} id @param {{id:string,name:string,desc:string}[]} items @param {string} key */
function cards(id, items, key) {
  const grid = $(id);
  grid.innerHTML = items.map((it) => `<button type="button" class="select-card" data-${key}="${it.id}"><div class="select-card-title">${it.name}</div><div class="select-card-desc">${it.desc}</div></button>`).join('');
  grid.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('.select-card'));
    if (!b) return;
    /** @type {any} */ (menu)[key] = b.dataset[key];
    refreshMenu();
  });
}

export function buildMenu() {
  cards('modeGrid', MODES, 'mode');
  cards('mapGrid', MAPS, 'map');
  cards('sizeGrid', MAP_SIZES, 'size');
  const input = /** @type {HTMLInputElement} */ ($('seedInput'));
  input.addEventListener('change', () => {
    const n = Math.floor(Number(input.value));
    menu.seed = n >= 1 && n <= 99999 ? n : newSeed();
    input.value = String(menu.seed);
  });
  $('btnReseed').addEventListener('click', () => { menu.seed = newSeed(); input.value = String(menu.seed); });
  cards('scenarioGrid', SCENARIOS.filter((s) => !s.hidden), 'scenario');
  $('campaignActs').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-phase]'));
    if (!b || b.classList.contains('locked')) return;
    menu.phase = /** @type {string} */ (b.dataset.phase);
    refreshMenu();
  });
  $('dailyInfo').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('button'));
    if (b?.dataset.level !== undefined) menu.level = b.dataset.level; else if (b?.dataset.day !== undefined) menu.day = Number(b.dataset.day); else if (!b?.dataset.prize || !useLook(b.dataset.prize)) return;
    const same = b.dataset.day !== undefined ? `[data-day="${b.dataset.day}"], #btnStart` : b.dataset.prize ? `[data-prize="${b.dataset.prize}"]` : `[data-level="${b.dataset.level}"]`;
    refreshMenu();
    /** @type {HTMLElement | null} */ ($('dailyInfo').querySelector(same))?.focus({ preventScroll: true });
  });
  loadLooks();
  $('worldMap').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-city]'));
    if (b) { menu.city = b.dataset.city || menu.city; refreshMenu(); }
  });
  refreshMenu();
}

export function refreshMenu() {
  for (const [grid, key] of [['modeGrid', 'mode'], ['mapGrid', 'map'], ['sizeGrid', 'size'], ['scenarioGrid', 'scenario']]) {
    $(grid).querySelectorAll('.select-card').forEach((c) => c.classList.toggle('selected', /** @type {HTMLElement} */ (c).dataset[key] === /** @type {any} */ (menu)[key]));
  }
  $('modeGrid').querySelectorAll('.select-card').forEach((c) => c.classList.toggle('shut', locked(/** @type {HTMLElement} */ (c).dataset.mode || '')));
  const best = bestStars();
  $('scenarioGrid').querySelectorAll('.select-card').forEach((c) => {
    const id = /** @type {string} */ (/** @type {HTMLElement} */ (c).dataset.scenario);
    let st = c.querySelector('.card-stars');
    if (!st) {
      st = document.createElement('div');
      st.className = 'card-stars';
      c.appendChild(st);
    }
    const b = best[id];
    st.textContent = b ? `${starText(b.stars)}  ·  recorde ${Math.floor(b.time / 60)}min${String(b.time % 60).padStart(2, '0')}` : '☆☆☆  ·  ainda não vencido';
    st.classList.toggle('won', Boolean(b));
  });
  $('modeDesc').textContent = MODES.find((m) => m.id === menu.mode)?.desc || '';
  const scen = menu.mode === 'scenarios';
  const camp = menu.mode === 'campaign';
  $('campaignSection').classList.toggle('hidden', !camp);
  if (camp) renderCampaign(best);
  const daily = menu.mode === 'daily';
  $('dailySection').classList.toggle('hidden', !daily);
  if (daily) renderDaily(best);
  const world = menu.mode === 'world';
  $('worldSection').classList.toggle('hidden', !world);
  if (world) renderWorld(best);
  $('btnStart').textContent = world ? `${best[menu.city] ? 'Jogar de novo:' : 'Conquistar'} ${WORLD_BY_ID[menu.city].name}` : camp ? (document.body.classList.contains('newcomer') ? '▶ Jogar' : `Jogar fase ${phaseIndex(menu.phase) + 1}`) : daily ? 'Jogar o desafio de hoje' : scen ? 'Jogar desafio' : 'Nova cidade';
  if (daily && menu.day) { const id = dailyId(missed(menu.day) || new Date(), menu.level); $('btnStart').textContent = !rescued(id) && rescuesLeft(id) <= 0 ? 'Acabaram as recuperações do mês' : full() || rescued(id) ? `Jogar o dia ${menu.day}` : `▶ Ver anúncio e jogar o dia ${menu.day}`; }
  if (locked(menu.mode)) $('btnStart').textContent = `🔓 Jogo completo · ${PRICE}`;
  $('mapSection').classList.toggle('hidden', scen || camp || world || daily);
  $('btnStart').classList.toggle('disabled', world && !cityOpen(menu.city, best));
  $('seedRow').classList.toggle('hidden', menu.map !== 'random');
  for (const id of ['sizeGrid', 'sizeLabel']) $(id).classList.toggle('hidden', menu.map === 'sc'); // Santa Catarina tem tamanho próprio
  /** @type {HTMLInputElement} */ ($('seedInput')).value = String(menu.seed);
  $('scenarioSection').classList.toggle('hidden', !scen);
}

/** @param {string} id @param {boolean} show */
export const modal = (id, show) => $(id).classList.toggle('hidden', !show);

/** Resumo de população, cargas e vendas. @param {string} id */
export function summary(id) {
  $(id).innerHTML = [[population(), 'População'], [game.goods, 'Cargas'], [game.sales, 'Vendas']]
    .map(([n, l]) => `<div class="summary-box"><div class="summary-num">${n}</div><div class="summary-lbl">${l}</div></div>`).join('');
}

/** @param {{ road: number, extra: string, qty: number }[]} pkgs @param {(p: any) => void} choose */
export function showWeek(pkgs, choose) {
  $('weekDone').textContent = String(game.week);
  $('weekLedger').classList.toggle('hidden', !game.economy || !game.report);
  if (game.report) $('weekLedger').innerHTML = ledgerHtml(game.report, game.report.upkeep, 'Balanço da semana');
  const box = $('weekChoices');
  box.innerHTML = '';
  for (const p of pkgs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'upgrade-card';
    b.innerHTML = `<div class="upgrade-items-row">
        <div class="upgrade-item-pill"><span class="upgrade-qty">+${p.road}</span><span class="upgrade-name">Asfaltos</span></div>
        <div class="upgrade-sep"></div>
        <div class="upgrade-item-pill"><span class="upgrade-qty">+${p.qty}</span><span class="upgrade-name">${STOCK_LABEL[/** @type {keyof typeof STOCK_LABEL} */ (p.extra)]}</span></div>
      </div><span class="upgrade-pick">Escolher pacote</span>`;
    b.addEventListener('click', () => choose(p));
    box.appendChild(b);
  }
  modal('weekModal', true);
}

/** Altura ocupada pelas barras (para o mapa caber no espaço livre). */
export function insets() {
  const top = $('topHud').getBoundingClientRect().bottom;
  const dock = $('dockWrap').getBoundingClientRect();
  return { top: Math.max(0, top + 4), bottom: Math.max(0, window.innerHeight - dock.top + 4) };
}

// ---------- árvore tecnológica ----------
let techSig = '';
/** Mostrando a árvore permanente do Mundo (estrelas) em vez da pesquisa da cidade? */
let permView = false;
let techTab = BRANCHES[0].id; // no celular aparece um ramo por vez

/** Botão ou aviso de uma melhoria. @param {import('./tech.js').Tech} t @param {string[]} perm */
function techButton(t, perm) {
  const st = permView ? permStatus(t.id) : techStatus(t.id);
  if (st === 'owned') return `<span class="tech-done">${permView || perm.includes(t.id) ? '★ Permanente' : '✓ Pesquisado'}</span>`;
  if (st === 'locked') return `<span class="tech-lock">🔒 Requer ${TECH_BY_ID[t.req || '']?.name}</span>`;
  if (st === 'cities') {
    const pr = worldProgress(), n = CITIES_FOR[t.tier - 1] - pr.reach, f = n * PHASES_PER_CITY - (pr.phases % PHASES_PER_CITY);
    return `<span class="tech-lock">🔒 Vença mais ${n} ${n === 1 ? 'cidade' : 'cidades'} ou ${f} ${f === 1 ? 'fase' : 'fases'} da Campanha</span>`;
  }
  const price = permView ? `★ ${STAR_COST[t.tier - 1]}` : `🔬 ${techCost(t) || 'Grátis'}`;
  return `<button type="button" class="tech-buy" data-tech="${t.id}" ${st === 'ok' ? '' : 'disabled'}>${price}</button>`;
}

export function renderTech() {
  const pr = worldProgress(), perm = isWorld(game.scenarioId) || permView ? permanent() : [];
  const sig = permView ? `mundo|${perm.join()}|${pr.free}|${pr.reach}|${techTab}` : `${techTab}|${game.rp}|${game.tech.join()}|${infinite()}|${game.milestones.join()}|${Math.floor(game.time / 3)}|${JSON.stringify(game.inventory)}`;
  if (sig === techSig) return;
  techSig = sig;
  $('techTitle').textContent = permView ? 'Árvore permanente' : 'Árvore tecnológica';
  $('techSub').textContent = permView
    ? 'Cada estrela do Mundo e da Campanha vale um ponto. O que você abrir aqui vale em todas as cidades do Mundo, até nas já começadas. A Campanha e o Desafio do dia são sem ajuda.'
    : 'Viagens, cargas entregues e bairros que evoluem geram pontos de pesquisa. Cada tecnologia libera a próxima do ramo.';
  $('techCoin').textContent = permView ? '★' : '🔬';
  $('techRp').textContent = permView ? String(pr.free) : infinite() ? '∞' : String(game.rp);
  $('btnTechClose').textContent = permView ? 'Voltar ao mapa' : 'Voltar à cidade';
  $('btnPermReset').classList.toggle('hidden', !permView || !perm.length);
  $('milestoneSection').classList.toggle('hidden', permView);
  const status = (/** @type {string} */ id) => (permView ? permStatus(id) : techStatus(id));
  $('techTabs').innerHTML = BRANCHES.map((br) => {
    const ts = TECHS.filter((t) => t.branch === br.id);
    return `<button type="button" class="tech-tab${br.id === techTab ? ' active' : ''}" data-branch="${br.id}" style="--branch:${br.color}" aria-label="${br.name}"><span>${br.icon}</span><small>${ts.filter((t) => status(t.id) === 'owned').length}/${ts.length}</small>${ts.some((t) => status(t.id) === 'ok') ? '<i></i>' : ''}</button>`;
  }).join('');
  $('techTree').innerHTML = BRANCHES.map((br) => `
    <div class="tech-branch${br.id === techTab ? ' on' : ''}" style="--branch:${br.color}">
      <div class="tech-branch-head"><span>${br.icon}</span>${br.name}</div>
      ${TECHS.filter((t) => t.branch === br.id).map((t) => `<div class="tech-node ${status(t.id) === 'cities' ? 'locked' : status(t.id)}"><div class="tech-tier">Nível ${t.tier}</div><div class="tech-name">${t.name}</div><div class="tech-desc">${t.desc}</div>${techButton(t, perm)}</div>`).join('')}
    </div>`).join('');
  if (permView) { $('rpShopSection').classList.add('hidden'); return; }
  $('rpShopSection').classList.toggle('hidden', infinite());
  $('rpShop').innerHTML = RP_SHOP.map((it) => {
    const cost = shopCost(it.k);
    return `<button type="button" class="rp-item-buy" data-rpbuy="${it.k}" ${game.rp >= cost ? '' : 'disabled'}>
      <span class="rp-icon">${it.icon}</span><span class="rp-what">+${it.qty} ${it.name}</span>
      <span class="rp-have">tem ${game.inventory[it.k]}</span><span class="rp-cost">🔬 ${cost}</span></button>`;
  }).join('');
  const scen = game.mode === 'scenarios';
  $('milestoneGrid').innerHTML = scen ? '<p class="slot-hint">Marcos valem na carreira e no criativo.</p>' : MILESTONES.map((m) => {
    const done = game.milestones.includes(m.id);
    const pct = Math.round(milestoneProgress(m) * 100);
    return `<div class="milestone${done ? ' done' : ''}"><span class="ms-icon">${m.icon}</span><div class="ms-body"><div class="ms-name">${m.name}</div>
      <div class="ms-bar"><div style="width:${done ? 100 : pct}%"></div></div><div class="ms-meta">${done ? '✓ conquistado' : `${Math.floor(m.value())}/${m.target}`} · 🔬 ${m.rp}</div></div></div>`;
  }).join('');
}

/** @param {boolean} [world] a árvore permanente, em vez da pesquisa da cidade */
export function openTech(world = false) {
  permView = world;
  techSig = '';
  renderTech();
  modal('techModal', true);
}

export function bindTech() {
  $('techTree').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-tech]'));
    const id = b?.dataset.tech;
    if (!id) return;
    if (permView) { if (buyPermanent(id)) { toast(`★ ${TECH_BY_ID[id].name} é sua para sempre!`); renderTech(); refreshMenu(); } } else if (research(id)) renderTech();
  });
  $('techTabs').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-branch]'));
    if (b) { techTab = b.dataset.branch || techTab; renderTech(); }
  });
  $('btnPermTree').addEventListener('click', () => openTech(true));
  $('btnPermReset').addEventListener('click', () => { resetPermanent(); renderTech(); refreshMenu(); });
  $('rpShop').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-rpbuy]'));
    if (b && buyWithRp(/** @type {import('./config.js').StockKey} */ (b.dataset.rpbuy))) renderTech();
  });
  $('rpItem').addEventListener('click', () => openTech());
  $('btnTechClose').addEventListener('click', () => modal('techModal', false));
  $('techModal').addEventListener('click', (e) => { if (e.target === $('techModal')) modal('techModal', false); });
}

// ---------- cidades salvas ----------
const MODE_NAME = Object.fromEntries(MODES.map((m) => [m.id, m.name]));

/** @param {number} t */
function ago(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'agora há pouco';
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return new Date(t).toLocaleDateString('pt-BR');
}

/** @param {string} s */
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] || c);

/**
 * @param {import('./slots.js').SlotMeta[]} list @param {string | null} currentId @param {number} max
 */
export function renderSlots(list, currentId, max) {
  $('slotCount').textContent = list.length ? `(${list.length}/${max})` : '';
  $('slotList').innerHTML = list.length ? list.map((s) => `
    <div class="slot-card${s.id === currentId ? ' current' : ''}" data-slot="${esc(String(s.id))}">
      <div class="slot-thumb">${s.thumb && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s.thumb) ? `<img src="${s.thumb}" alt="">` : '🏙️'}</div>
      <div class="slot-info">
        <div class="slot-name">${esc(s.name)}${s.id === currentId ? ' <span class="slot-tag">aberta</span>' : ''}</div>
        <div class="slot-meta">${MODE_NAME[s.mode] || ''}${s.size && s.size !== 'medium' ? ` · ${SIZE_BY_ID[s.size]?.name.toLowerCase()}` : ''} · semana ${Number(s.week) || 0} · ${Number(s.pop) || 0} hab · ${Number(s.sales) || 0} vendas</div>
        <div class="slot-meta">salva ${ago(s.savedAt)}</div>
      </div>
      <div class="slot-btns">
        <button type="button" class="slot-play" data-act="load">Jogar</button>
        <div class="slot-mini">
          <button type="button" data-act="rename" title="Renomear" aria-label="Renomear">✏️</button>
          <button type="button" data-act="dup" title="Duplicar" aria-label="Duplicar">⧉</button>
          <button type="button" data-act="export" title="Baixar arquivo" aria-label="Baixar arquivo">⬇️</button>
          <button type="button" data-act="delete" title="Excluir" aria-label="Excluir">🗑️</button>
        </div>
      </div>
    </div>`).join('') : '<p class="slot-empty">Nenhuma cidade salva ainda. Comece uma em “Nova cidade” e toque em 💾 para guardar.</p>';
}

/** @param {'new' | 'saves'} tab */
export function menuTab(tab) {
  document.querySelectorAll('.menu-tab').forEach((b) => b.classList.toggle('active', /** @type {HTMLElement} */ (b).dataset.tab === tab));
  $('tabNew').classList.toggle('hidden', tab !== 'new');
  $('tabSaves').classList.toggle('hidden', tab !== 'saves');
}

/** Baixa um texto como arquivo. @param {string} name @param {string} text */
export function download(name, text) {
  if (native.shareFile) { native.shareFile(name, text).catch(() => toast('Não deu para enviar o arquivo.')); return; }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------- evento em andamento ----------
function updateEventBanner() {
  updateOrder();
  const ev = game.event;
  const box = $('eventBanner');
  if (!ev || !game.running) { box.classList.add('hidden'); return; }
  const def = EVENT_BY_ID[ev.id];
  box.classList.remove('hidden');
  box.style.top = below('scenarioBanner');
  box.classList.toggle('good', def.good);
  $('evIcon').textContent = def.icon;
  $('evName').textContent = def.name;
  $('evDesc').textContent = def.desc;
  $('evFill').style.width = `${Math.max(0, (ev.left / ev.total) * 100)}%`;
}

function updateOrder() {
  const o = game.order, box = $('orderChip');
  box.classList.toggle('hidden', !o || !game.running);
  document.body.classList.toggle('ordering', Boolean(o && game.running));
  if (!o) return;
  $('orderText').textContent = `📦 Pedido ${o.shop}: ${o.got}/${o.need} caixas · ${Math.ceil(o.left)} s`;
  $('orderFill').style.width = `${Math.max(0, (o.left / o.total) * 100)}%`;
  box.classList.toggle('late', o.left < 25);
}

/** Nome da fase sem número nem ferramenta na frente. @param {string} name */
const plain = (name) => name.replace(/^(🔧|\d+\.)\s*/, '');

// ---------- tutorial ----------
function updateTutorial() {
  const box = $('tutorial');
  document.querySelectorAll('.tut-glow').forEach((el) => el.classList.remove('tut-glow'));
  document.body.classList.toggle('teaching', tutorial.active);
  if (!tutorial.active || !game.running) { box.classList.add('hidden'); return; }
  const step = steps()[tutorial.step];
  box.classList.remove('hidden');
  $('tutStep').textContent = `Passo ${tutorial.step + 1} de ${steps().length}`;
  const key = `${tutorial.lesson}${tutorial.step}`;
  if ($('tutText').dataset.step !== key) {
    $('tutText').innerHTML = step.text;
    $('tutText').dataset.step = key;
  }
  if (step.glow) $(step.glow).classList.add('tut-glow');
}

// ---------- briefing da missão ----------
/** @param {number} s */
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Lista legível das metas de um cenário. @param {import('./config.js').Scenario['goal']} g */
export function goalLines(g) {
  const out = [];
  if (g.sales) out.push(`🛍️ ${g.sales} vendas`);
  if (g.planned) out.push(`🗺️ ${g.planned} prédios nascidos na área certa`);
  if (g.raw) out.push(`🌾 ${g.raw} caixas de matéria-prima nas fábricas`);
  if (g.fleet) out.push(`🚚 ${g.fleet} cargas levadas pela transportadora`);
  if (g.orders) out.push(`📦 ${g.orders} ${g.orders === 1 ? 'pedido entregue' : 'pedidos entregues'} no prazo`);
  if (g.goods) out.push(`🚛 ${g.goods} cargas entregues`);
  if (g.pop) out.push(`🏠 População ${g.pop}`);
  if (g.minBusShare) out.push(`🚌 ${g.minBusShare}% das viagens de ônibus`);
  if (g.maxCongestion < 100) out.push(`🚦 Trânsito abaixo de ${g.maxCongestion}%`);
  if (g.hold) out.push(`⏱️ Manter as metas por ${g.hold} s seguidos`);
  if (g.survive) out.push(`🛡️ Aguentar até ${mmss(g.survive)}`);
  if (g.timeLimit) out.push(`⌛ Prazo: ${mmss(g.timeLimit)}`);
  if (g.collapse) out.push('⚠️ Se uma loja colapsar, a missão falha');
  return out;
}

/** As três estrelas da fase, uma por linha. @param {string} id @param {boolean} [long] */
const starLines = (id, long) => ['★ Vencer', `★ ${long ? 'Fase completa em' : 'Em'} até ${mmss(timeFor3(id))}`, `★ Economia: ${roadRule(id)}`];

/** @param {import('./config.js').Scenario} sc @param {() => void} go */
export function showBrief(sc, go) {
  const stage = sc.stages?.[game.stage], n = sc.stages?.length || 0;
  $('briefKind').textContent = stage ? `Fase longa · etapa ${game.stage + 1} de ${n}` : WORLD_BY_ID[sc.id]?.tag || (sc.kind === 'fix' ? 'Missão de conserto' : 'Desafio');
  $('briefTitle').textContent = stage && game.stage ? stage.name : plain(sc.name);
  $('briefText').textContent = stage ? (game.stage ? stage.text : `${sc.brief} ${stage.text}`) : sc.brief || sc.desc.replace(/\s*Meta:.*$/, '');
  $('briefGoals').innerHTML = [...goalLines(stage ? game.goal : sc.goal), ...starLines(sc.id, Boolean(stage))].map((l) => `<li>${l}</li>`).join('');
  const inv = Object.entries(game.inventory).filter(([k, n]) => n > 0 && (!TOOL_BY_ID[k] || toolOpen(k))).map(([k, n]) => countLabel(n, /** @type {keyof typeof STOCK_LABEL} */ (k)));
  const on = isWorld(sc.id) ? game.tech.length : 0;
  $('briefStock').textContent = inv.length ? `Material: ${inv.join(' · ')}` : 'Sem material extra: use o que já está construído.';
  if (on && !game.time) $('briefStock').textContent += ` · 🌳 ${on} ${on === 1 ? 'melhoria permanente valendo' : 'melhorias permanentes valendo'}`;
  const i = game.campaign ? phaseIndex(sc.id) : -1, before = i > 0 ? phaseTools(CAMPAIGN_PHASES[i - 1].id) : null, fresh = i > 0 && game.tools && before && !game.time ? game.tools.filter((t) => !before.includes(t)) : [];
  $('briefNew').innerHTML = fresh.map((t) => `<b>🆕 ${TOOL_BY_ID[t].name}</b> ${TOOL_BY_ID[t].hint}`).join('<br>');
  $('briefNew').classList.toggle('hidden', !fresh.length);
  const btn = $('btnBriefGo');
  btn.textContent = game.time > 0 ? 'Continuar' : 'Começar';
  btn.onclick = () => { modal('briefModal', false); go(); };
  modal('briefModal', true);
}

// ---------- mundo ----------
/** @param {Record<string, { stars: number, time: number }>} best */
function renderWorld(best) {
  const pr = worldProgress(), o = outline(), at = Object.fromEntries(o.cities.map((c) => [c.id, c]));
  $('worldTotal').innerHTML = `<b>${pr.won}/${pr.cities}</b> cidades · <b>${pr.stars}/${pr.cities * 3}</b> ★${pr.done ? ' · 👑 estado conquistado' : ''}`;
  $('btnPermTree').innerHTML = `🌳 Árvore permanente${pr.free ? ` · <b>★ ${pr.free} para gastar</b>` : ''}`;
  const seen = new Set();
  const roads = WORLD.flatMap((c) => c.need.map((n) => {
    const k = [c.id, n].sort().join(); if (seen.has(k)) return ''; seen.add(k);
    return `<line x1="${at[c.id].x}" y1="${at[c.id].y}" x2="${at[n].x}" y2="${at[n].y}" class="${best[c.id] && best[n] ? 'done' : ''}"/>`;
  })).join('');
  $('worldMap').innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      ${o.land.map((p) => `<polygon points="${p}"/>`).join('')}${o.rivers.map((p) => `<polyline points="${p}"/>`).join('')}${roads}</svg>
    ${WORLD.map((c) => {
      const b = best[c.id], open = cityOpen(c.id, best);
      return `<button type="button" class="city-pin${b ? ' won' : open ? ' open' : ' locked'}${menu.city === c.id ? ' selected' : ''}${at[c.id].x > 85 ? ' east' : at[c.id].x < 12 ? ' west' : ''}" data-city="${c.id}" style="left:${at[c.id].x}%;top:${at[c.id].y}%" aria-label="${c.name}">
        <span class="dot">${b ? `${b.stars}★` : open ? '▶' : '🔒'}</span><span class="city-name">${c.name}</span></button>`;
    }).join('')}`;
  const c = WORLD_BY_ID[menu.city], b = best[c.id], sc = SCENARIO_BY_ID[c.id];
  $('worldInfo').innerHTML = `<div class="world-head"><b>${c.name}</b><span>${c.tag}</span><span class="stars">${b ? starText(b.stars) : '☆☆☆'}</span></div>
    <p>${c.desc}</p><ul>${goalLines(sc.goal).map((l) => `<li>${l}</li>`).join('')}${starLines(c.id).map((l) => `<li>${l}</li>`).join('')}</ul>
    ${cityOpen(c.id, best) ? '' : `<p class="need">🔒 Conquiste antes ${c.need.map((n) => WORLD_BY_ID[n].name).join(' ou ')}.</p>`}`;
}

// ---------- desafio do dia ----------
/** @param {Record<string, { stars: number, time: number }>} best */
function renderDaily(best) {
  const back = missed(menu.day); if (!back) menu.day = 0;
  const id = dailyId(back || new Date(), menu.level), sc = ensureDaily(id), n = streak(), b = best[id], lv = LEVELS.find((l) => l.id === menu.level);
  if (!sc || !lv) return;
  const now = new Date(), days = month(now, best), won = days.filter(Boolean).length, open = prizeCount(best);
  const blanks = new Date(now.getFullYear(), now.getMonth(), 1).getDay(), today = days[now.getDate() - 1], inv = sc.inventory;
  const next = PRIZES[open], step = STEPS.find((q) => q > won);
  $('dailyInfo').innerHTML = `<div class="daily-levels">${LEVELS.map((l) => `<button type="button" data-level="${l.id}" aria-pressed="${l.id === menu.level}" class="${l.id === menu.level ? 'on' : ''}"><b>${l.name}</b><span>${best[dailyId(back || now, l.id)] ? starText(best[dailyId(back || now, l.id)].stars) : l.star ? `vale ${l.star} ★ no dia` : 'sem pressa'}</span></button>`).join('')}</div>
    ${back ? `<p class="daily-back">📅 Dia ${menu.day}, ${rescued(id) ? 'já liberado' : `recuperações no mês: ${Math.max(0, rescuesLeft(id))} de ${MAX_RESCUE}`}. <button type="button" data-day="0">Voltar para hoje</button></p>` : ''}
    <div class="world-head"><b>${sc.name.split(' · ')[0]}</b><span class="stars">${b ? starText(b.stars) : '☆☆☆'}</span></div>
    <p>${sc.desc} ${lv.text}</p><ul>${goalLines(sc.goal).map((l) => `<li>${l}</li>`).join('')}<li>🧰 ${inv.road} asfaltos · ${inv.bridge} ${inv.bridge === 1 ? 'ponte' : 'pontes'}</li>${starLines(id).map((l) => `<li>${l}</li>`).join('')}</ul>
    <p class="daily-streak">${n ? `🔥 ${n} ${n === 1 ? 'dia' : 'dias seguidos'}${today ? '' : ': vença hoje para não perder!'}` : 'Vença hoje para começar uma sequência.'}</p>
    <div class="daily-month"><b>${now.toLocaleDateString('pt-BR', { month: 'long' })} · ${won} ${won === 1 ? 'dia vencido' : 'dias vencidos'}</b>
      <div class="daily-cal">${[...'DSTQQSS'].map((d) => `<u>${d}</u>`).join('')}${'<i class="void"></i>'.repeat(blanks)}${days.map((l, i) => (missed(i + 1) && (!l || rescued(dailyId(missed(i + 1) || now))) ? `<button type="button" data-day="${i + 1}" class="lost l${l}${menu.day === i + 1 ? ' pick' : ''}" aria-pressed="${menu.day === i + 1}" aria-label="${l ? `Dia ${i + 1}, recuperado: venceu no ${LEVELS[l - 1].name}` : `Recuperar o dia ${i + 1}`}">${i + 1}</button>` : `<i class="l${l}${i + 1 === now.getDate() ? ' today' : ''}"${i + 1 === now.getDate() ? ' aria-current="date"' : ''}${l ? ` role="img" aria-label="Dia ${i + 1}: venceu no ${LEVELS[l - 1].name}"` : ''}>${i + 1}</i>`)).join('')}</div>
      <div class="daily-key">${LEVELS.map((l, i) => `<span><i class="l${i + 1}"></i>${l.name}</span>`).join('')}</div>
      ${days.slice(0, now.getDate() - 1).some((l) => !l) ? '<p>Perdeu um dia? Toque nele para recuperar.</p>' : ''}<p>${next ? (step ? `🎁 Faltam ${step - won} ${step - won === 1 ? 'dia' : 'dias'} neste mês para ganhar: ${next.name}.` : '🎁 Todos os prêmios deste mês são seus. Mês que vem tem mais!') : '🎁 Você já tem todos os prêmios.'}</p></div>
    <div class="daily-prizes">${PRIZES.map((p, i) => `<button type="button" data-prize="${p.id}"${i < open ? '' : ' disabled'} aria-pressed="${looks.carId === p.id || looks.roofId === p.id}" class="${looks.carId === p.id || looks.roofId === p.id ? 'on' : ''}"><em>${(p.car || p.roof || []).slice(0, 2).map((c) => `<i style="background:${c}"></i>`).join('')}</em><span>${i < open ? '' : '🔒 '}${p.name}</span></button>`).join('')}</div>`;
}

// ---------- campanha ----------
/** @param {Record<string, { stars: number, time: number }>} best */
function renderCampaign(best) {
  const pr = campaignProgress();
  $('campaignTotal').innerHTML = `<b>${pr.won}/${pr.total}</b> fases · <b>${pr.stars}/${pr.total * 3}</b> ★${pr.done ? ' · 🏆 campanha concluída' : ''}`;
  let n = 0;
  // só o ato da fase escolhida vem aberto
  $('campaignActs').innerHTML = CAMPAIGN.map((act) => `
    <details class="act"${act.phases.some((p) => p.id === menu.phase) ? ' open' : ''}><summary class="act-head"><b>${act.name}<i>${act.phases.filter((p) => best[p.id]).length}/${act.phases.length}</i></b><span>${act.desc}</span></summary>
      <div class="phase-grid${act.phases.length === 4 ? ' four' : ''}">${act.phases.map((p) => {
        const i = n++;
        const sc = SCENARIO_BY_ID[p.id];
        const open = phaseUnlocked(i, best);
        const b = best[p.id];
        const sel = menu.phase === p.id;
        return `<button type="button" class="phase${open ? '' : ' locked'}${sel ? ' selected' : ''}${b ? ' won' : ''}" data-phase="${p.id}" ${open ? '' : 'aria-disabled="true"'}>
          <span class="phase-n">${open ? i + 1 : '🔒'}</span>
          <span class="phase-name">${sc.name.replace(/^\d+\.\s*/, '')}</span>
          <span class="phase-stars">${b ? starText(b.stars) : open ? 'nova' : ''}</span>
        </button>`;
      }).join('')}</div>
    </details>`).join('');
  const sc = SCENARIO_BY_ID[menu.phase];
  const info = document.getElementById('phaseInfo') || Object.assign(document.createElement('p'), { id: 'phaseInfo', className: 'phase-info' });
  $('campaignSection').appendChild(info);
  info.textContent = sc ? sc.desc : '';
}
