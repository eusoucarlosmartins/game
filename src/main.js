// main.js — liga tudo: tela, entrada, simulação, interface, som e salvamento.
import { TOOLS, STOCK_LABEL } from './config.js';
import { game, on, works } from './state.js';
import { cam, worldToScreen, setViewport, resetCamera, frameAll, zoomCenter, follow as followCam, panBy } from './camera.js';
import { render, ui, burst, floatText, updateEffects, thumbnail } from './render.js';
import { attachInput } from './input.js';
import { step } from './sim.js';
import { addPermanent, startGame, weekPackages, choosePackage } from './setup.js';
import { rerouteAll } from './vehicles.js';
import { listSlots, saveSlot, loadSlot, deleteSlot, renameSlot, duplicateSlot, exportSlot, importSlot, slotKind, exportOnlyProgress, current, MAX_SLOTS } from './slots.js';
import { buildEdge, buildMotorway, beginAction, endAction, undo, canUndo, clearUndo } from './roads.js';
import { audio, play, unlockAudio, keepAudioAlive } from './audio.js';
import {
  $, toast, buildDock, selectTool, updateInventory, updateHud, updateSpeed, pick, openInspector, closeInspector,
  updateInspector, inspected, follow, updateStats, buildMenu, menu, modal, summary, showWeek, insets, bindTech, openTech, bindMoney, openMoney,
  renderSlots, menuTab, download, showBrief, refreshMenu,
  mmss,
  hurry,
} from './ui.js';
import { SCENARIO_BY_ID } from './config.js';
import { endgameTarget } from './endgame.js';
import { phaseTools, nextPhase, campaignProgress, currentPhase, phaseUnlocked, phaseIndex } from './campaign.js';
import { applyTech } from './tech.js';
import { EARN } from './economy.js';
import { hour, nightAt } from './clock.js';
import { native } from './native.js';
import { dailyId, ensureDaily, isDaily, missed, streak, dailyStars, levelOf, LEVELS } from './daily.js';
import { PRIZES, prizeCount } from './prizes.js';
import { thrift } from './thrift.js';
import { locked, modeOf, rescue, rescued, rescuesLeft } from './offers.js';
import { bindOffers, openBuy, updateBuyButton, earn, pause, closeHelp } from './offers-ui.js';
import { rewardOf } from './stages.js';
import { permanent, isWorld, nextCityId, cityOpen, worldProgress } from './world.js';
import { WORLD_BY_ID } from './world-cities.js';
import { recordWin, starText, timeFor3, bestStars } from './stars.js';
import { picture, under } from '../comum/cena.js';
import { createCity } from './city3d.js';
import { view } from './camera.js';
import { tutorial, startTutorial, advanceTutorial, LESSONS } from './tutorial.js';
import { RESIDENTIAL_TIERS } from './config.js';

if (/** @type {any} */ (window).__limpando) throw new Error('limpando o cache'); // o index.html recarrega

const canvas = /** @type {HTMLCanvasElement} */ ($('cityCanvas'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
// cidade em 3D por baixo da tela de desenho; se o aparelho não aguentar, fica o desenho clássico
const image = picture('trafego-imagem');
/** @type {ReturnType<typeof createCity> | null} */
let city = null;
if (image.value !== 9) {
  const cv = under(canvas);
  try { city = createCity(cv, image.value); view.tilt = true; document.body.classList.add('em3d'); } catch (err) { console.warn(err); cv.remove(); }
}
/** @type {Set<string>} */
const keys = new Set();

// ---------- preferências do aparelho ----------
const PREFS = 'traffic-architect-prefs';
/** Luz da cidade: acompanha a hora, sempre dia ou sempre noite. */
const LIGHTS = { auto: '🌗 Luz: acompanha a hora', day: '☀️ Luz: sempre dia', night: '🌙 Luz: sempre noite' };
let light = /** @type {keyof typeof LIGHTS} */ ('auto');
function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS) || '{}') || {}; } catch { return {}; }
}
const prefsState = { tutorialDone: false };
function savePrefs() {
  try { localStorage.setItem(PREFS, JSON.stringify({ dark: ui.dark, light, muted: audio.muted, tutorialDone: prefsState.tutorialDone })); } catch { /* sem armazenamento */ }
}
function applyTheme() {
  document.body.classList.toggle('dark-theme', ui.dark);
  $('iconMoon').style.display = ui.dark ? 'none' : '';
  $('iconSun').style.display = ui.dark ? '' : 'none';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', ui.dark ? '#11141d' : '#2563eb');
}
function applyMute() {
  $('iconAudioOn').style.display = audio.muted ? 'none' : '';
  $('iconAudioOff').style.display = audio.muted ? '' : 'none';
}

// ---------- tela ----------
function resize() {
  const dpr = Math.min(city ? 2 : 3, window.devicePixelRatio || 1);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  document.body.classList.toggle('compact', w < 1000 || h < 520); // antes de medir as barras
  const { top, bottom } = insets();
  setViewport(w, h, dpr, top, bottom);
  city?.resize();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));

// ---------- eventos da simulação ----------
on('toast', toast);
on('sound', play);
on('inventory', updateInventory);
on('fx', (p) => burst(p.x, p.y, p.color, p.n));
on('sale', (p) => { floatText(p.x, p.y, p.text, p.color); play('sale'); });
on('cargo', (p) => { floatText(p.x, p.y, p.text, p.color); burst(p.x, p.y, '#f59e0b', 10); play('cargo'); });
on('levelup', (h) => {
  play('levelup');
  burst(h.x, h.y, '#10b981', 16);
  floatText(h.x, h.y, `Nível ${h.tier}!`, '#10b981');
  toast(`${h.id} virou ${RESIDENTIAL_TIERS[h.tier - 1].title}!`);
});
on('spawned', (b) => {
  if (game.running && game.time > 1 && 'entrance' in b) toast(b.type ? `Novo ${b.type === 'mall' ? 'Shopping' : 'Supermercado'}: ligue a entrada à rede!` : 'Nova fábrica: ligue a entrada à rede!');
});
on('arrival', ({ text, give }) => {
  const gift = Object.entries(give).map(([k, n]) => `+${n} ${STOCK_LABEL[/** @type {keyof typeof STOCK_LABEL} */ (k)].toLowerCase()}`).join(', ');
  toast(`${text} ${gift}`);
  updateHud();
});
let graphDirty = false;
on('graph', () => { graphDirty = true; updateInventory(); });
on('weekend', () => {
  game.running = false;
  play('week');
  showWeek(weekPackages(), (p) => {
    choosePackage(p);
    modal('weekModal', false);
    game.running = true;
    play('click');
    updateInventory();
    save(false);
  });
});
on('order', (o) => {
  play('week');
  const s = game.shops.find((q) => q.id === o.shop);
  if (s) toast(`📦 ${s.type === 'mall' ? 'O shopping' : 'O mercado'} ${s.id} quer ${o.need} caixas em ${Math.round(o.total)} s!`);
});
on('orderDone', (o) => { play('levelup'); toast(`📦 Pedido entregue! +${o.rp} pesquisa, +${o.road} asfalto${game.economy ? ` e $ ${o.need * EARN.order}` : ''}`); updateHud(); });
on('orderFail', () => toast('📦 O prazo do pedido acabou. Logo vem outro.'));
on('stage', ({ done }) => {
  play('levelup');
  updateInventory();
  updateHud();
  save(false);
  openBrief();
  const gift = Object.entries(rewardOf(done.reward) || {}).map(([k, n]) => `+${n} ${STOCK_LABEL[/** @type {keyof typeof STOCK_LABEL} */ (k)].toLowerCase()}`).join(', ');
  toast(`✅ Etapa concluída!${gift ? ` ${gift}` : ''}`);
});
$('orderChip').addEventListener('click', () => {
  const s = game.shops.find((q) => q.id === game.order?.shop);
  if (s) { follow.on = false; cam.cx = s.x; cam.cy = s.y; zoomCenter(Math.max(1, (cam.fit * 1.8) / cam.z)); }
});
on('tech', (t) => {
  play('levelup');
  toast(`Pesquisa concluída: ${t.name}!`);
  updateHud();
});
on('milestone', (m) => {
  play('levelup');
  toast(`${m.icon} Marco atingido: ${m.name}! +${m.rp} 🔬`);
  updateHud();
});
on('event', ({ def }) => {
  play(def.good ? 'week' : 'alert');
  toast(`${def.icon} ${def.name}!`);
  updateHud();
});
on('eventEnd', () => updateHud());
on('flood', (edges) => { if (edges.length) toast(`🌊 A chuva alagou ${edges.length} trecho${edges.length > 1 ? 's' : ''} de rua na margem!`); });
on('rpShop', (it) => { play('click'); toast(`${it.icon} +${it.qty} ${it.name}`); updateHud(); });
on('repaired', (p) => {
  play('junction');
  burst(p.x, p.y, '#10b981', 14);
  toast('🦺 Reparo feito: o trânsito voltou a passar!');
  updateHud();
});
on('endgame', (r) => {
  play('levelup');
  game.speed = 0;
  updateSpeed();
  $('endRankIcon').textContent = r.rank.icon;
  $('endText').textContent = `Sua cidade virou uma Megalópole com ${endgameTarget()} habitantes na semana ${r.week}.`;
  $('endRank').innerHTML = `Classificação <b>${r.rank.icon} ${r.rank.name}</b> · pontuação <b>${r.score.toLocaleString('pt-BR')}</b>`;
  summary('endSummary');
  $('endRecord').textContent = r.best ? (r.prev ? `Novo recorde neste tamanho de mapa! (antes: ${r.prev.score.toLocaleString('pt-BR')})` : 'Primeiro recorde neste tamanho de mapa!') : `Recorde neste tamanho: ${r.prev.score.toLocaleString('pt-BR')}`;
  modal('endgameModal', true);
  save(false);
});
on('undo', () => { /** @type {HTMLButtonElement} */ ($('btnUndo')).disabled = !canUndo(); });
on('gameover', (reason) => {
  native.buzz?.('warn');
  play('alert');
  session.active = false;
  $('btnLoadLast').classList.toggle('hidden', !current.id);
  $('loseReason').textContent = reason;
  summary('loseSummary');
  modal('loseModal', true);
});
on('victory', () => {
  native.buzz?.('win');
  play('week');
  session.active = false;
  const daily = isDaily(game.scenarioId), had = { star: dailyStars(), prize: prizeCount() }, roads = thrift(), fast = game.time <= timeFor3(game.scenarioId);
  const r = recordWin(game.scenarioId, game.time, roads.ok);
  $('winStars').textContent = starText(r.stars);
  const world = isWorld(game.scenarioId);
  const next = world ? nextCityId(game.scenarioId) : game.campaign ? nextPhase(game.scenarioId) : null;
  const harder = daily && game.scenarioId.startsWith(dailyId()) ? LEVELS[levelOf(game.scenarioId) + 1] : null, gain = r.best ? r.stars - (r.prev?.stars || 0) : 0;
  $('btnNextPhase').textContent = harder ? `Tentar no ${harder.name} ▶` : world && next ? `Próxima: ${WORLD_BY_ID[next].name} ▶` : 'Próxima fase ▶';
  if (daily) {
    const star = dailyStars() - had.star, n = streak(), prize = prizeCount() > had.prize ? PRIZES[prizeCount() - 1] : null;
    $('winTree').textContent = [game.scenarioId.startsWith(dailyId()) ? '' : '📅 Dia recuperado', n ? `🔥 ${n} ${n === 1 ? 'dia' : 'dias seguidos'}` : '', star > 0 ? `+${star} ★ ${locked('world') ? 'guardadas para o Mundo' : 'para a árvore do Mundo'}` : '', prize ? `🎁 Ganhou: ${prize.name}! Ligue em Desafio do dia` : ''].filter(Boolean).join(' · ');
  } else $('winTree').textContent = gain > 0 && game.campaign ? (locked('world') ? `+${gain} ★ guardadas para o Mundo, no jogo completo` : `+${gain} ★ para a árvore do Mundo (${worldProgress().free} para gastar)`) : '';
  $('btnNextPhase').classList.toggle('hidden', !next && !harder);
  $('btnWinMenu').textContent = world ? 'Mapa e árvore permanente' : game.campaign ? 'Voltar à campanha' : isDaily(game.scenarioId) ? 'Voltar ao menu' : 'Escolher outro desafio';
  if (world && !r.prev && worldProgress().done) setTimeout(showWorldEnd, 400);
  if (!world && game.campaign && !next && campaignProgress().done) setTimeout(showCampaignEnd, 400);
  $('winTime').textContent = `Concluído em ${Math.floor(game.time / 60)} min ${String(Math.round(game.time % 60)).padStart(2, '0')} s${r.best ? ' — novo recorde!' : ''}`;
  $('winNote').innerHTML = `<em>${r.stars > 1 + Number(fast) + Number(roads.ok) ? 'Nesta partida (em cima, o seu recorde):' : 'Nesta partida:'}</em>` + [[true, 'Venceu a fase'], [fast, `No tempo: até ${mmss(timeFor3(game.scenarioId))}`], [roads.ok, game.helps ? 'Economia: fica para uma partida sem ajuda' : `Economia: ${roads.now} ruas, limite ${roads.max}`]]
    .map(([ok, text]) => `<span class="${ok ? 'ok' : ''}">${ok ? '★' : '☆'} ${text}</span>`).join('');
  summary('winSummary');
  modal('winModal', true);
});

// ---------- salvar ----------
/** Há uma cidade do jogador aberta (a do fundo do menu não conta). */
const session = { active: false };

/** Salva na cidade aberta. @param {boolean} manual mostra aviso @param {{ asNew?: boolean }} [o] */
function save(manual, o = {}) {
  if (!session.active) return false;
  const r = saveSlot({ asNew: o.asNew, thumb: thumbnail() });
  if (r.ok) tutorial.flags.saved = true;
  if (!manual) return r.ok;
  if (r.ok) {
    toast('💾 Cidade salva!');
    play('click');
  } else if (/** @type {any} */ (r).reason === 'full') {
    toast(`Você já tem ${MAX_SLOTS} cidades salvas. Exclua uma no menu (☰ → Cidades salvas).`);
    play('alert');
  } else {
    toast('Não deu para salvar: o armazenamento do aparelho está cheio ou bloqueado.');
    play('alert');
  }
  return r.ok;
}

function refreshSlots() {
  renderSlots(listSlots(), current.id, MAX_SLOTS);
}

/** @param {string} id */
function openSlot(id) {
  unlockAudio();
  const slot = slotKind(id);
  if (slot && locked(modeOf(slot))) { openBuy(); return; }
  if (!loadSlot(id)) { toast('Não foi possível abrir esta cidade.'); return; }
  const extra = isWorld(game.scenarioId) ? addPermanent(permanent()) : 0;
  session.active = true;
  afterStart();
  toast(extra ? `Bem-vindo de volta! ${extra === 1 ? 'Uma melhoria nova da árvore já está valendo' : `${extra} melhorias novas da árvore já estão valendo`}.` : `Bem-vindo de volta! Semana ${game.week}.`);
}

// ---------- partida ----------
/** Miolo da cidade: média dos prédios. */
function cityCenter() {
  const all = [...game.homes, ...works()];
  if (!all.length) return undefined;
  return { x: all.reduce((s, b) => s + b.x, 0) / all.length + 0.5, y: all.reduce((s, b) => s + b.y, 0) / all.length + 0.5 };
}

function afterStart() {
  ['startModal', 'moneyModal', 'loseModal', 'winModal', 'weekModal', 'techModal'].forEach((m) => modal(m, false));
  tutorial.active = false;
  applyTech();
  clearUndo();
  closeInspector();
  updateInventory();
  selectTool('road');
  updateSpeed();
  updateHud();
  resize();
  resetCamera(cityCenter(), true);
  if (game.mode === 'scenarios' && game.time === 0) frameAll([...game.homes, ...works()]);
  hurry.told = false;
}

async function newCity() {
  unlockAudio();
  if (locked(menu.mode)) { openBuy(); return; }
  if (menu.mode === 'world') {
    if (!cityOpen(menu.city)) { toast('Conquiste uma cidade vizinha para chegar nesta.'); return; }
    startGame({ mode: 'scenarios', scenarioId: menu.city, campaign: true, perm: permanent() });
  } else if (menu.mode === 'daily') {
    const back = missed(menu.day), id = dailyId(back || new Date(), menu.level);
    ensureDaily(id);
    if (back && !(rescued(id) || (rescuesLeft(id) > 0 && await earn() && rescue(id)))) { if (rescuesLeft(id) <= 0) toast('Você já recuperou todos os dias possíveis deste mês.'); return; }
    startGame({ mode: 'scenarios', scenarioId: id }); // igual para todo mundo: sem a árvore permanente
  } else if (menu.mode === 'campaign') {
    if (!phaseUnlocked(phaseIndex(menu.phase))) { toast('Vença a fase anterior para liberar esta.'); return; }
    startGame({ mode: 'scenarios', scenarioId: menu.phase, tools: phaseTools(menu.phase), campaign: true }); // desafio com material contado: a árvore permanente é só do Mundo
  } else {
    startGame({ mode: /** @type {any} */ (menu.mode), map: menu.map, scenarioId: menu.scenario, size: menu.size, seed: menu.map === 'random' ? menu.seed : 1 });
  }
  current.id = null; // cidade nova: o primeiro salvar cria um espaço novo
  session.active = true;
  afterStart();
  if (game.mode === 'career' && !prefsState.tutorialDone) startTutorial();
  const lesson = game.campaign && !prefsState.tutorialDone && LESSONS[game.scenarioId || ''] && !bestStars()[game.scenarioId || ''];
  if (lesson) startTutorial(game.scenarioId || ''); // a mãozinha explica melhor do que um cartão de texto
  else if (game.mode === 'scenarios') openBrief();
  if (game.mode !== 'scenarios') toast('Arraste estradas ligando as casas à fábrica e ao mercado!');
}

function continueCity() {
  const last = listSlots()[0];
  if (last) openSlot(last.id);
}

/** @param {'new' | 'saves'} [tab] */
function openMenu(tab) {
  const playing = session.active && !game.over;
  if (playing) { save(false); game.speed = 0; updateSpeed(); }
  const slots = listSlots();
  $('btnResume').classList.toggle('hidden', !playing);
  $('btnSaveAsNew').classList.toggle('hidden', !playing);
  $('btnContinue').classList.toggle('hidden', playing || !slots.length);
  if (!playing && slots.length) $('btnContinue').textContent = `Continuar “${slots[0].name}”`;
  refreshSlots();
  menuTab(tab || (playing || !slots.length ? 'new' : 'saves'));
  // primeira visita: só o botão de jogar; o resto fica a um toque
  document.body.classList.toggle('newcomer', !playing && !slots.length && !Object.keys(bestStars()).length);
  updateBuyButton();
  refreshMenu();
  modal('startModal', true);
}

/** Briefing do cenário: pausa até o jogador tocar em Começar. */
function openBrief() {
  const sc = SCENARIO_BY_ID[game.scenarioId];
  if (!sc) return;
  const wasRunning = game.running && !game.over;
  game.running = false;
  showBrief(sc, () => { if (wasRunning || game.time === 0) game.running = !game.over; });
}

// ---------- botões ----------
$('scenarioBanner').addEventListener('click', () => { if (game.mode === 'scenarios' && !game.over) openBrief(); });
$('btnStart').addEventListener('click', newCity);
// ---------- tela cheia ----------
// O iPhone não deixa uma página comum ocupar a tela toda: só o jogo aberto pela Tela de Início.
const installed = 'Capacitor' in window || Boolean(/** @type {any} */ (navigator).standalone) || window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
const canFull = Boolean(document.documentElement.requestFullscreen) && document.fullscreenEnabled;
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent);
$('btnFull').classList.toggle('hidden', installed || (!canFull && !isApple));
$('btnFull').addEventListener('click', () => {
  if (canFull) { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => toast('Este navegador não liberou a tela cheia.')); return; }
  const has = listSlots().length > 0 || Object.keys(bestStars()).length > 0;
  for (const id of ['fullCopy', 'fullBack', 'btnFullSaves']) $(id).classList.toggle('hidden', !has);
  modal('fullModal', true);
});
document.addEventListener('fullscreenchange', () => { $('btnFull').textContent = document.fullscreenElement ? '⛶ Sair da tela cheia' : '⛶ Jogar em tela cheia'; });
$('btnFullOk').addEventListener('click', () => modal('fullModal', false));
$('btnFullSaves').addEventListener('click', () => { modal('fullModal', false); document.body.classList.remove('newcomer'); menuTab('saves'); });
$('btnMore').addEventListener('click', () => { document.body.classList.remove('newcomer'); refreshMenu(); });
$('btnContinue').addEventListener('click', continueCity);
$('btnResume').addEventListener('click', () => { modal('startModal', false); game.speed = 1; updateSpeed(); });
$('btnRetry').addEventListener('click', () => {
  // a mesma missão, mesmo que ela tenha vindo de uma cidade salva
  if (game.mode === 'scenarios') {
    menu.mode = isWorld(game.scenarioId) ? 'world' : isDaily(game.scenarioId) ? 'daily' : game.campaign ? 'campaign' : 'scenarios';
    if (isWorld(game.scenarioId)) menu.city = game.scenarioId; else if (game.campaign) menu.phase = game.scenarioId; else if (!isDaily(game.scenarioId)) menu.scenario = game.scenarioId;
  }
  newCity();
});
$('btnLoadLast').addEventListener('click', () => { if (current.id) openSlot(current.id); });
$('btnSave').addEventListener('click', () => { tutorial.flags.saved = true; save(true); });
$('btnTutSkip').addEventListener('click', () => { tutorial.active = false; prefsState.tutorialDone = true; savePrefs(); updateHud(); });
$('rpItem').addEventListener('click', () => { tutorial.flags.techOpened = true; });
$('btnUndo').addEventListener('click', () => { if (undo()) toast('Desfeito.'); });
document.querySelectorAll('.menu-tab').forEach((b) => b.addEventListener('click', () => {
  const tab = /** @type {'new' | 'saves'} */ (/** @type {HTMLElement} */ (b).dataset.tab);
  if (tab === 'saves') refreshSlots();
  menuTab(tab);
}));
$('btnSaveAsNew').addEventListener('click', () => { if (save(true, { asNew: true })) refreshSlots(); });
$('btnExportProgress').addEventListener('click', () => { if (worldProgress().total) download('engarrafou-progresso.json', exportOnlyProgress()); else toast('Ainda não há estrelas para copiar: vença uma cidade ou uma fase.'); });
$('btnImport').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async () => {
  const input = /** @type {HTMLInputElement} */ ($('importFile'));
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  const r = /** @type {{ ok: boolean, id?: string | null, reason?: string, progress?: { stars: number, techs: number } }} */ (importSlot(await file.text()));
  const n = r.progress, got = [n?.stars ? `+${n.stars} ★` : '', n?.techs ? `+${n.techs} ${n.techs === 1 ? 'melhoria' : 'melhorias'}` : ''].filter(Boolean).join(' e ');
  if (n) { menu.city = nextCityId() || menu.city; menu.phase = currentPhase(); refreshMenu(); }
  if (r.ok) {
    toast(r.id ? `Cidade importada!${got ? ` ${got}` : ''}` : got ? `Progresso importado: ${got}` : 'Este aparelho já tem todo esse progresso.');
    refreshSlots();
  } else {
    toast(r.reason === 'full' ? `${got ? `${got}. Mas a cidade não coube: ` : ''}limite de ${MAX_SLOTS} cidades, exclua uma antes.` : r.reason === 'invalid' ? 'Esse arquivo não é uma cópia do Engarrafou.' : 'Armazenamento cheio.');
  }
});
$('slotList').addEventListener('click', (e) => {
  const btn = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-act]'));
  const card = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-slot]'));
  if (!btn || !card) return;
  const id = /** @type {string} */ (card.dataset.slot);
  const slot = listSlots().find((s) => s.id === id);
  if (!slot) return;
  switch (btn.dataset.act) {
    case 'load':
      openSlot(id);
      return;
    case 'rename': {
      const name = window.prompt('Nome da cidade:', slot.name);
      if (name && renameSlot(id, name)) refreshSlots();
      return;
    }
    case 'dup':
      if (duplicateSlot(id)) { toast('Cópia criada.'); refreshSlots(); } else toast(`Limite de ${MAX_SLOTS} cidades: exclua uma antes.`);
      return;
    case 'export': {
      const text = exportSlot(id);
      if (text) download(`${slot.name.replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'cidade'}.json`, text);
      return;
    }
    case 'delete':
      if (window.confirm(`Excluir “${slot.name}”? Não dá para desfazer.`)) {
        deleteSlot(id);
        refreshSlots();
        if (!listSlots().length) $('btnContinue').classList.add('hidden');
      }
  }
});
$('btnLoseMenu').addEventListener('click', () => { modal('loseModal', false); openMenu('new'); });
$('btnWinMenu').addEventListener('click', async () => {
  if (!await pause()) return;
  modal('winModal', false);
  const world = isWorld(game.scenarioId);
  menu.mode = world ? 'world' : isDaily(game.scenarioId) ? 'daily' : game.campaign ? 'campaign' : 'scenarios';
  if (isDaily(game.scenarioId)) menu.day = 0;
  if (world) menu.city = nextCityId(game.scenarioId) || game.scenarioId;
  else if (game.campaign) menu.phase = nextPhase(game.scenarioId) || game.scenarioId;
  refreshMenu();
  openMenu('new');
});
$('btnNextPhase').addEventListener('click', async () => {
  if (!await pause()) return;
  if (isDaily(game.scenarioId)) { modal('winModal', false); menu.mode = 'daily'; menu.day = 0; if (!game.scenarioId.startsWith(dailyId())) { refreshMenu(); openMenu('new'); return; } menu.level = LEVELS[levelOf(game.scenarioId) + 1].id; newCity(); return; }
  const world = isWorld(game.scenarioId), next = world ? nextCityId(game.scenarioId) : nextPhase(game.scenarioId);
  if (!next) return;
  modal('winModal', false);
  menu.mode = world ? 'world' : 'campaign';
  if (world) menu.city = next; else menu.phase = next;
  newCity();
});
$('btnEndContinue').addEventListener('click', () => { modal('endgameModal', false); game.speed = 1; updateSpeed(); toast('A cidade é sua: continue crescendo!'); });
$('btnEndMenu').addEventListener('click', () => { modal('endgameModal', false); openMenu('new'); });
$('btnCampaignEnd').addEventListener('click', () => { modal('campaignEndModal', false); modal('winModal', false); menu.mode = isWorld(game.scenarioId) ? 'world' : 'campaign'; refreshMenu(); openMenu('new'); });

function showWorldEnd() {
  const pr = worldProgress();
  $('campaignEndTitle').textContent = 'Santa Catarina é sua! 👑';
  $('campaignEndText').textContent = 'Do vale ao extremo oeste: as 14 cidades conquistadas. Volte a elas para buscar as 3 estrelas e completar a árvore.';
  $('campaignEndStars').textContent = `${pr.stars} / ${pr.cities * 3} ★`;
  $('campaignEndInfo').textContent = '';
  modal('winModal', false);
  modal('campaignEndModal', true);
}
function showCampaignEnd() {
  $('campaignEndTitle').textContent = 'Campanha concluída!';
  $('campaignEndText').textContent = 'Da primeira rua até São Paulo: o Brasil inteiro anda por sua causa. Volte às fases para buscar as 3 estrelas.';
  const pr = campaignProgress();
  $('campaignEndStars').textContent = `${pr.stars} / ${pr.total * 3} ★`;
  $('campaignEndInfo').textContent = `${pr.total} fases vencidas · soma dos recordes: ${Math.floor(pr.time / 60)} min ${pr.time % 60} s`;
  modal('winModal', false);
  modal('campaignEndModal', true);
}
$('btnMenu').addEventListener('click', () => openMenu());
document.querySelectorAll('.speed-btn').forEach((b) => b.addEventListener('click', () => {
  game.speed = Number(/** @type {HTMLElement} */ (b).dataset.speed);
  updateSpeed();
}));
$('btnZoomIn').addEventListener('click', () => zoomCenter(1.25));
$('btnZoomOut').addEventListener('click', () => zoomCenter(0.8));
$('btnZoomReset').addEventListener('click', () => { resetCamera(cityCenter()); follow.on = false; });
$('btnCloseInspector').addEventListener('click', closeInspector);
$('btnFollow').addEventListener('click', () => {
  follow.on = !follow.on;
  $('btnFollow').classList.toggle('following', follow.on);
  $('btnFollow').textContent = follow.on ? 'Seguindo…' : 'Seguir veículo';
});
$('btnStats').addEventListener('click', () => {
  const hidden = $('statsDrawer').classList.toggle('hidden');
  $('btnStats').classList.toggle('active-blue', !hidden);
});
$('btnCloseStats').addEventListener('click', () => { $('statsDrawer').classList.add('hidden'); $('btnStats').classList.remove('active-blue'); });
$('btnHeatmap').addEventListener('click', () => {
  ui.heatmap = !ui.heatmap;
  $('btnHeatmap').classList.toggle('active', ui.heatmap);
  $('heatLegend').classList.toggle('hidden', !ui.heatmap);
  document.body.classList.toggle('heat-on', ui.heatmap);
  syncToggles();
  toast(ui.heatmap ? '🔥 Mapa de calor ligado' : 'Mapa de calor desligado');
});

/** Os atalhos de tema, som e calor dentro das estatísticas (celular) mostram o estado. */
function syncToggles() {
  const label = { btnHeatmap: `🔥 Mapa de calor: ${ui.heatmap ? 'ligado' : 'desligado'}`, btnTheme: `🌓 Tema ${ui.dark ? 'escuro' : 'claro'}`, btnMute: audio.muted ? '🔇 Som desligado' : '🔊 Som ligado' };
  document.querySelectorAll('[data-proxy]').forEach((b) => {
    const id = /** @type {keyof typeof label} */ (/** @type {HTMLElement} */ (b).dataset.proxy);
    b.textContent = label[id];
    b.classList.toggle('on', id === 'btnHeatmap' ? ui.heatmap : id === 'btnMute' ? !audio.muted : ui.dark);
  });
}
const showLight = () => { $('btnLight').textContent = LIGHTS[light]; };
$('btnLight').addEventListener('click', () => {
  const all = /** @type {(keyof typeof LIGHTS)[]} */ (Object.keys(LIGHTS));
  light = all[(all.indexOf(light) + 1) % all.length];
  showLight(); savePrefs();
});
$('btnTheme').addEventListener('click', () => { ui.dark = !ui.dark; applyTheme(); savePrefs(); syncToggles(); });
$('btnMute').addEventListener('click', () => {
  audio.muted = !audio.muted;
  applyMute();
  savePrefs();
  syncToggles();
  if (!audio.muted) { unlockAudio(); play('click'); }
  toast(audio.muted ? '🔇 Som desligado' : '🔊 Som ligado');
});
document.querySelectorAll('[data-proxy]').forEach((b) => b.addEventListener('click', () => $(/** @type {string} */ (/** @type {HTMLElement} */ (b).dataset.proxy)).click()));

// ---------- teclado ----------
window.addEventListener('keydown', (e) => {
  if (/** @type {HTMLElement} */ (e.target).closest('input, textarea')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (undo()) toast('Desfeito.'); return; }
  if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); save(true); return; }
  keys.add(k);
  const tool = TOOLS.find((t) => t.key === e.key);
  if (tool) selectTool(tool.id);
  else if (k === 'backspace' || k === 'delete') selectTool('erase');
  else if (k === 't' && game.running) openTech();
  else if (k === 'c' && game.running) openMoney();
  else if (k === 'h') $('btnHeatmap').click();
  else if (k === 's') $('btnStats').click();
  else if (k === 'r') { resetCamera(cityCenter()); follow.on = false; }
  else if (k === '+' || k === '=') zoomCenter(1.25);
  else if (k === '-') zoomCenter(0.8);
  else if (k === 'escape') { closeInspector(); selectTool(/** @type {string} */ (ui.tool)); }
  else if (k === ' ' && game.running) {
    e.preventDefault();
    game.speed = game.speed === 0 ? 1 : 0;
    updateSpeed();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

attachInput(canvas, {
  keys,
  begin: beginAction,
  end: endAction,
  inspect: (wx, wy) => {
    const ent = pick(wx, wy);
    if (ent) openInspector(ent);
    else if (inspected) closeInspector();
    return Boolean(ent);
  },
});

// salva ao sair do app ou trocar de aba
document.addEventListener('visibilitychange', () => { if (document.hidden) save(false); });
window.addEventListener('pagehide', () => save(false));

// ---------- laço ----------
let last = performance.now();
let hudTimer = 0, saveTimer = 0;
/** @param {number} now */
function frame(now) {
  const raw = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    if (game.running && game.speed > 0) {
      // passos de no máximo 1/30 s para os carros não atravessarem nada no turbo
      let left = raw * game.speed;
      while (left > 1e-6) {
        const dt = Math.min(1 / 30, left);
        step(dt);
        left -= dt;
      }
    }
    ui.night = light === 'day' ? 0 : light === 'night' ? 1 : nightAt(hour());
    if (graphDirty) { graphDirty = false; rerouteAll(); }
    // setas e WASD movem o mapa
    if (keys.size) {
      const dx = (keys.has('arrowleft') || keys.has('a') ? 1 : 0) - (keys.has('arrowright') || keys.has('d') ? 1 : 0);
      const dy = (keys.has('arrowup') || keys.has('w') ? 1 : 0) - (keys.has('arrowdown') ? 1 : 0);
      if (dx || dy) panBy(dx * 420 * raw, dy * 420 * raw);
    }
    if (inspected && follow.on && 'x' in inspected.ref && inspected.ref.kind) followCam(inspected.ref.x, inspected.ref.y, Math.min(1, raw * 6));
    updateEffects(raw);
    hudTimer += raw;
    if (hudTimer > 0.25) {
      hudTimer = 0;
      if (advanceTutorial()) {
        if (tutorial.lesson === 'career') { prefsState.tutorialDone = true; savePrefs(); }
        toast('🎉 É isso! Agora complete a meta lá em cima.');
      }
      updateHud();
      updateInspector();
    }
    updateStats(raw);
    saveTimer += raw;
    if (saveTimer > 30) { saveTimer = 0; if (game.running) save(false); }
    city?.draw(raw);
    render(ctx);
  } catch (err) {
    console.error(err);
  }
  requestAnimationFrame(frame);
}

// ---------- início ----------
const prefs = loadPrefs();
prefsState.tutorialDone = Boolean(prefs.tutorialDone);
if (prefs.light in LIGHTS) light = prefs.light;
showLight();
ui.dark = prefs.dark ?? window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
audio.muted = Boolean(prefs.muted);
applyTheme();
applyMute();
keepAudioAlive();
document.querySelectorAll('.btn-img').forEach((b) => {
  b.textContent = image.name;
  b.addEventListener('click', () => {
    image.next((v) => city?.setQuality(v));
    document.querySelectorAll('.btn-img').forEach((o) => { o.textContent = image.name; });
  });
});
syncToggles();
buildDock();
buildMenu();
bindTech();
bindMoney();
bindOffers(() => { updateBuyButton(); refreshMenu(); });
if (locked(menu.mode)) { menu.mode = 'campaign'; refreshMenu(); }
selectTool('road');
startGame({ mode: 'creative', map: 'valley' }); // cidade de fundo atrás do menu
game.running = false;
resize();
openMenu();
requestAnimationFrame(frame);

/** Botão voltar do Android: fecha o que estiver aberto. @returns {boolean} falso quando não há mais nada a fechar */
export function goBack() {
  const open = (/** @type {string} */ id) => !$(id).classList.contains('hidden');
  if (open('adModal')) return true;
  if (open('buyModal')) { modal('buyModal', false); return true; }
  if (open('helpModal')) { closeHelp(); return true; }
  for (const [m, b] of [['techModal', 'btnTechClose'], ['moneyModal', 'btnMoneyClose'], ['campaignEndModal', 'btnCampaignEnd'], ['endgameModal', 'btnEndContinue'], ['winModal', 'btnWinMenu'], ['loseModal', 'btnLoseMenu'], ['briefModal', 'btnBriefGo']]) if (open(m)) { $(b).click(); return true; }
  if (open('weekModal')) return true; // é preciso escolher a verba
  if (open('startModal')) { if (!open('btnResume')) return false; $('btnResume').click(); return true; }
  if (open('inspectorCard')) { closeInspector(); return true; }
  openMenu();
  return true;
}

// gancho para testes automáticos (?teste)
if (location.search.includes('teste')) Object.defineProperty(window, '__ta', { get: () => ({ game, ui, city, cam, step, startGame, afterStart, worldToScreen, buildEdge, buildMotorway, session }) });

// PWA
const env = /** @type {any} */ (import.meta).env || {};
if ('serviceWorker' in navigator && !document.body.classList.contains('app') && !env.DEV && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {}));
}
