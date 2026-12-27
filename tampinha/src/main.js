// main.js — telas, mira, barra de força, vez de cada um e a corrida na tela.
import { TRACKS, SURFACES } from './tracks.js';
import { newRace, flick, step, standings, goal, rng, finishReview, finishRest } from './race.js';
import { pointAt } from './track.js';
import { newMeter, updateMeter, tapMeter, METER } from './meter.js';
import { cpuShot, LEVELS } from './ai.js';
import { GROUPS, packDef } from './packs.js';
import { CUPS, CARS, POINTS, newChamp, addResult, table, gridOrder, finished, champTrack } from './champ.js';
import { stage, STAGES, WORLD_LIST, UPGRADES, MAX_LEVEL, upgradeCost, upgradeEffects, reward } from './campaign.js';
import { render, layout, toWorld, cam } from './render.js';
import { createScene } from './scene.js';
import { picture, under } from '../../comum/cena.js';
import { play, unlock, sound } from './sound.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($('game'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
// a corrida em 3D fica por baixo; sem 3D no aparelho (ou por escolha), vale o desenho clássico
const image = picture('tampinha-imagem');
/** @type {ReturnType<typeof createScene> | null} */
let view3 = null;
if (image.value !== 9) { const cv = under(canvas); try { view3 = createScene(cv, image.value); document.body.classList.add('em3d'); } catch { cv.remove(); } }
/** corrida de enfeite, atrás do menu @type {any} */
let demo = null;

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
  // abas: Clássicas, Praia, Brasil, Rally e Fórmula 1
  const tabs = $('trackTabs');
  tabs.innerHTML = '';
  for (const g of GROUPS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `ttab${(prefs.group || 'classicas') === g.id ? ' on' : ''}`;
    b.textContent = `${g.emoji} ${g.name}`;
    b.addEventListener('click', () => { play('click'); prefs.group = g.id; savePrefs(); renderSetup(); });
    tabs.appendChild(b);
  }
  const tl = $('trackList');
  tl.innerHTML = '';
  for (const t of groupTracks(prefs.group || 'classicas')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `trk${prefs.track === t.id ? ' on' : ''}`;
    const S = SURFACES[t.surface];
    b.style.background = `linear-gradient(160deg, ${S.color}, ${S.dark})`;
    if (['areia', 'neve'].includes(t.surface)) b.style.color = '#1c1917';
    b.innerHTML = `<span class="e"></span><b></b><small></small><span class="feat"></span>`;
    /** @type {HTMLElement} */ (b.querySelector('.e')).textContent = t.emoji;
    /** @type {HTMLElement} */ (b.querySelector('.feat')).textContent = features(t);
    /** @type {HTMLElement} */ (b.querySelector('b')).textContent = t.name;
    /** @type {HTMLElement} */ (b.querySelector('small')).textContent = t.desc;
    b.addEventListener('click', () => { play('click'); prefs.track = t.id; savePrefs(); renderSetup(); });
    tl.appendChild(b);
  }
  /** @type {HTMLInputElement} */ ($('easyMeter')).checked = !!prefs.easy;
}
$('easyMeter').addEventListener('change', () => { prefs.easy = /** @type {HTMLInputElement} */ ($('easyMeter')).checked; savePrefs(); });

/** Pistas de um grupo (as clássicas já vêm prontas). @param {string} id */
function groupTracks(id) {
  if (id === 'classicas') return TRACKS;
  const g = GROUPS.find((q) => q.id === id);
  return g ? g.list.map((pt) => packDef(pt, g.id)) : TRACKS;
}
/** @param {string} id */
function trackById(id) {
  for (const g of GROUPS) for (const t of groupTracks(g.id)) if (t.id === id) return t;
  return TRACKS[0];
}
/** Ícones do que a pista tem (pisos, subida, salto…). @param {import('./tracks.js').TrackDef} t */
function features(t) {
  const set = new Set([t.surface, ...(t.segments || []).map((g) => g.surface), ...(t.patches || []).map((p) => p.surface)]);
  const icon = { asfalto: '⬛', barro: '🟫', grama: '🟩', lama: '💦', areia: '🏖️', cascalho: '🪨', neve: '❄️' };
  let out = [...set].map((k) => icon[/** @type {keyof typeof icon} */ (k)]).join('');
  if ((t.slopes || []).some((g) => g.grade > 0)) out += ' ⬆️';
  if ((t.slopes || []).some((g) => g.grade < 0)) out += '⬇️';
  if ((t.jumps || []).length) out += ' 🛫';
  if ((t.stones || []).length) out += ' 🪨';
  return out;
}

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
  for (const s of ['scrTitle', 'scrFree', 'scrCamp', 'scrShop', 'scrEnd', 'scrChamp', 'scrTable']) $(s).classList.toggle('hidden', s !== id);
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
  camp.stage = 0;
  champ.active = false;
  const active = prefs.players.filter((p) => p.type !== 'off');
  if (!active.length) { toast('Escolha pelo menos um jogador!'); return; }
  const def = trackById(prefs.track);
  race = newRace(def, active.map((p, i) => ({ name: p.name.trim() || `Jogador ${i + 1}`, color: COLORS[p.color], emblem: EMBLEMS[p.emblem], cpu: p.type.startsWith('cpu') ? 1 + Number(p.type.slice(3)) : 0 })), Date.now() % 1e9);
  race.review = true;
  race.until = 'humans';
  fx = [];
  const c = race.caps[0];
  cam.x = c.x; cam.y = c.y;
  newTurn();
  show(null);
  toast(`${def.emoji} ${def.name}: ${SURFACES[def.surface].name}! ${def.laps > 1 ? def.laps + ' voltas' : '1 volta'}.`, 2600);
}

function newTurn() {
  if (!race) return;
  const cap0 = race.caps[race.turn];
  meter = camp.stage && !cap0.cpu ? newMeter(false, upgradeEffects(camp.save.up)) : newMeter(!!prefs.easy);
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
  rec = []; recT = 0; outAt = null;
  const c = race.caps[race.turn];
  flick(race, aim, meter.power, meter.dev, meter.curl || 0);
  play('flick');
  const txt = meter.hit === 'perfeito' ? ['Perfeito!', '#4ade80'] : meter.hit === 'curva-esq' ? ['↶ Efeito!', '#4ade80'] : meter.hit === 'curva-dir' ? ['Efeito! ↷', '#4ade80'] : meter.hit === 'quase' ? ['Quase!', '#fde047'] : ['Torto!', '#f87171'];
  if (meter.hit === 'perfeito' || meter.hit.startsWith('curva')) play('perfect');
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
    else if (e.e === 'out' && cap) { if (!outAt) outAt = { i: /** @type {number} */ (e.i), t: recT, x: /** @type {number} */ (e.x), y: /** @type {number} */ (e.y) }; play('out'); fx.push({ kind: 'text', x: /** @type {number} */ (e.x), y: /** @type {number} */ (e.y), age: 0, life: 1.4, text: 'Saiu! 😱', color: '#f87171' }); if (navigator.vibrate) navigator.vibrate(100); }
    else if (e.e === 'back' && cap) { play('back'); toast(cap.cpN ? `${cap.emblem} ${cap.name} saiu da pista e voltou para a bandeirinha ${cap.cpN % (R.checkpoints.length + 1) || 'da largada'} 🚩` : `${cap.emblem} ${cap.name} saiu da pista e voltou para a largada.`, 2400); }
    else if (e.e === 'checkpoint' && cap) { play('perfect'); toast(`🚩 ${cap.emblem} ${cap.name} passou a bandeirinha ${cap.cpN % (R.checkpoints.length + 1) || 'da largada'}!`); }
    else if (e.e === 'turn') {
      // contra o relógio: acabaram os petelecos
      if (camp.stage && camp.st && camp.st.kind === 'relogio' && R.caps[0].shots >= camp.st.maxShots) { R.phase = 'end'; play('out'); setTimeout(endScreen, 900); continue; }
      play('turn'); newTurn();
    }
    else if (e.e === 'placed' && cap) {
      const pos = /** @type {number} */ (e.pos);
      const medal = ['🥇', '🥈', '🥉'][pos - 1] || `${pos}º`;
      if (!cap.cpu) play('finish');
      toast(`${medal} ${cap.emblem} ${cap.name} chegou em ${pos}º lugar!${R.caps.some((q) => !q.done && !q.cpu) ? ' A corrida continua para quem falta.' : ''}`, 3200);
    }
    else if (e.e === 'end') { play('finish'); setTimeout(endScreen, 1200); }
  }
  R.events.length = 0;
}

/** Classificação final em texto (ordem de chegada). @param {import('./race.js').Race} R */
function finishNote(R) {
  const st = standings(R);
  if (st.length < 2) return '';
  return `Chegada: ${st.map((o, k) => `${k + 1}º ${o.c.emblem}${o.c.done ? '' : ' (não chegou)'}`).join(' · ')}`;
}

function endScreen() {
  if (!race) return;
  const R = race;
  // as pessoas já chegaram: o computador que falta termina a corrida rapidinho
  finishRest(R, (Q) => {
    const c = Q.caps[Q.turn];
    return cpuShot(Q, c.skill || LEVELS[Math.max(0, c.cpu - 1)], rnd, true);
  });
  if (champ.active) { champEnd(R); return; }
  if (camp.stage) { campEnd(R); return; }
  $('btnEndShop').classList.add('hidden');
  const note = finishNote(R);
  $('earn').classList.toggle('hidden', !note);
  $('earn').textContent = note;
  $('btnNextStage').classList.add('hidden');
  $('btnAgain').textContent = '🔁 Correr de novo';
  $('btnSetup').textContent = 'Trocar pista ou jogadores';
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

// ---------- campanha ----------
const CAMP = 'tampinha-campanha';
const camp = {
  stage: 0,
  /** @type {import('./campaign.js').Stage | null} */
  st: null,
  save: (() => {
    const def = { coins: 0, stars: /** @type {Record<string, number>} */ ({}), up: /** @type {Record<string, number>} */ ({}), name: 'Eu', color: 0, emblem: 0 };
    try { return { ...def, ...JSON.parse(localStorage.getItem(CAMP) || '{}') }; } catch { return def; }
  })(),
};
const saveCamp = () => { try { localStorage.setItem(CAMP, JSON.stringify(camp.save)); } catch { /* */ } };
const starsOf = (/** @type {number} */ n) => camp.save.stars[n] || 0;
const unlocked = (/** @type {number} */ n) => n === 1 || starsOf(n - 1) > 0;
const totalStars = () => Object.values(camp.save.stars).reduce((a, b) => a + b, 0);
const KIND_ICON = { corrida: '🏁', relogio: '⏱️', chefe: '👑' };
let shopReturn = 0;

function renderTitle() {
  const done = Object.keys(camp.save.stars).length;
  $('campInfo').textContent = done ? `${done} de ${STAGES} fases · ${totalStars()} ★ · 🪙 ${camp.save.coins}` : '40 fases, moedas e oficina';
}

function renderCamp() {
  $('campCoins').textContent = `🪙 ${camp.save.coins}`;
  const box = $('worlds');
  box.innerHTML = '';
  let next = 1;
  while (next < STAGES && starsOf(next) > 0) next++;
  WORLD_LIST.forEach((W, w) => {
    const sec = document.createElement('div');
    sec.className = 'world';
    const got = Array.from({ length: 10 }, (_, k) => starsOf(w * 10 + k + 1)).reduce((a, b) => a + b, 0);
    sec.innerHTML = '<h3><span></span><small></small></h3><div class="stages"></div>';
    /** @type {HTMLElement} */ (sec.querySelector('h3 span')).textContent = `${W.emoji} ${W.name}`;
    /** @type {HTMLElement} */ (sec.querySelector('h3 small')).textContent = `${got}/30 ★`;
    const grid = /** @type {HTMLElement} */ (sec.querySelector('.stages'));
    const S = SURFACES[W.surface];
    for (let k = 1; k <= 10; k++) {
      const n = w * 10 + k;
      const st = stage(n);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `st${n === next && unlocked(n) ? ' next' : ''}`;
      b.style.background = st.kind === 'chefe' ? 'linear-gradient(160deg, #7c3aed, #4c1d95)' : `linear-gradient(160deg, ${S.color}, ${S.dark})`;
      b.disabled = !unlocked(n);
      const sc = starsOf(n);
      b.innerHTML = `<i>${KIND_ICON[st.kind]}</i>${n}<small>${unlocked(n) ? '★'.repeat(sc) + '☆'.repeat(3 - sc) : '🔒'}</small>`;
      b.setAttribute('aria-label', `Fase ${n}`);
      b.addEventListener('click', () => { play('click'); stageIntro(n); });
      grid.appendChild(b);
    }
    box.appendChild(sec);
  });
}

function renderShop() {
  $('shopCoins').textContent = `🪙 ${camp.save.coins}`;
  const cap = $('myCap');
  cap.style.setProperty('--c', COLORS[camp.save.color]);
  cap.textContent = EMBLEMS[camp.save.emblem];
  /** @type {HTMLInputElement} */ ($('myName')).value = camp.save.name;
  const list = $('upgrades');
  list.innerHTML = '';
  for (const u of UPGRADES) {
    const lvl = camp.save.up[u.id] || 0;
    const row = document.createElement('div');
    row.className = 'up';
    row.innerHTML = '<span class="ic"></span><span><b></b><small></small><span class="dots"></span></span><button type="button" class="buy"></button>';
    /** @type {HTMLElement} */ (row.querySelector('.ic')).textContent = u.icon;
    /** @type {HTMLElement} */ (row.querySelector('b')).textContent = u.name;
    /** @type {HTMLElement} */ (row.querySelector('small')).textContent = `${u.desc} (cada nível: ${u.per})`;
    const dots = /** @type {HTMLElement} */ (row.querySelector('.dots'));
    for (let i = 0; i < MAX_LEVEL; i++) { const d = document.createElement('i'); if (i < lvl) d.className = 'on'; dots.appendChild(d); }
    const buy = /** @type {HTMLButtonElement} */ (row.querySelector('.buy'));
    if (lvl >= MAX_LEVEL) { buy.textContent = 'Máximo ✔'; buy.disabled = true; }
    else {
      const cost = upgradeCost(lvl);
      buy.textContent = `🪙 ${cost}`;
      buy.disabled = camp.save.coins < cost;
      buy.addEventListener('click', () => {
        if (camp.save.coins < cost) return;
        camp.save.coins -= cost;
        camp.save.up[u.id] = lvl + 1;
        saveCamp(); play('perfect'); renderShop();
      });
    }
    list.appendChild(row);
  }
}
$('myCap').addEventListener('click', () => {
  camp.save.emblem = (camp.save.emblem + 1) % EMBLEMS.length;
  if (camp.save.emblem === 0) camp.save.color = (camp.save.color + 1) % COLORS.length;
  saveCamp(); renderShop();
});
$('myName').addEventListener('input', () => { camp.save.name = /** @type {HTMLInputElement} */ ($('myName')).value; saveCamp(); });

/** @param {number} n */
function stageIntro(n) {
  const st = stage(n);
  const m = $('modal');
  const body = $('modalBody');
  body.innerHTML = '';
  const add = (/** @type {string} */ tag, /** @type {string} */ text, cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; body.appendChild(e); return e; };
  add('p', `Fase ${n} de ${STAGES} · ${KIND_ICON[st.kind]} ${st.kind === 'chefe' ? 'Desafio' : st.kind === 'relogio' ? 'Contra o relógio' : 'Corrida'}`, 'found');
  add('h2', st.name);
  add('p', st.goal).style.fontWeight = '700';
  const list = document.createElement('div');
  list.className = 'intro-list';
  const S = SURFACES[st.def.surface];
  const extra = [(st.def.stones || []).length ? `🪨 ${(st.def.stones || []).length} pedrinhas` : '', (st.def.patches || []).some((p) => p.surface === 'lama') ? '💦 poças de lama' : '', (st.def.patches || []).some((p) => p.surface === 'barro') ? '🟫 trechos de barro' : ''].filter(Boolean).join(' · ');
  for (const line of [`Piso: ${S.name}${extra ? ` · ${extra}` : ''}`, `⭐⭐ com até ${st.par} petelecos · ⭐⭐⭐ sem sair da pista`, st.rivals.length ? `Rivais: ${st.rivals.map((r) => `${r.emblem} ${r.name}`).join(', ')}` : 'Sozinho contra o relógio']) {
    const d = document.createElement('div'); d.textContent = line; list.appendChild(d);
  }
  body.appendChild(list);
  const shop = document.createElement('button');
  shop.type = 'button'; shop.className = 'big shopbtn'; shop.textContent = `🔧 Oficina (🪙 ${camp.save.coins})`;
  shop.addEventListener('click', () => { m.classList.add('hidden'); shopReturn = n; renderShop(); show('scrShop'); });
  body.appendChild(shop);
  const go = document.createElement('button');
  go.type = 'button'; go.className = 'big'; go.textContent = '🏁 Correr!';
  go.addEventListener('click', () => { m.classList.add('hidden'); startStage(n); });
  const back = document.createElement('button');
  back.type = 'button'; back.className = 'link'; back.textContent = 'Voltar';
  back.addEventListener('click', () => m.classList.add('hidden'));
  body.append(go, back);
  m.classList.remove('hidden');
}

/** @param {number} n */
function startStage(n) {
  resetZoom();
  champ.active = false;
  const st = stage(n);
  camp.stage = n;
  camp.st = st;
  const e = upgradeEffects(camp.save.up);
  const me = { name: camp.save.name.trim() || 'Eu', color: COLORS[camp.save.color], emblem: EMBLEMS[camp.save.emblem], mass: e.mass, grip: e.grip, vmul: e.vmul };
  race = newRace(st.def, [me, ...st.rivals.map((r) => ({ ...r, skill: st.skill }))], (Date.now() % 1e9) + n);
  race.review = true;
  race.until = 'humans';
  fx = [];
  cam.x = race.caps[0].x; cam.y = race.caps[0].y;
  newTurn();
  show(null);
  toast(`${st.name}: ${st.goal}`, 3000);
}

/** Fim de uma fase da campanha: estrelas, moedas e próxima fase. @param {import('./race.js').Race} R */
function campEnd(R) {
  const st = /** @type {import('./campaign.js').Stage} */ (camp.st);
  const order = standings(R);
  const place = order.findIndex((o) => o.i === 0) + 1;
  const me = R.caps[0];
  const won = st.kind === 'relogio' ? me.done && me.shots <= st.maxShots : R.winner === 0;
  const old = starsOf(st.n);
  const res = reward(st, { won, place: won ? 1 : Math.max(2, place), shots: me.shots, outs: me.outs }, old);
  camp.save.coins += res.total;
  if (res.stars > old) camp.save.stars[st.n] = res.stars;
  saveCamp();
  $('endTitle').textContent = won ? (st.kind === 'chefe' ? `Você venceu ${st.rivals[0].name}! 👑` : 'Fase vencida! 🎉') : st.kind === 'relogio' ? 'Acabaram os petelecos! ⏱️' : `${R.caps[R.winner].emblem} ${R.caps[R.winner].name} venceu…`;
  const list = $('podium');
  list.innerHTML = '';
  if (st.kind !== 'relogio') {
    order.forEach((o, k) => {
      const li = document.createElement('li');
      li.innerHTML = '<span class="pos"></span><span class="cap"></span><span class="nm"></span><small></small>';
      /** @type {HTMLElement} */ (li.querySelector('.pos')).textContent = ['🥇', '🥈', '🥉', '4º'][k] || `${k + 1}º`;
      const cp = /** @type {HTMLElement} */ (li.querySelector('.cap'));
      cp.style.setProperty('--c', o.c.color); cp.textContent = o.c.emblem;
      /** @type {HTMLElement} */ (li.querySelector('.nm')).textContent = o.c.name;
      list.appendChild(li);
    });
  }
  const earn = $('earn');
  earn.classList.remove('hidden');
  earn.innerHTML = '';
  const line = (/** @type {string} */ t) => { const d = document.createElement('div'); d.textContent = t; earn.appendChild(d); };
  line(`${'★'.repeat(res.stars)}${'☆'.repeat(3 - res.stars)}  ·  ${me.shots} petelecos (meta: ${st.par})${me.outs ? ` · saiu ${me.outs}x` : ' · sem sair!'}`);
  line(`🪙 +${res.coins}${old ? ' (fase repetida: metade)' : ''}${res.bonus ? `  ·  bônus de estrelas +${res.bonus}` : ''}`);
  const fnote = finishNote(R);
  if (fnote) line(fnote);
  const tot = document.createElement('b'); tot.textContent = `Total: 🪙 ${camp.save.coins}`; earn.appendChild(tot);
  $('btnNextStage').classList.toggle('hidden', !won || st.n >= STAGES);
  $('btnEndShop').classList.remove('hidden');
  $('btnEndShop').textContent = `🔧 Oficina: melhorar antes da próxima (🪙 ${camp.save.coins})`;
  $('btnAgain').textContent = won ? '🔁 Jogar de novo (mais estrelas)' : '🔁 Tentar de novo';
  $('btnSetup').textContent = '🗺️ Voltar ao mapa (oficina)';
  show('scrEnd');
}

// ---------- campeonato ----------
const CHAMP = 'tampinha-campeonato';
const champ = {
  active: false,
  /** @type {import('./champ.js').Champ | null} */
  C: (() => { try { return JSON.parse(localStorage.getItem(CHAMP) || 'null'); } catch { return null; } })(),
  /** índice do piloto de cada tampinha da corrida atual */
  map: /** @type {number[]} */ ([]),
  cup: 'rua', size: 4, humans: 1, cpu: 1,
};
const saveChamp = () => { try { if (champ.C) localStorage.setItem(CHAMP, JSON.stringify(champ.C)); else localStorage.removeItem(CHAMP); } catch { /* */ } };
const CPU_NAMES = [['Tico', '🐯', '#f59e0b'], ['Juju', '🦈', '#0ea5e9'], ['Bia', '⚡', '#a855f7'], ['Dudu', '🔥', '#ec4899'], ['Lelo', '🐸', '#16a34a'], ['Nina', '🚀', '#111827']];

function renderChampSetup() {
  $('btnChampContinue').classList.toggle('hidden', !champ.C || finished(champ.C));
  if (champ.C && !finished(champ.C)) {
    const cup = CUPS.find((c) => c.id === /** @type {any} */ (champ.C).cup);
    $('btnChampContinue').textContent = `▶ Continuar: ${cup ? cup.emoji + ' ' + cup.name : ''} (corrida ${champ.C.done + 1} de ${champ.C.races.length})`;
  }
  const cups = $('cupList');
  cups.innerHTML = '';
  for (const c of CUPS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `cup${champ.cup === c.id ? ' on' : ''}`;
    b.innerHTML = '<b></b><small></small>';
    /** @type {HTMLElement} */ (b.querySelector('b')).textContent = `${c.emoji} ${c.name}`;
    /** @type {HTMLElement} */ (b.querySelector('small')).textContent = c.desc;
    b.addEventListener('click', () => { play('click'); champ.cup = c.id; if (!c.sizes.includes(champ.size)) champ.size = c.sizes[0]; renderChampSetup(); });
    cups.appendChild(b);
  }
  const chips = (/** @type {string} */ box, /** @type {[number, string][]} */ opts, /** @type {number} */ cur, /** @type {(v: number) => void} */ set) => {
    const el = $(box);
    el.innerHTML = '';
    for (const [v, t] of opts) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `chip${v === cur ? ' on' : ''}`; b.textContent = t;
      b.addEventListener('click', () => { play('click'); set(v); renderChampSetup(); });
      el.appendChild(b);
    }
  };
  const cup = CUPS.find((c) => c.id === champ.cup) || CUPS[0];
  chips('sizeList', cup.sizes.map((n) => [n, `${n} corridas`]), champ.size, (v) => { champ.size = v; });
  chips('humanList', [[1, '🙂 1'], [2, '🙂🙂 2'], [3, '3'], [4, '4']], champ.humans, (v) => { champ.humans = v; });
  chips('cpuList', [[0, '🤖 Fácil'], [1, '🤖 Médio'], [2, '🤖 Difícil']], champ.cpu, (v) => { champ.cpu = v; });
}

function newChampionship() {
  const humans = prefs.players.slice(0, champ.humans).map((p, i) => ({ name: (p.name || '').trim() || `Jogador ${i + 1}`, color: COLORS[p.color], emblem: EMBLEMS[p.emblem], cpu: 0 }));
  const used = new Set(humans.map((h) => h.emblem));
  const cpus = CPU_NAMES.filter(([, em]) => !used.has(em)).slice(0, CARS - humans.length).map(([name, emblem, color]) => ({ name, emblem, color, cpu: champ.cpu + 1 }));
  champ.C = newChamp(champ.cup, champ.size, [...humans, ...cpus], Date.now() % 1e9);
  saveChamp();
  startChampRace();
}

function startChampRace() {
  const C = champ.C;
  if (!C) return;
  resetZoom();
  camp.stage = 0;
  champ.active = true;
  const def = champTrack(C.races[C.done]);
  champ.map = gridOrder(C);
  // computador do mesmo nível, mas cada um com um jeitinho (uns erram um pouco mais)
  race = newRace(def, champ.map.map((d, k) => {
    const dr = C.drivers[d];
    const L = LEVELS[Math.max(0, dr.cpu - 1)];
    const f = 0.8 + ((d * 37) % 5) * 0.1;
    return { name: dr.name, color: dr.color, emblem: dr.emblem, cpu: dr.cpu, skill: dr.cpu ? { power: L.power * f, aim: L.aim * f } : undefined, grid: k };
  }), (Date.now() % 1e9) + C.done);
  race.review = true;
  race.until = 'humans';
  fx = [];
  cam.x = race.caps[0].x; cam.y = race.caps[0].y;
  newTurn();
  show(null);
  toast(`Corrida ${C.done + 1} de ${C.races.length}: ${def.emoji} ${def.name}`, 2800);
}

/** Fim de uma corrida do campeonato: pontos e tabela. @param {import('./race.js').Race} R */
function champEnd(R) {
  const C = champ.C;
  if (!C) return;
  const order = standings(R).map((o) => champ.map[o.i]);
  const trackName = champTrack(C.races[C.done]).name;
  addResult(C, order);
  saveChamp();
  const end = finished(C);
  const T = table(C);
  $('tblTitle').textContent = end ? `🏆 ${C.drivers[T[0].i].emblem} ${C.drivers[T[0].i].name} é o campeão!` : `Corrida ${C.done} de ${C.races.length}`;
  $('tblSub').textContent = (end ? `Fim do campeonato · ${T[0].d.points} pontos` : trackName) + (finishNote(R) ? ` · ${finishNote(R)}` : '');
  const list = $('tblRace');
  list.innerHTML = '';
  order.forEach((d, k) => {
    const dr = C.drivers[d];
    const li = document.createElement('li');
    li.innerHTML = '<span class="pos"></span><span class="cap"></span><span class="nm"></span><span class="pts"></span>';
    /** @type {HTMLElement} */ (li.querySelector('.pos')).textContent = ['🥇', '🥈', '🥉'][k] || `${k + 1}º`;
    const cp = /** @type {HTMLElement} */ (li.querySelector('.cap'));
    cp.style.setProperty('--c', dr.color); cp.textContent = dr.emblem;
    /** @type {HTMLElement} */ (li.querySelector('.nm')).textContent = dr.name;
    /** @type {HTMLElement} */ (li.querySelector('.pts')).textContent = `+${POINTS[k] || 0}`;
    list.appendChild(li);
  });
  const tb = $('tblAll');
  tb.innerHTML = '';
  T.forEach((r, k) => {
    const tr = document.createElement('tr');
    if (!r.d.cpu) tr.className = 'me';
    tr.innerHTML = '<td></td><td><span class="cap"></span></td><td></td><td class="n"></td><td class="n"></td>';
    const td = tr.querySelectorAll('td');
    td[0].textContent = `${k + 1}º`;
    const cp = /** @type {HTMLElement} */ (td[1].querySelector('.cap'));
    cp.style.setProperty('--c', r.d.color); cp.textContent = r.d.emblem;
    td[2].textContent = r.d.name;
    td[3].textContent = r.d.wins ? `${r.d.wins}🏆` : '';
    td[4].textContent = `${r.d.points} ${r.d.points === 1 ? "pt" : "pts"}`;
    tb.appendChild(tr);
  });
  const next = /** @type {HTMLButtonElement} */ ($('btnChampNext'));
  next.textContent = end ? '🔁 Novo campeonato' : `▶ Corrida ${C.done + 1}: ${champTrack(C.races[C.done]).name}`;
  if (end) play('finish');
  show('scrTable');
}
$('btnChamp').addEventListener('click', () => { play('click'); renderChampSetup(); show('scrChamp'); });
$('champBack').addEventListener('click', () => { renderTitle(); show('scrTitle'); });
$('btnChampGo').addEventListener('click', () => { play('click'); newChampionship(); });
$('btnChampContinue').addEventListener('click', () => { play('click'); startChampRace(); });
$('btnChampNext').addEventListener('click', () => {
  play('click');
  if (champ.C && finished(champ.C)) { champ.C = null; saveChamp(); renderChampSetup(); show('scrChamp'); }
  else startChampRace();
});
$('btnChampMenu').addEventListener('click', () => { champ.active = false; race = null; renderTitle(); show('scrTitle'); });

// ---------- cópia do progresso (arquivo) ----------
const BACKUP_KEYS = [CAMP, CHAMP, PREFS];
/** Tudo o que o jogo guarda, num objeto só. */
function exportData() {
  /** @type {Record<string, any>} */
  const data = {};
  for (const k of BACKUP_KEYS) { try { const v = localStorage.getItem(k); if (v) data[k] = JSON.parse(v); } catch { /* */ } }
  return { app: 'corrida-de-tampinhas', v: 1, date: new Date().toISOString(), data };
}
/** @param {any} file */
function importData(file) {
  if (!file || file.app !== 'corrida-de-tampinhas' || typeof file.data !== 'object') throw new Error('Este arquivo não é uma cópia da Corrida de Tampinhas.');
  for (const k of BACKUP_KEYS) {
    if (file.data[k]) localStorage.setItem(k, JSON.stringify(file.data[k]));
  }
}
$('btnBackup').addEventListener('click', () => {
  const m = $('modal');
  const body = $('modalBody');
  const c = camp.save;
  body.innerHTML = '';
  const add = (/** @type {string} */ tag, /** @type {string} */ text, cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; body.appendChild(e); return e; };
  add('h2', '💾 Cópia do progresso');
  add('p', `Campanha: ${Object.keys(c.stars).length} fases, ${Object.values(c.stars).reduce((a, b) => a + b, 0)} ★, 🪙 ${c.coins}${champ.C && !finished(champ.C) ? ` · campeonato em andamento (corrida ${champ.C.done + 1})` : ''}`, 'found');
  add('p', 'Baixe o arquivo neste aparelho e carregue no outro. Para levar o progresso mais novo, repita (não é automático).', 'found');
  const down = add('button', '⬇️ Baixar arquivo', 'big');
  down.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(exportData(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tampinhas-progresso-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Arquivo baixado! No iPhone ele fica no app Arquivos.', 3000);
  });
  const up = add('button', '📂 Carregar arquivo de outro aparelho', 'big free');
  up.addEventListener('click', () => /** @type {HTMLInputElement} */ ($('importFile')).click());
  const close = add('button', 'Fechar', 'link');
  close.addEventListener('click', () => m.classList.add('hidden'));
  m.classList.remove('hidden');
});
$('importFile').addEventListener('change', async () => {
  const inp = /** @type {HTMLInputElement} */ ($('importFile'));
  const f = inp.files && inp.files[0];
  inp.value = '';
  if (!f) return;
  try {
    const file = JSON.parse(await f.text());
    if (!confirm('Carregar este arquivo? O progresso deste aparelho será trocado pelo do arquivo.')) return;
    importData(file);
    toast('Progresso carregado! ✅', 2000);
    setTimeout(() => location.reload(), 700);
  } catch (e) {
    toast(e instanceof Error && e.message.includes('Tampinhas') ? e.message : 'Não consegui ler esse arquivo.', 3500);
  }
});

// ---------- replay em câmera lenta de quem saiu da pista ----------
/** @type {{ t: number, caps: { x: number, y: number, air: number, airT: number, spin: number }[] }[]} */
let rec = [];
let recT = 0;
/** @type {{ i: number, t: number, x: number, y: number } | null} */
let outAt = null;
/** @type {{ t: number, start: number, end: number, hold: number } | null} */
let replay = null;

/** @param {import('./race.js').Race} R @param {number} dt */
function replayFrame(R, dt) {
  if (!replay) {
    if (!outAt || rec.length < 2) { finishReview(R); return; }
    // começa um pouco antes da saída e termina logo depois, em câmera lenta
    replay = { t: Math.max(0, outAt.t - 2), start: Math.max(0, outAt.t - 2), end: Math.min(recT, outAt.t + 0.5), hold: 0.9 };
    $('replay').classList.remove('hidden');
    return;
  }
  if (replay.t < replay.end) replay.t += dt * 0.35;
  else {
    replay.hold -= dt;
    if (replay.hold <= 0) endReplay(R);
  }
}
/** @param {import('./race.js').Race} R */
function endReplay(R) {
  replay = null;
  $('replay').classList.add('hidden');
  finishReview(R);
  // já passa a vez e zera a barra (o toque que pulou o replay não conta como peteleco)
  react(R);
}
/** A corrida como estava no instante do replay. @param {import('./race.js').Race} R */
function replayView(R) {
  const rp = /** @type {NonNullable<typeof replay>} */ (replay);
  let k = 0;
  while (k < rec.length - 1 && rec[k + 1].t <= rp.t) k++;
  const f = rec[k];
  return /** @type {import('./race.js').Race} */ ({ ...R, caps: R.caps.map((c, i) => ({ ...c, ...(f.caps[i] || {}) })) });
}
/** @param {import('./race.js').Race} V */
function replayFollow(V) {
  const c = V.caps[outAt ? outAt.i : V.turn];
  return { x: c.x, y: c.y };
}
// tocar na tela (ou no aviso) pula o replay
$('replay').addEventListener('pointerdown', (e) => { e.preventDefault(); if (race && replay) endReplay(race); });

// ---------- mira com o dedo ----------
let aiming = false;
canvas.addEventListener('pointerdown', (e) => { if (race && replay) { endReplay(race); return; } aiming = true; aimAt(e); });
canvas.addEventListener('pointermove', (e) => { if (aiming) aimAt(e); });
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { aiming = false; });
/** @param {PointerEvent} e */
function aimAt(e) {
  if (!race || race.phase !== 'aim' || race.caps[race.turn].cpu || meter.phase !== 'idle') return;
  const c = race.caps[race.turn];
  const w = (view3 ? view3.toWorld : toWorld)(e.clientX, e.clientY);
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
    cpuPlan = cpuShot(race, c.skill || LEVELS[c.cpu - 1], rnd);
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
  view3?.resize(innerWidth, innerHeight);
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
      // só lança sozinho se a agulha passou do ponto AGORA (não reaproveita a barra da jogada anterior)
      const before = meter.phase;
      updateMeter(meter, dt);
      if (before === 'accuracy' && meter.phase === 'done') fire();
      cpuThink(dt);
    } else if (R.phase === 'review') {
      replayFrame(R, dt);
    } else if (R.phase === 'moving') {
      step(R, dt);
      recT += dt;
      rec.push({ t: recT, caps: R.caps.map((c) => ({ x: c.x, y: c.y, air: c.air, airT: c.airT, spin: /** @type {any} */ (c).spin || 0 })) });
      if (rec.length > 900) rec.shift();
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
    const view = replay ? replayView(R) : R;
    if (replay) fpos = replayFollow(view);
    if (view3) view3.render(ctx, view, { aim: R.caps[R.turn].cpu && !cpuPlan ? null : aim, power: meter.phase === 'idle' ? 0.5 : meter.phase === 'power' ? meter.needle : meter.power, fx, t: now / 1000, follow: overview || replay ? fpos : { x: follow.x, y: follow.y }, dt, overview, holding: aiming, dpr: cam.dpr });
    else render(ctx, view, { aim: R.caps[R.turn].cpu && !cpuPlan ? null : aim, power: meter.phase === 'idle' ? 0.5 : meter.phase === 'power' ? meter.needle : meter.power, fx, t: now / 1000, follow: fpos, dt });
  }
  else if (view3) {
    demo ||= newRace(TRACKS[Math.floor(Math.random() * TRACKS.length)], COLORS.slice(0, 5).map((color, i) => ({ name: '', color, emblem: EMBLEMS[i], cpu: 1 })), 7);
    view3.render(ctx, demo, { aim: null, power: 0, fx: [], t: now / 1000, follow: demo.caps[2], dt, overview: false, holding: false, dpr: cam.dpr, idle: true });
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
$('btnAgain').addEventListener('click', () => { play('click'); if (camp.stage) startStage(camp.stage); else startRace(); });
$('btnEndShop').addEventListener('click', () => { play('click'); shopReturn = camp.st && camp.save.stars[camp.st.n] && camp.st.n < STAGES ? camp.st.n + 1 : camp.stage || 0; renderShop(); show('scrShop'); });
$('btnSetup').addEventListener('click', () => { resetZoom(); if (camp.stage) { renderCamp(); show('scrCamp'); } else { renderSetup(); show('scrFree'); } });
$('btnMenu').addEventListener('click', () => {
  const m = $('modal');
  $('modalBody').innerHTML = '<h2>Pausa</h2><button type="button" class="big" id="mGo">▶ Continuar</button><button type="button" class="big" id="mRe" style="background:#2563eb;box-shadow:0 6px 0 #1e40af">↺ Recomeçar</button><button type="button" class="link" id="mOut">Trocar pista ou jogadores</button><br><button type="button" class="link" id="mSnd"></button><br><button type="button" class="link" id="mImg"></button>';
  const snd = $('mSnd');
  snd.textContent = sound.muted ? '🔇 Ligar o som' : '🔊 Desligar o som';
  $('mImg').textContent = image.name;
  $('mImg').addEventListener('click', () => { image.next((v) => view3?.setQuality(v)); $('mImg').textContent = image.name; });
  m.classList.remove('hidden');
  $('mGo').addEventListener('click', () => m.classList.add('hidden'));
  $('mRe').addEventListener('click', () => { m.classList.add('hidden'); if (champ.active) startChampRace(); else if (camp.stage) startStage(camp.stage); else startRace(); });
  $('mOut').addEventListener('click', () => { m.classList.add('hidden'); race = null; ctx.clearRect(0, 0, canvas.width, canvas.height); if (champ.active) { champ.active = false; renderChampSetup(); show('scrChamp'); } else if (camp.stage) { renderCamp(); show('scrCamp'); } else { renderSetup(); show('scrFree'); } });
  snd.addEventListener('click', () => { sound.muted = !sound.muted; snd.textContent = sound.muted ? '🔇 Ligar o som' : '🔊 Desligar o som'; });
});
renderSetup();
renderTitle();
$('btnFree').addEventListener('click', () => { play('click'); renderSetup(); show('scrFree'); });
$('freeBack').addEventListener('click', () => { renderTitle(); show('scrTitle'); });
$('btnCamp').addEventListener('click', () => { play('click'); renderCamp(); show('scrCamp'); });
$('campBack').addEventListener('click', () => { renderTitle(); show('scrTitle'); });
$('btnShop').addEventListener('click', () => { play('click'); shopReturn = 0; renderShop(); show('scrShop'); });
$('shopBack').addEventListener('click', () => {
  renderCamp(); show('scrCamp');
  // veio do fim de uma fase ou da apresentação: volta para a fase
  if (shopReturn) stageIntro(shopReturn);
  shopReturn = 0;
});
$('btnNextStage').addEventListener('click', () => { play('click'); if (camp.stage < STAGES) stageIntro(camp.stage + 1); else { renderCamp(); show('scrCamp'); } });

if (location.search.includes('teste')) Object.defineProperty(window, '__tam', { get: () => ({ race, meter, aim, camp, champ, view3, setAim: (/** @type {number} */ a) => { aim = a; } }) });

const env = /** @type {any} */ (import.meta).env || {};
if ('serviceWorker' in navigator && !env.DEV && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {}));
}
