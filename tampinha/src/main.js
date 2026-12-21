// main.js — telas, mira, barra de força, vez de cada um e a corrida na tela.
import { TRACKS, SURFACES } from './tracks.js';
import { newRace, flick, step, standings, goal, rng } from './race.js';
import { pointAt } from './track.js';
import { newMeter, updateMeter, tapMeter, METER } from './meter.js';
import { cpuShot, LEVELS } from './ai.js';
import { render, layout, toWorld, cam } from './render.js';
import { play, unlock, sound } from './sound.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($('game'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));

// ---------- jogadores e pista ----------
const COLORS = ['#ef4444', '#2563eb', '#16a34a', '#f59e0b', '#a855f7', '#0ea5e9', '#ec4899', '#111827'];
const EMBLEMS = ['🏎️', '⭐', '⚽', '🚀', '🐯', '🦈', '⚡', '🔥', '🐸', '👑'];
const TYPES = [['human', '🙂 Pessoa'], ['cpu0', '🤖 Fácil'], ['cpu1', '🤖 Médio'], ['cpu2', '🤖 Difícil'], ['off', '✖ Ninguém']];
const PREFS = 'tampinha-prefs';
const prefs = (() => {
  const def = {
    track: 'calcada', easy: false,
    players: [
      { type: 'human', name: 'Jogador 1', color: 0, emblem: 0 },
      { type: 'cpu1', name: 'Robô Zé', color: 1, emblem: 1 },
      { type: 'off', name: 'Jogador 3', color: 2, emblem: 2 },
      { type: 'off', name: 'Jogador 4', color: 3, emblem: 3 },
    ],
  };
  try { return { ...def, ...JSON.parse(localStorage.getItem(PREFS) || '{}') }; } catch { return def; }
})();
const savePrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* */ } };

function renderSetup() {
  const box = $('players');
  box.innerHTML = '';
  prefs.players.forEach((p, i) => {
    const row = document.createElement('div');
    row.className = `pl${p.type === 'off' ? ' off' : ''}`;
    const cap = document.createElement('button');
    cap.type = 'button'; cap.className = 'cap';
    cap.style.setProperty('--c', COLORS[p.color]);
    cap.textContent = EMBLEMS[p.emblem];
    cap.setAttribute('aria-label', 'Trocar a tampinha');
    // toque troca o desenho; a cada volta completa troca a cor
    cap.addEventListener('click', () => {
      play('click');
      p.emblem = (p.emblem + 1) % EMBLEMS.length;
      if (p.emblem === 0) p.color = (p.color + 1) % COLORS.length;
      savePrefs(); renderSetup();
    });
    const name = document.createElement('input');
    name.value = p.name; name.maxLength = 12; name.setAttribute('aria-label', `Nome do jogador ${i + 1}`);
    name.addEventListener('input', () => { p.name = name.value; savePrefs(); });
    const sel = document.createElement('select');
    for (const [v, t] of TYPES) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); }
    sel.value = p.type;
    sel.addEventListener('change', () => { p.type = sel.value; savePrefs(); renderSetup(); });
    row.append(cap, name, sel);
    box.appendChild(row);
  });
  const tl = $('trackList');
  tl.innerHTML = '';
  for (const t of TRACKS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `trk${prefs.track === t.id ? ' on' : ''}`;
    const S = SURFACES[t.surface];
    b.style.background = `linear-gradient(160deg, ${S.color}, ${S.dark})`;
    b.innerHTML = `<span class="e"></span><b></b><small></small>`;
    /** @type {HTMLElement} */ (b.querySelector('.e')).textContent = t.emoji;
    /** @type {HTMLElement} */ (b.querySelector('b')).textContent = t.name;
    /** @type {HTMLElement} */ (b.querySelector('small')).textContent = t.desc;
    b.addEventListener('click', () => { play('click'); prefs.track = t.id; savePrefs(); renderSetup(); });
    tl.appendChild(b);
  }
  /** @type {HTMLInputElement} */ ($('easyMeter')).checked = !!prefs.easy;
}
$('easyMeter').addEventListener('change', () => { prefs.easy = /** @type {HTMLInputElement} */ ($('easyMeter')).checked; savePrefs(); });

// ---------- corrida ----------
/** @type {import('./race.js').Race | null} */
let race = null;
let meter = newMeter();
let aim = 0;
/** @type {{ kind: string, x: number, y: number, age: number, life: number, text?: string, color?: string }[]} */
let fx = [];
let cpuT = 0;
/** @type {{ angle: number, power: number, dev: number } | null} */
let cpuPlan = null;
let overview = false;
const rnd = rng(Date.now() % 1e9);

const show = (/** @type {string | null} */ id) => {
  for (const s of ['scrTitle', 'scrEnd']) $(s).classList.toggle('hidden', s !== id);
  $('hud').classList.toggle('hidden', id !== null);
  $('shoot').classList.toggle('hidden', id !== null);
};
let toastT = 0;
function toast(/** @type {string} */ text, ms = 1800) {
  const el = $('toast'); el.textContent = text; el.classList.remove('hidden');
  clearTimeout(toastT); toastT = window.setTimeout(() => el.classList.add('hidden'), ms);
}

/**
 * Desfaz o zoom do iPhone (ele aumenta a página ao tocar num campo de texto e
 * não volta sozinho). Tira o foco do campo e reaplica a configuração da tela.
 */
function resetZoom() {
  const el = /** @type {HTMLElement | null} */ (document.activeElement);
  if (el && el.blur) el.blur();
  const meta = document.querySelector('meta[name=viewport]');
  if (!meta) return;
  const base = 'width=device-width, initial-scale=1.0, viewport-fit=cover';
  meta.setAttribute('content', `${base}, maximum-scale=1.0`);
  setTimeout(() => { meta.setAttribute('content', `${base}, maximum-scale=1.0, user-scalable=no`); resize(); }, 60);
}

function startRace() {
  resetZoom();
  const active = prefs.players.filter((p) => p.type !== 'off');
  if (!active.length) { toast('Escolha pelo menos um jogador!'); return; }
  const def = TRACKS.find((t) => t.id === prefs.track) || TRACKS[0];
  race = newRace(def, active.map((p, i) => ({ name: p.name.trim() || `Jogador ${i + 1}`, color: COLORS[p.color], emblem: EMBLEMS[p.emblem], cpu: p.type.startsWith('cpu') ? 1 + Number(p.type.slice(3)) : 0 })), Date.now() % 1e9);
  fx = [];
  const c = race.caps[0];
  cam.x = c.x; cam.y = c.y;
  newTurn();
  show(null);
  toast(`${def.emoji} ${def.name}: ${SURFACES[def.surface].name}! ${def.laps > 1 ? def.laps + ' voltas' : '1 volta'}.`, 2600);
}

function newTurn() {
  if (!race) return;
  meter = newMeter(!!prefs.easy);
  const c = race.caps[race.turn];
  const p = pointAt(race.T, c.s + 6);
  aim = Math.atan2(p.y - c.y, p.x - c.x);
  cpuPlan = null;
  cpuT = c.cpu ? 0.7 : 0;
  overview = false;
  hud();
}

function shoot() {
  if (!race || race.phase !== 'aim') return;
  const ready = tapMeter(meter);
  if (meter.phase === 'power') play('tick');
  if (meter.phase === 'accuracy' && !ready) play('power');
  if (ready || meter.phase === 'done') fire();
}

function fire() {
  if (!race) return;
  const c = race.caps[race.turn];
  flick(race, aim, meter.power, meter.dev);
  play('flick');
  const txt = meter.hit === 'perfeito' ? ['Perfeito!', '#4ade80'] : meter.hit === 'quase' ? ['Quase!', '#fde047'] : ['Torto!', '#f87171'];
  if (meter.hit === 'perfeito') play('perfect');
  fx.push({ kind: 'text', x: c.x, y: c.y - 1, age: 0, life: 1.2, text: txt[0], color: txt[1] });
}

/** Barra da mira/força. */
function drawMeter() {
  const range = 1 - METER.miss; // da esquerda (passou do verde) até força máxima
  const pos = (/** @type {number} */ v) => `${((v - METER.miss) / range) * 100}%`;
  const z = $('zoneGreen');
  z.style.left = pos(-meter.green); z.style.width = `${((meter.green * 2) / range) * 100}%`;
  $('meterNeedle').style.left = pos(meter.phase === 'idle' ? 0 : meter.needle);
  const lock = $('meterLock');
  lock.style.display = meter.phase === 'accuracy' || meter.phase === 'done' ? 'block' : 'none';
  lock.style.left = pos(meter.power);
  const cpu = race && race.caps[race.turn].cpu;
  const btn = /** @type {HTMLButtonElement} */ ($('btnFlick'));
  btn.disabled = !race || race.phase !== 'aim' || !!cpu;
  btn.textContent = meter.phase === 'idle' ? '👆 Peteleco!' : meter.phase === 'power' ? '💪 Força!' : '🎯 Mira!';
  $('shootHint').textContent = !race || race.phase !== 'aim' ? 'Lá vai…' : cpu ? `${race.caps[race.turn].name} está pensando… 🤔`
    : meter.phase === 'idle' ? 'Arraste na tela para mirar ↻ e toque em Peteleco'
      : meter.phase === 'power' ? 'Toque para escolher a FORÇA' : 'Agora toque quando a agulha passar no VERDE!';
}

let hudKey = '';
function hud() {
  if (!race) return;
  const R = race;
  const c = R.caps[R.turn];
  const g = goal(R);
  const key = `${R.turn}|${R.caps.map((q) => Math.round((q.progress / g) * 50)).join(',')}`;
  if (key === hudKey) return;
  hudKey = key;
  $('hudTurn').textContent = `Vez de ${c.emblem} ${c.name}`;
  const bars = $('raceBars');
  bars.innerHTML = '';
  R.caps.forEach((q, i) => {
    const row = document.createElement('div');
    row.className = `rb${i === R.turn ? ' now' : ''}`;
    row.innerHTML = '<i></i><span class="bar"><span></span></span>';
    /** @type {HTMLElement} */ (row.querySelector('i')).textContent = q.emblem;
    const fill = /** @type {HTMLElement} */ (row.querySelector('.bar span'));
    fill.style.width = `${Math.max(0, Math.min(100, (q.progress / g) * 100))}%`;
    fill.style.background = q.color;
    bars.appendChild(row);
  });
}

/** Eventos da corrida → sons e efeitos. @param {import('./race.js').Race} R */
function react(R) {
  for (const e of R.events) {
    const cap = e.i !== undefined ? R.caps[e.i] : null;
    if (e.e === 'hit') { play('hit'); fx.push({ kind: 'dust', x: /** @type {number} */ (e.x), y: /** @type {number} */ (e.y), age: 0, life: 0.5 }); }
    else if (e.e === 'stone') { play('stone'); fx.push({ kind: 'dust', x: /** @type {number} */ (e.x), y: /** @type {number} */ (e.y), age: 0, life: 0.5 }); }
    else if (e.e === 'out' && cap) { play('out'); fx.push({ kind: 'text', x: /** @type {number} */ (e.x), y: /** @type {number} */ (e.y), age: 0, life: 1.4, text: 'Saiu! 😱', color: '#f87171' }); if (navigator.vibrate) navigator.vibrate(100); }
    else if (e.e === 'back' && cap) { play('back'); toast(cap.cpN ? `${cap.emblem} ${cap.name} saiu da pista e voltou para a bandeirinha ${cap.cpN % (R.checkpoints.length + 1) || 'da largada'} 🚩` : `${cap.emblem} ${cap.name} saiu da pista e voltou para a largada.`, 2400); }
    else if (e.e === 'checkpoint' && cap) { play('perfect'); toast(`🚩 ${cap.emblem} ${cap.name} passou a bandeirinha ${cap.cpN % (R.checkpoints.length + 1) || 'da largada'}!`); }
    else if (e.e === 'turn') { play('turn'); newTurn(); }
    else if (e.e === 'end') { play('finish'); setTimeout(endScreen, 1200); }
  }
  R.events.length = 0;
}

function endScreen() {
  if (!race) return;
  const R = race;
  const st = standings(R);
  $('endTitle').textContent = `${R.caps[R.winner].emblem} ${R.caps[R.winner].name} venceu!`;
  const list = $('podium');
  list.innerHTML = '';
  const g = goal(R);
  st.forEach((o, k) => {
    const li = document.createElement('li');
    li.innerHTML = '<span class="pos"></span><span class="cap"></span><span class="nm"></span><small></small>';
    /** @type {HTMLElement} */ (li.querySelector('.pos')).textContent = ['🥇', '🥈', '🥉', '4º'][k] || `${k + 1}º`;
    const cp = /** @type {HTMLElement} */ (li.querySelector('.cap'));
    cp.style.setProperty('--c', o.c.color); cp.textContent = o.c.emblem;
    /** @type {HTMLElement} */ (li.querySelector('.nm')).textContent = o.c.name;
    /** @type {HTMLElement} */ (li.querySelector('small')).textContent = k === 0 ? `${o.c.shots} petelecos` : `${Math.round(Math.min(1, o.p / g) * 100)}% da pista`;
    list.appendChild(li);
  });
  show('scrEnd');
}

// ---------- mira com o dedo ----------
let aiming = false;
canvas.addEventListener('pointerdown', (e) => { aiming = true; aimAt(e); });
canvas.addEventListener('pointermove', (e) => { if (aiming) aimAt(e); });
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { aiming = false; });
/** @param {PointerEvent} e */
function aimAt(e) {
  if (!race || race.phase !== 'aim' || race.caps[race.turn].cpu || meter.phase !== 'idle') return;
  const c = race.caps[race.turn];
  const w = toWorld(e.clientX, e.clientY);
  if (Math.hypot(w.x - c.x, w.y - c.y) < 0.4) return;
  aim = Math.atan2(w.y - c.y, w.x - c.x);
  overview = false;
}
$('btnFlick').addEventListener('pointerdown', (e) => { e.preventDefault(); shoot(); });
window.addEventListener('keydown', (e) => {
  if (!race || $('hud').classList.contains('hidden')) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); shoot(); }
  else if (e.key === 'ArrowLeft' && meter.phase === 'idle') aim -= 0.06;
  else if (e.key === 'ArrowRight' && meter.phase === 'idle') aim += 0.06;
});
$('btnView').addEventListener('click', () => { overview = !overview; });

// ---------- computador ----------
/** @param {number} dt */
function cpuThink(dt) {
  if (!race || race.phase !== 'aim') return;
  const c = race.caps[race.turn];
  if (!c.cpu) return;
  cpuT -= dt;
  if (cpuT > 0) return;
  if (!cpuPlan) {
    cpuPlan = cpuShot(race, LEVELS[c.cpu - 1], rnd);
    cpuT = 0.6;
    return;
  }
  // gira a mira até o alvo, depois "bate"
  const d = Math.atan2(Math.sin(cpuPlan.angle - aim), Math.cos(cpuPlan.angle - aim));
  aim += Math.sign(d) * Math.min(Math.abs(d), dt * 3);
  if (Math.abs(d) < 0.01) {
    meter.power = cpuPlan.power;
    meter.dev = cpuPlan.dev;
    meter.hit = Math.abs(cpuPlan.dev) < 0.02 ? 'perfeito' : Math.abs(cpuPlan.dev) < 0.1 ? 'quase' : 'torto';
    meter.phase = 'done';
    aim = cpuPlan.angle;
    fire();
  }
}

// ---------- laço ----------
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  layout(innerWidth, innerHeight, dpr);
}
window.addEventListener('resize', resize);
resize();
// se a página ficar com zoom durante a corrida, desfaz
window.visualViewport?.addEventListener('resize', () => {
  const typing = /** @type {HTMLElement | null} */ (document.activeElement)?.closest?.('input, select');
  if (!typing && (window.visualViewport?.scale || 1) > 1.01) resetZoom();
});

let last = performance.now();
function frame(/** @type {number} */ now) {
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  if (race && !$('hud').classList.contains('hidden') && $('modal').classList.contains('hidden')) {
    const R = race;
    if (R.phase === 'aim') {
      updateMeter(meter, dt);
      if (meter.phase === 'done') fire(); // a agulha passou do ponto
      cpuThink(dt);
    } else if (R.phase === 'moving') {
      step(R, dt);
      for (const c of R.caps) {
        const sp = Math.hypot(c.vx, c.vy);
        if (sp > 0.5) { /** @type {any} */ (c).spin = (/** @type {any} */ (c).spin || 0) + sp * dt * 1.4; if (Math.random() < 0.5) fx.push({ kind: 'trail', x: c.x, y: c.y, age: 0, life: 0.6 }); }
      }
    }
    react(R);
    hud();
    drawMeter();
  }
  for (const f of fx) f.age += dt;
  fx = fx.filter((f) => f.age < f.life);
  if (race) {
    const R = race;
    // a câmera segue a tampinha que está andando (ou a da vez)
    let follow = R.caps[R.turn];
    if (R.phase === 'moving') follow = R.caps.reduce((a, b) => (Math.hypot(b.vx, b.vy) > Math.hypot(a.vx, a.vy) ? b : a), follow);
    let fpos = { x: follow.x, y: follow.y };
    if (R.phase === 'aim' && !overview) fpos = { x: follow.x + Math.cos(aim) * 2.5, y: follow.y + Math.sin(aim) * 2.5 };
    const B = R.T.bounds;
    if (overview) {
      fpos = { x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2 };
      cam.z += (Math.min(innerWidth / (B.x1 - B.x0), innerHeight / (B.y1 - B.y0)) - cam.z) * Math.min(1, dt * 6);
    } else cam.z += (Math.max(18, Math.min(42, Math.min(innerWidth, innerHeight) / 13)) - cam.z) * Math.min(1, dt * 6);
    render(ctx, R, { aim: R.caps[R.turn].cpu && !cpuPlan ? null : aim, power: meter.phase === 'idle' ? 0.5 : meter.phase === 'power' ? meter.needle : meter.power, fx, t: now / 1000, follow: fpos, dt });
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- botões ----------
document.addEventListener('pointerdown', unlock, { capture: true });
// iPhone: toques rápidos no botão (3 toques do peteleco) e pinça não podem dar zoom
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
let lastTouch = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  // só na corrida (botão de peteleco e pista); nos menus o toque segue normal
  if (now - lastTouch < 350 && /** @type {HTMLElement} */ (e.target).closest('#shoot, #game')) e.preventDefault();
  lastTouch = now;
}, { passive: false });
$('btnGo').addEventListener('click', () => { play('click'); startRace(); });
$('btnAgain').addEventListener('click', () => { play('click'); startRace(); });
$('btnSetup').addEventListener('click', () => { resetZoom(); renderSetup(); show('scrTitle'); });
$('btnMenu').addEventListener('click', () => {
  const m = $('modal');
  $('modalBody').innerHTML = '<h2>Pausa</h2><button type="button" class="big" id="mGo">▶ Continuar</button><button type="button" class="big" id="mRe" style="background:#2563eb;box-shadow:0 6px 0 #1e40af">↺ Recomeçar</button><button type="button" class="link" id="mOut">Trocar pista ou jogadores</button><br><button type="button" class="link" id="mSnd"></button>';
  const snd = $('mSnd');
  snd.textContent = sound.muted ? '🔇 Ligar o som' : '🔊 Desligar o som';
  m.classList.remove('hidden');
  $('mGo').addEventListener('click', () => m.classList.add('hidden'));
  $('mRe').addEventListener('click', () => { m.classList.add('hidden'); startRace(); });
  $('mOut').addEventListener('click', () => { m.classList.add('hidden'); race = null; renderSetup(); show('scrTitle'); });
  snd.addEventListener('click', () => { sound.muted = !sound.muted; snd.textContent = sound.muted ? '🔇 Ligar o som' : '🔊 Desligar o som'; });
});
renderSetup();

if (location.search.includes('teste')) Object.defineProperty(window, '__tam', { get: () => ({ race, meter, aim }) });

const env = /** @type {any} */ (import.meta).env || {};
if ('serviceWorker' in navigator && !env.DEV && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {}));
}
