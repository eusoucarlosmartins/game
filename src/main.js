// main.js — liga tudo: tela, entrada, simulação, interface, som e salvamento.
import { TOOLS } from './config.js';
import { game, on } from './state.js';
import { setViewport, resetCamera, zoomCenter, follow as followCam, panBy } from './camera.js';
import { render, ui, burst, floatText, updateEffects } from './render.js';
import { attachInput } from './input.js';
import { step } from './sim.js';
import { startGame, weekPackages, choosePackage } from './setup.js';
import { rerouteAll } from './vehicles.js';
import { saveGame, loadGame, readSave, deleteSave } from './save.js';
import { audio, play, unlockAudio } from './audio.js';
import {
  $, toast, buildDock, selectTool, updateInventory, updateHud, updateSpeed, pick, openInspector, closeInspector,
  updateInspector, inspected, follow, updateStats, buildMenu, menu, modal, summary, showWeek, insets, bindTech, openTech,
} from './ui.js';
import { applyTech } from './tech.js';
import { RESIDENTIAL_TIERS } from './config.js';

if (/** @type {any} */ (window).__limpando) throw new Error('limpando o cache'); // o index.html recarrega

const canvas = /** @type {HTMLCanvasElement} */ ($('cityCanvas'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
/** @type {Set<string>} */
const keys = new Set();

// ---------- preferências do aparelho ----------
const PREFS = 'traffic-architect-prefs';
function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS) || '{}'); } catch { return {}; }
}
function savePrefs() {
  try { localStorage.setItem(PREFS, JSON.stringify({ dark: ui.dark, muted: audio.muted })); } catch { /* sem armazenamento */ }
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
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  document.body.classList.toggle('compact', w < 1000 || h < 520); // antes de medir as barras
  const { top, bottom } = insets();
  setViewport(w, h, dpr, top, bottom);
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
    saveGame();
  });
});
on('tech', (t) => {
  play('levelup');
  toast(`Pesquisa concluída: ${t.name}!`);
  updateHud();
});
on('gameover', (reason) => {
  play('alert');
  deleteSave();
  $('loseReason').textContent = reason;
  summary('loseSummary');
  modal('loseModal', true);
});
on('victory', () => {
  play('week');
  deleteSave();
  summary('winSummary');
  modal('winModal', true);
});

// ---------- partida ----------
/** Miolo da cidade: média dos prédios. */
function cityCenter() {
  const all = [...game.homes, ...game.factories, ...game.shops];
  if (!all.length) return undefined;
  return { x: all.reduce((s, b) => s + b.x, 0) / all.length + 0.5, y: all.reduce((s, b) => s + b.y, 0) / all.length + 0.5 };
}

function afterStart() {
  ['startModal', 'loseModal', 'winModal', 'weekModal', 'techModal'].forEach((m) => modal(m, false));
  applyTech();
  closeInspector();
  selectTool('road');
  updateInventory();
  updateSpeed();
  updateHud();
  resize();
  resetCamera(cityCenter());
}

function newCity() {
  unlockAudio();
  startGame({ mode: /** @type {any} */ (menu.mode), map: menu.map, scenarioId: menu.scenario });
  afterStart();
  toast('Arraste estradas ligando as casas à fábrica e ao mercado!');
}

function continueCity() {
  unlockAudio();
  if (!loadGame()) { toast('Não foi possível abrir a cidade salva.'); return; }
  afterStart();
  toast(`Bem-vindo de volta! Semana ${game.week}.`);
}

function openMenu() {
  const playing = game.running && !game.over;
  if (playing) { saveGame(); game.speed = 0; updateSpeed(); }
  $('btnResume').classList.toggle('hidden', !playing);
  $('btnContinue').classList.toggle('hidden', playing || !readSave());
  modal('startModal', true);
}

// ---------- botões ----------
$('btnStart').addEventListener('click', newCity);
$('btnContinue').addEventListener('click', continueCity);
$('btnResume').addEventListener('click', () => { modal('startModal', false); game.speed = 1; updateSpeed(); });
$('btnRetry').addEventListener('click', newCity);
$('btnLoseMenu').addEventListener('click', () => { modal('loseModal', false); openMenu(); });
$('btnWinMenu').addEventListener('click', () => { modal('winModal', false); menu.mode = 'scenarios'; openMenu(); });
$('btnMenu').addEventListener('click', openMenu);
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
  toast(ui.heatmap ? 'Mapa de calor ligado: vermelho = rua travada' : 'Mapa de calor desligado');
});
$('btnTheme').addEventListener('click', () => { ui.dark = !ui.dark; applyTheme(); savePrefs(); });
$('btnMute').addEventListener('click', () => { audio.muted = !audio.muted; applyMute(); savePrefs(); });
document.querySelectorAll('[data-proxy]').forEach((b) => b.addEventListener('click', () => $(/** @type {string} */ (/** @type {HTMLElement} */ (b).dataset.proxy)).click()));

// ---------- teclado ----------
window.addEventListener('keydown', (e) => {
  if (/** @type {HTMLElement} */ (e.target).closest('input, textarea')) return;
  const k = e.key.toLowerCase();
  keys.add(k);
  const tool = TOOLS.find((t) => t.key === e.key);
  if (tool) selectTool(tool.id);
  else if (k === 'backspace' || k === 'delete') selectTool('erase');
  else if (k === 't' && game.running) openTech();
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
  inspect: (wx, wy) => {
    const ent = pick(wx, wy);
    if (ent) openInspector(ent);
    else if (inspected) closeInspector();
    return Boolean(ent);
  },
});

// salva ao sair do app ou trocar de aba
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
window.addEventListener('pagehide', () => saveGame());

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
      updateHud();
      updateInspector();
    }
    updateStats(raw);
    saveTimer += raw;
    if (saveTimer > 20) { saveTimer = 0; saveGame(); }
    render(ctx);
  } catch (err) {
    console.error(err);
  }
  requestAnimationFrame(frame);
}

// ---------- início ----------
const prefs = loadPrefs();
ui.dark = prefs.dark ?? window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
audio.muted = Boolean(prefs.muted);
applyTheme();
applyMute();
buildDock();
buildMenu();
bindTech();
selectTool('road');
startGame({ mode: 'creative', map: 'valley' }); // cidade de fundo atrás do menu
game.running = false;
resize();
openMenu();
requestAnimationFrame(frame);

// PWA
const env = /** @type {any} */ (import.meta).env || {};
if ('serviceWorker' in navigator && !env.DEV && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
