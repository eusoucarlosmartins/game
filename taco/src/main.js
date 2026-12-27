// main.js — telas, controles (arremesso, rebatida, corrida), computador e modos.
import { VENUES, VENUE_BY_ID, GROUNDS } from './venues.js';
import { newMatch, throwBall, swing, cross, step, rng, crossTime, baseY, crossIsSafe } from './match.js';
import { cpuThrow, cpuSwingTime, cpuShouldCross, LEVELS } from './cpu.js';
import { GEAR, MAX_LEVEL, gearCost, gearOf, game, GAMES, reward, stars as starCount, newCup, myPair, closeRound, ROUND_NAMES } from './career.js';
import { render, layout, toWorld } from './render.js';
import { createScene } from './scene.js';
import { picture, under } from '../../comum/cena.js';
import { play, unlock, sound } from './sound.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($('game'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
// o jogo em 3D fica por baixo; sem 3D no aparelho (ou por escolha), vale o desenho clássico
const image = picture('taco-imagem');
/** @type {ReturnType<typeof createScene> | null} */
let view3 = null;
if (image.value !== 9) { const cv = under(canvas); try { view3 = createScene(cv, image.value); document.body.classList.add('em3d'); } catch { cv.remove(); } }
/** partida de enfeite, atrás do menu @type {import('./match.js').Match | null} */
let demo = null;
const COLORS = ['#ef4444', '#2563eb', '#16a34a', '#f59e0b', '#a855f7', '#0ea5e9', '#ec4899', '#111827'];
const SCREENS = ['scrTitle', 'scrFree', 'scrCamp', 'scrShop', 'scrCup', 'scrEnd'];
/** @param {string | null} id */
function show(id) {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
  $('hud').classList.toggle('hidden', id !== null);
  $('ctrl').classList.toggle('hidden', id !== null);
  if (id !== null) $('banner').classList.add('hidden');
}
let toastT = 0;
function toast(/** @type {string} */ t, ms = 2000) {
  const el = $('toast'); el.textContent = t; el.classList.remove('hidden');
  clearTimeout(toastT); toastT = window.setTimeout(() => el.classList.add('hidden'), ms);
}
let bannerT = 0;
function banner(/** @type {string} */ t, ms = 1500) {
  const el = $('banner'); el.textContent = t; el.classList.remove('hidden');
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(bannerT); bannerT = window.setTimeout(() => el.classList.add('hidden'), ms);
}

// ---------- progresso salvo ----------
const SAVE = 'taco-progresso';
const save = (() => {
  const def = { coins: 0, stars: /** @type {Record<string, number>} */ ({}), up: /** @type {Record<string, number>} */ ({}), name: 'Minha Dupla', color: 0,
    free: { venue: 'quintal', opp: 1, pts: 10, catch: true, tras: true, bonus: true, kid: false, gear: false, perca: 4 },
    assist: true,
    cup: /** @type {any} */ (null) };
  try { const s = JSON.parse(localStorage.getItem(SAVE) || '{}'); return { ...def, ...s, free: { ...def.free, ...(s.free || {}) } }; } catch { return def; }
})();
const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* */ } };

// ---------- partida ----------
/** @type {import('./match.js').Match | null} */
let m = null;
/** quem é gente (true) em cada time */
let human = [true, false];
/** nível do computador de cada time */
let cpuLvl = [LEVELS[1], LEVELS[1]];
let kidWin = 1;
/** @type {{ kind: 'free' | 'camp' | 'cup', n?: number }} */
let mode = { kind: 'free' };
const r = rng(Date.now() % 1e9);
let cpuT = 0;
/** @type {number | null} */
let swingAt = null;
let crossCheck = 0;
let aimX = 0;
let effect = 'reta';
const meter = { phase: 'idle', t: 0, power: 0, needle: 0, dev: 0, green: 0.08 };
/** @type {any[]} */
let fx = [];
let fallen = /** @type {[number, number]} */ ([0, 0]);
let swingAnim = 0;
let penalties = 0;

/** @param {import('./match.js').TeamDef} a @param {import('./match.js').TeamDef} b @param {string} venue @param {any} rules */
function startMatch(a, b, venue, rules) {
  m = newMatch(venue, [a, b], rules, Date.now() % 1e9);
  if (save.assist) m.teams.forEach((t, i) => { if (human[i]) t.gear.window *= 1.2; });
  fx = []; fallen = [0, 0]; penalties = 0;
  newAim();
  show(null);
  hudUpdate();
  banner(`${VENUE_BY_ID[venue].emoji} ${VENUE_BY_ID[venue].name}: ${m.teams[m.bat].name} rebate!`, 2000);
}

function newAim() {
  if (!m) return;
  aimX = 0;
  meter.phase = 'idle'; meter.needle = 0;
  swingAt = null;
  cpuT = 0.9;
  controls();
}

/** Botões conforme a fase e quem é gente. */
function controls() {
  if (!m) return;
  const bowlHuman = human[1 - m.bat], batHuman = human[m.bat];
  const btn = /** @type {HTMLButtonElement} */ ($('btnAct'));
  const fxRow = $('effects'), meterEl = $('meter');
  btn.className = 'act';
  btn.disabled = false;
  fxRow.classList.add('hidden'); meterEl.classList.add('hidden');
  if (m.phase === 'aim') {
    if (bowlHuman) {
      fxRow.classList.remove('hidden'); meterEl.classList.remove('hidden');
      btn.textContent = meter.phase === 'idle' ? '⚾ Lançar' : meter.phase === 'power' ? '💪 Força!' : '🎯 Mira!';
      $('hint').textContent = meter.phase === 'idle' ? `${both() ? `${m.teams[1 - m.bat].name}: ` : ''}arraste para mirar na casinha e escolha o efeito` : meter.phase === 'power' ? 'Toque para escolher a FORÇA' : 'Toque quando a agulha passar no VERDE!';
    } else { btn.textContent = '…'; btn.disabled = true; $('hint').textContent = `${m.teams[1 - m.bat].name} vai arremessar…`; }
  } else if (m.phase === 'pitch') {
    if (batHuman) { btn.className = 'act bat'; btn.textContent = '🏏 BATER!'; btn.disabled = m.pitch.swingT !== null; $('hint').textContent = 'Bata quando o anel ficar VERDE em cima da bola!'; }
    else { btn.textContent = '…'; btn.disabled = true; $('hint').textContent = 'Lá vai!'; }
  } else if (m.phase === 'play') {
    if (batHuman) {
      // mostra se dá tempo (testa a cruzada numa cópia da jogada)
      const safe = !m.run.crossing && !m.thrown && m.owner < 0 && crossIsSafe(m, 1);
      btn.className = `act run${safe || m.run.crossing ? '' : ' risky'}`;
      btn.textContent = m.run.crossing ? '🏃 Cruzando…' : safe ? '🏃 CRUZAR! ✅ dá tempo' : '🏃 CRUZAR? ⚠️ arriscado';
      btn.disabled = m.run.crossing || !!m.thrown;
      $('hint').textContent = m.run.crossing ? 'Corre, corre!' : m.owner >= 0 || m.thrown ? 'Pegaram a bola! Melhor parar.' : 'Cada cruzada vale 2. Se a bola voltar na casinha no meio da corrida, troca!';
    } else { btn.textContent = '🧤 Pega!'; btn.disabled = true; $('hint').textContent = 'Seus jogadores correm atrás da bola…'; }
  } else { btn.textContent = '…'; btn.disabled = true; }
}
const both = () => human[0] && human[1];

function hudUpdate() {
  if (!m) return;
  for (const i of [0, 1]) {
    $(`nm${i}`).textContent = m.teams[i].name;
    $(`nm${i}`).style.background = m.teams[i].color;
    $(`sc${i}`).textContent = String(m.score[i]);
    $(`bat${i}`).textContent = m.bat === i ? '🏏' : '⚾';
  }
  $('target').textContent = `até ${m.rules.target}`;
  $('faltas').textContent = m.faltas ? `para trás: ${'●'.repeat(m.faltas)}${'○'.repeat(Math.max(0, m.rules.faltas - m.faltas))}` : '';
}

/** Toque no botão grande. */
function act() {
  if (!m) return;
  unlock();
  if (m.phase === 'aim' && human[1 - m.bat]) {
    if (meter.phase === 'idle') { meter.phase = 'power'; meter.t = 0; play('tick'); }
    else if (meter.phase === 'power') { meter.power = Math.max(0.1, meter.needle); meter.phase = 'acc'; play('tick'); }
    else if (meter.phase === 'acc') doThrow();
    controls();
  } else if (m.phase === 'pitch' && human[m.bat]) { swing(m); swingAnim = 1; controls(); }
  else if (m.phase === 'play' && human[m.bat]) { cross(m); controls(); }
}

function doThrow() {
  if (!m) return;
  const off = Math.abs(meter.needle) <= meter.green ? 0 : Math.sign(meter.needle) * (Math.abs(meter.needle) - meter.green);
  meter.phase = 'done';
  throwBall(m, { aimX, power: meter.power, dev: Math.max(-0.12, Math.min(0.12, off * 0.5)), effect, perfect: off === 0 });
  if (off === 0) fx.push({ x: 0, y: baseY(m, /** @type {0 | 1} */ (1 - m.toward)), text: m.pitch.fire ? '🔥 Bola difícil!' : 'Na mosca!', color: '#4ade80', age: 0, life: 1.2 });
  afterThrow();
}
function afterThrow() {
  if (!m) return;
  play('throw');
  // o computador rebatedor já decide quando bater
  if (!human[m.bat]) swingAt = cpuSwingTime(m, cpuLvl[m.bat], r);
  controls();
}

/** Eventos da partida → sons, textos e telas. */
function react() {
  if (!m) return;
  for (const e of m.events) {
    if (e.e === 'hit') { play(e.q === 'perfeita' ? 'perfect' : 'hit'); fx.push({ x: m.ball.x, y: m.ball.y, text: e.q === 'perfeita' ? 'PERFEITA!' : e.q === 'boa' ? 'Boa!' : 'Fraquinha', color: e.q === 'perfeita' ? '#4ade80' : '#fff', age: 0, life: 1.2 }); }
    else if (e.e === 'miss') play('miss');
    else if (e.e === 'bowled') { play('bowled'); fallen[m.toward] = 1; }
    else if (e.e === 'runout') { play('bowled'); fallen[m.thrown ? m.thrown.base : 0] = 1; }
    else if (e.e === 'cross') { play('cross'); fx.push({ x: 0, y: m.V.L / 2, text: `+${e.pts}`, color: '#4ade80', age: 0, life: 1 }); }
    else if (e.e === 'catch') play('catch');
    else if (e.e === 'tras') play('miss');
    else if (e.e === 'penalty') {
      penalties += human[m.bat] ? 1 : 0;
      play(/vidro|janela/i.test(e.say || '') ? 'glass' : /mar|chafariz/i.test(e.say || '') ? 'splash' : 'thud');
      fx.push({ x: e.x, y: e.y, text: `${e.pts}`, color: '#f87171', age: 0, life: 1.6 });
      if (navigator.vibrate) navigator.vibrate(120);
    } else if (e.e === 'bonus') { play('bonus'); fx.push({ x: e.x, y: e.y, text: `+${e.pts}`, color: '#4ade80', age: 0, life: 1.4 }); }
    else if (e.e === 'perca') { play('bonus'); fx.push({ x: e.x, y: e.y, text: 'PERCA!', color: '#4ade80', age: 0, life: 1.6 }); }
    else if (e.e === 'thud') play('thud');
    if (e.e === 'dead' && e.say) banner(e.say, 1400);
    if (e.e === 'swap') { play('swap'); banner(`Troca! ${m.teams[m.bat].name} rebate`, 1500); fallen = [0, 0]; }
    if (e.e === 'aim') { fallen = [0, 0]; newAim(); }
    if (e.e === 'over') { play('win'); setTimeout(endScreen, 1300); }
  }
  if (m.events.length) hudUpdate();
  m.events.length = 0;
}

/** Computador: arremessa, rebate e corre. @param {number} dt */
function cpu(dt) {
  if (!m) return;
  if (m.phase === 'aim' && !human[1 - m.bat]) {
    cpuT -= dt;
    if (cpuT <= 0) { throwBall(m, cpuThrow(m, cpuLvl[1 - m.bat], r)); afterThrow(); }
  }
  if (m.phase === 'pitch' && !human[m.bat] && swingAt !== null && m.pitch.t >= swingAt) { swing(m); swingAnim = 1; }
  if (m.phase === 'play' && !human[m.bat]) {
    crossCheck -= dt;
    if (crossCheck <= 0) { crossCheck = 0.2; if (cpuShouldCross(m, cpuLvl[m.bat])) cross(m); }
  }
}

/**
 * Ajuda na rebatida: quando a bola chega perto do taco de quem é gente, o
 * jogo fica em câmera lenta (dá tempo de ver e bater no verde).
 */
function slowMo() {
  if (!m || !save.assist || m.phase !== 'pitch' || !human[m.bat] || m.pitch.swingT !== null) return 1;
  const dir = m.toward === 0 ? 1 : -1;
  const left = (m.ball.y - (baseY(m, m.toward) + dir * 1.4)) * dir; // metros até o ponto ideal
  return left < 4 && left > -1.6 ? 0.35 : 1;
}

// ---------- barra do arremesso ----------
function meterStep(/** @type {number} */ dt) {
  if (meter.phase === 'power') { meter.t += dt; const u = (meter.t / 1.2) % 2; meter.needle = u <= 1 ? u : 2 - u; }
  else if (meter.phase === 'acc') { meter.needle -= dt * (1 + meter.power); if (meter.needle < -0.25) doThrow(); }
  const range = 1.25, pos = (/** @type {number} */ v) => `${((v + 0.25) / range) * 100}%`;
  $('zone').style.left = pos(-meter.green); $('zone').style.width = `${((meter.green * 2) / range) * 100}%`;
  $('needle').style.left = pos(meter.phase === 'idle' ? 0 : meter.needle);
  $('lock').style.display = meter.phase === 'acc' ? 'block' : 'none';
  $('lock').style.left = pos(meter.power);
}

// mira: arrastar o dedo no campo move a mira de um lado para o outro
let aiming = false;
canvas.addEventListener('pointerdown', (e) => { aiming = true; aimMove(e); });
canvas.addEventListener('pointermove', (e) => { if (aiming) aimMove(e); });
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { aiming = false; });
/** @param {PointerEvent} e */
function aimMove(e) {
  if (!m || m.phase !== 'aim' || !human[1 - m.bat] || meter.phase !== 'idle') return;
  aimX = Math.max(-1.2, Math.min(1.2, (view3 ? view3.toWorld(e.clientX) : toWorld(e.clientX, e.clientY)).x));
}
document.querySelectorAll('.fx').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.fx').forEach((q) => q.classList.remove('on'));
  b.classList.add('on'); effect = /** @type {HTMLElement} */ (b).dataset.fx || 'reta'; play('click');
}));
$('btnAct').addEventListener('pointerdown', (e) => { e.preventDefault(); act(); });
window.addEventListener('keydown', (e) => {
  if (!m || $('hud').classList.contains('hidden')) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); act(); }
  else if (e.key === 'ArrowLeft') aimX = Math.max(-1.2, aimX - 0.1);
  else if (e.key === 'ArrowRight') aimX = Math.min(1.2, aimX + 0.1);
});

// ---------- fim da partida ----------
function endScreen() {
  if (!m) return;
  const me = 0;
  const won = m.winner === me;
  $('endArt').textContent = both() ? '🏆' : won ? '🏆' : '😅';
  $('endTitle').textContent = both() ? `${m.teams[m.winner].name} venceu!` : won ? 'Vocês venceram!' : `${m.teams[m.winner].name} venceu…`;
  $('endScore').textContent = `${m.score[0]} × ${m.score[1]}`;
  const s0 = m.stats[0];
  $('endStats').textContent = `${s0.hits} rebatidas · ${s0.crosses} cruzadas · ${penalties} penalidades`;
  const earn = $('earn');
  earn.classList.add('hidden');
  $('btnEndShop').classList.add('hidden');
  const next = $('btnNext');
  if (mode.kind === 'camp' && mode.n) {
    const g = game(mode.n);
    const old = save.stars[g.n] || 0;
    const res = reward(g, { won, diff: m.score[0] - m.score[1], penalties, points: m.score[0] }, old);
    save.coins += res.total;
    if (res.stars > old) save.stars[g.n] = res.stars;
    persist();
    earn.classList.remove('hidden');
    earn.textContent = `${'★'.repeat(res.stars)}${'☆'.repeat(3 - res.stars)} · 🪙 +${res.coins}${res.bonus ? ` · bônus +${res.bonus}` : ''} · total 🪙 ${save.coins}`;
    $('btnEndShop').classList.remove('hidden');
    next.textContent = won && g.n < GAMES ? `▶ Jogo ${g.n + 1}` : '🔁 Tentar de novo';
  } else if (mode.kind === 'cup' && save.cup) {
    const C = save.cup;
    const pair = /** @type {number[]} */ (myPair(C));
    const meIdx = pair.find((i) => C.teams[i].me), them = pair.find((i) => !C.teams[i].me);
    closeRound(C, won ? meIdx : them, r);
    const prize = won ? (C.champion >= 0 ? 250 : 60) : 20;
    save.coins += prize;
    persist();
    earn.classList.remove('hidden');
    earn.textContent = C.champion === meIdx ? `🏆 CAMPEÕES DA COPA! 🪙 +${prize}` : won ? `Passaram de fase! 🪙 +${prize}` : `Fim da Copa para vocês. 🪙 +${prize}`;
    next.textContent = C.champion >= 0 || C.out ? '🏆 Ver a Copa' : `▶ ${ROUND_NAMES[C.round]}`;
  } else next.textContent = '🔁 Jogar de novo';
  show('scrEnd');
}
$('btnNext').addEventListener('click', () => {
  play('click');
  if (mode.kind === 'camp' && mode.n) {
    const won = m && m.winner === 0;
    startGame(won && mode.n < GAMES ? mode.n + 1 : mode.n);
  } else if (mode.kind === 'cup') { renderCup(); show('scrCup'); }
  else startFree();
});
$('btnEndMenu').addEventListener('click', () => { m = null; renderTitle(); show(mode.kind === 'camp' ? 'scrCamp' : mode.kind === 'cup' ? 'scrCup' : 'scrTitle'); if (mode.kind === 'camp') renderCamp(); if (mode.kind === 'cup') renderCup(); });
$('btnEndShop').addEventListener('click', () => { renderShop(); show('scrShop'); shopBack = 'scrEnd'; });

// ---------- jogo rápido ----------
function renderFree() {
  const f = save.free;
  const vl = $('venueList'); vl.innerHTML = '';
  for (const V of VENUES) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `venue${f.venue === V.id ? ' on' : ''}`;
    const G = GROUNDS[V.ground];
    b.style.background = `linear-gradient(160deg, ${G.color}, ${G.dark})`;
    if (V.ground === 'areia') b.style.color = '#1c1917';
    b.innerHTML = '<b></b><small></small>';
    /** @type {HTMLElement} */ (b.querySelector('b')).textContent = `${V.emoji} ${V.name}`;
    /** @type {HTMLElement} */ (b.querySelector('small')).textContent = V.desc;
    b.addEventListener('click', () => { play('click'); f.venue = V.id; persist(); renderFree(); });
    vl.appendChild(b);
  }
  const chips = (/** @type {string} */ id, /** @type {[number, string][]} */ opts, /** @type {number} */ cur, /** @type {(v: number) => void} */ set) => {
    const el = $(id); el.innerHTML = '';
    for (const [v, t] of opts) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `chip${v === cur ? ' on' : ''}`; b.textContent = t;
      b.addEventListener('click', () => { play('click'); set(v); persist(); renderFree(); });
      el.appendChild(b);
    }
  };
  chips('oppList', [[0, '🤖 Fácil'], [1, '🤖 Médio'], [2, '🤖 Difícil'], [3, '👥 2 jogadores']], f.opp, (v) => { f.opp = v; });
  chips('ptsList', [[6, '6'], [10, '10'], [12, '12'], [20, '20']], f.pts, (v) => { f.pts = v; });
  chips('percaList', [[2, '+2'], [4, '+4'], [0, 'vence o jogo']], f.perca, (v) => { f.perca = v; });
  /** @type {HTMLInputElement} */ ($('rAssist')).checked = !!save.assist;
  for (const [id, k] of [['rCatch', 'catch'], ['rTras', 'tras'], ['rKid', 'kid'], ['rGear', 'gear']]) /** @type {HTMLInputElement} */ ($(id)).checked = !!(/** @type {any} */ (f))[k];
}
for (const [id, k] of [['rCatch', 'catch'], ['rTras', 'tras'], ['rKid', 'kid'], ['rGear', 'gear']]) {
  $(id).addEventListener('change', () => { /** @type {any} */ (save.free)[k] = /** @type {HTMLInputElement} */ ($(id)).checked; persist(); });
}
function startFree() {
  mode = { kind: 'free' };
  const f = save.free;
  const two = f.opp === 3;
  human = [true, two];
  cpuLvl = [LEVELS[1], LEVELS[Math.min(2, f.opp)]];
  kidWin = f.kid ? 1.45 : 1;
  const mine = { name: two ? 'Jogador 1' : save.name, color: COLORS[save.color], players: /** @type {[string, string]} */ (['', '']), cpu: 0, gear: { ...(f.gear ? gearOf(save.up) : {}), window: (f.gear ? gearOf(save.up).window : 1) * kidWin } };
  const them = two ? { name: 'Jogador 2', color: COLORS[(save.color + 1) % COLORS.length], players: /** @type {[string, string]} */ (['', '']), cpu: 0, gear: { window: kidWin } }
    : { name: ['Turma Fácil', 'Turma do Zé', 'Os Brabos'][f.opp], color: '#111827', players: /** @type {[string, string]} */ (['', '']), cpu: f.opp + 1 };
  startMatch(mine, them, f.venue, { target: f.pts, catchSwap: f.catch, faltas: f.tras ? 3 : 99, perca: f.perca });
}

// ---------- campanha ----------
const unlockedGame = (/** @type {number} */ n) => n === 1 || (save.stars[n - 1] || 0) > 0;
function renderCamp() {
  $('campCoins').textContent = `🪙 ${save.coins}`;
  const box = $('games'); box.innerHTML = '';
  const groups = [['quintal', 1, 6], ['rua', 7, 14], ['praca', 15, 22], ['praia', 23, 30]];
  let next = 1;
  while (next < GAMES && (save.stars[next] || 0) > 0) next++;
  for (const [v, a, b] of groups) {
    const V = VENUE_BY_ID[/** @type {string} */ (v)], G = GROUNDS[V.ground];
    const sec = document.createElement('div'); sec.className = 'gsec';
    const h = document.createElement('h3'); h.textContent = `${V.emoji} ${V.name}`; sec.appendChild(h);
    const list = document.createElement('div'); list.className = 'glist';
    for (let n = /** @type {number} */ (a); n <= /** @type {number} */ (b); n++) {
      const g = document.createElement('button');
      g.type = 'button'; g.className = `g${n === next && unlockedGame(n) ? ' next' : ''}`;
      g.style.background = n % 8 === 0 || n === GAMES ? 'linear-gradient(160deg,#7c3aed,#4c1d95)' : `linear-gradient(160deg, ${G.color}, ${G.dark})`;
      g.disabled = !unlockedGame(n);
      const st = save.stars[n] || 0;
      g.innerHTML = `${n}<small>${unlockedGame(n) ? '★'.repeat(st) + '☆'.repeat(3 - st) : '🔒'}</small>`;
      g.addEventListener('click', () => { play('click'); intro(n); });
      list.appendChild(g);
    }
    sec.appendChild(list); box.appendChild(sec);
  }
}
/** @param {number} n */
function intro(n) {
  const g = game(n), V = VENUE_BY_ID[g.venue];
  const body = $('modalBody'); body.innerHTML = '';
  const add = (/** @type {string} */ tag, /** @type {string} */ t, cls = '') => { const e = document.createElement(tag); e.textContent = t; if (cls) e.className = cls; body.appendChild(e); return e; };
  add('p', `Jogo ${n} de ${GAMES} · ${V.emoji} ${V.name}`, 'found');
  add('h2', g.name);
  add('p', g.goal).style.fontWeight = '700';
  add('p', '⭐ vencer · ⭐⭐ por 4 ou mais · ⭐⭐⭐ e sem nenhuma penalidade', 'found');
  const shop = add('button', `🔧 Equipamentos (🪙 ${save.coins})`, 'big shop');
  shop.addEventListener('click', () => { $('modal').classList.add('hidden'); shopBack = 'intro'; shopIntro = n; renderShop(); show('scrShop'); });
  const go = add('button', '🏏 Jogar!', 'big');
  go.addEventListener('click', () => { $('modal').classList.add('hidden'); startGame(n); });
  const back = add('button', 'Voltar', 'link');
  back.addEventListener('click', () => $('modal').classList.add('hidden'));
  $('modal').classList.remove('hidden');
}
/** @param {number} n */
function startGame(n) {
  const g = game(n);
  mode = { kind: 'camp', n };
  human = [true, false];
  cpuLvl = [LEVELS[1], { ...LEVELS[1], ...g.skill, id: 'camp', name: '' }];
  startMatch({ name: save.name, color: COLORS[save.color], players: ['', ''], cpu: 0, gear: gearOf(save.up) }, g.rival, g.venue, { target: g.target });
}

// ---------- equipamentos ----------
let shopBack = 'scrTitle', shopIntro = 0;
function renderShop() {
  $('shopCoins').textContent = `🪙 ${save.coins}`;
  $('myColor').style.background = COLORS[save.color];
  /** @type {HTMLInputElement} */ ($('myName')).value = save.name;
  const list = $('ups'); list.innerHTML = '';
  for (const it of GEAR) {
    const lvl = save.up[it.id] || 0;
    const row = document.createElement('div'); row.className = 'up';
    row.innerHTML = '<span class="ic"></span><span><b></b><small></small><span class="dots"></span></span><button type="button" class="buy"></button>';
    /** @type {HTMLElement} */ (row.querySelector('.ic')).textContent = it.icon;
    /** @type {HTMLElement} */ (row.querySelector('b')).textContent = it.name;
    /** @type {HTMLElement} */ (row.querySelector('small')).textContent = `${it.desc} (cada nível: ${it.per})`;
    const dots = /** @type {HTMLElement} */ (row.querySelector('.dots'));
    for (let i = 0; i < MAX_LEVEL; i++) { const d = document.createElement('i'); if (i < lvl) d.className = 'on'; dots.appendChild(d); }
    const buy = /** @type {HTMLButtonElement} */ (row.querySelector('.buy'));
    if (lvl >= MAX_LEVEL) { buy.textContent = 'Máximo ✔'; buy.disabled = true; }
    else {
      const cost = gearCost(lvl);
      buy.textContent = `🪙 ${cost}`; buy.disabled = save.coins < cost;
      buy.addEventListener('click', () => { if (save.coins < cost) return; save.coins -= cost; save.up[it.id] = lvl + 1; persist(); play('bonus'); renderShop(); });
    }
    list.appendChild(row);
  }
}
$('myColor').addEventListener('click', () => { save.color = (save.color + 1) % COLORS.length; persist(); renderShop(); });
$('myName').addEventListener('input', () => { save.name = /** @type {HTMLInputElement} */ ($('myName')).value || 'Minha Dupla'; persist(); });
$('shopBack').addEventListener('click', () => {
  if (shopBack === 'intro') { renderCamp(); show('scrCamp'); intro(shopIntro); }
  else if (shopBack === 'scrCamp') { renderCamp(); show('scrCamp'); }
  else if (shopBack === 'scrEnd') show('scrEnd');
  else { renderTitle(); show('scrTitle'); }
});

// ---------- Copa do Bairro ----------
function renderCup() {
  if (!save.cup) { save.cup = newCup(save.name, COLORS[save.color], Date.now() % 1e9); persist(); }
  const C = save.cup;
  const box = $('bracket'); box.innerHTML = '';
  C.rounds.forEach((R, k) => {
    if (R.length < 2 && k < C.rounds.length - 1) return;
    const h = document.createElement('h4'); h.textContent = R.length === 1 ? '🏆 Campeão' : ROUND_NAMES[k] || ''; box.appendChild(h);
    if (R.length === 1) { const d = document.createElement('div'); d.className = 'match'; d.textContent = `🏆 ${C.teams[R[0]].name}`; box.appendChild(d); return; }
    const nextR = C.rounds[k + 1];
    for (let i = 0; i < R.length; i += 2) {
      const d = document.createElement('div'); d.className = 'match';
      for (const [j, idx] of [[0, R[i]], [1, R[i + 1]]]) {
        const s = document.createElement('span');
        s.textContent = C.teams[idx].name;
        if (C.teams[idx].me) s.classList.add('me');
        if (nextR && nextR.includes(idx)) s.classList.add('win');
        d.appendChild(s);
        if (!j) { const v = document.createElement('span'); v.className = 'vs'; v.textContent = '×'; d.appendChild(v); }
      }
      box.appendChild(d);
    }
  });
  const done = C.champion >= 0 || C.out;
  $('cupSub').textContent = done ? (C.champion >= 0 && C.teams[C.champion].me ? '🏆 Vocês são os campeões!' : 'A Copa acabou para vocês.') : `${ROUND_NAMES[C.round]} · ${VENUE_BY_ID[C.venues[C.round]].emoji} ${VENUE_BY_ID[C.venues[C.round]].name}`;
  $('btnCupGo').classList.toggle('hidden', done);
}
$('btnCupGo').addEventListener('click', () => {
  const C = save.cup;
  if (!C) return;
  const pair = /** @type {number[]} */ (myPair(C));
  const them = C.teams[/** @type {number} */ (pair.find((i) => !C.teams[i].me))];
  mode = { kind: 'cup' };
  human = [true, false];
  const p = 0.3 + them.lvl * 0.9 + C.round * 0.15;
  cpuLvl = [LEVELS[1], { ...LEVELS[1], aim: 0.36 - p * 0.24, timing: 0.17 - p * 0.1, margin: 0.85 + p * 0.25, read: 0.4 + p * 0.5, power: [0.4 + p * 0.25, 0.7 + p * 0.25] }];
  startMatch({ name: save.name, color: COLORS[save.color], players: ['', ''], cpu: 0, gear: gearOf(save.up) }, { name: them.name, color: them.color, players: ['', ''], cpu: 2, gear: gearOf({ bat: C.round + 1, window: C.round, arm: C.round + 1, run: C.round, glove: C.round + 1 }) }, C.venues[C.round], { target: 10 });
});
$('btnCupNew').addEventListener('click', () => { save.cup = newCup(save.name, COLORS[save.color], Date.now() % 1e9); persist(); renderCup(); });

// ---------- menu ----------
function renderTitle() {
  const done = Object.keys(save.stars).length;
  $('campInfo').textContent = done ? `${done} de ${GAMES} jogos · ${Object.values(save.stars).reduce((a, b) => a + b, 0)} ★` : '30 jogos do quintal à praia';
  $('coinsInfo').textContent = `🪙 ${save.coins}`;
}
$('btnFree').addEventListener('click', () => { play('click'); renderFree(); show('scrFree'); });
$('freeBack').addEventListener('click', () => show('scrTitle'));
$('btnGo').addEventListener('click', () => { play('click'); startFree(); });
$('rAssist').addEventListener('change', () => { save.assist = /** @type {HTMLInputElement} */ ($('rAssist')).checked; persist(); });
$('btnCamp').addEventListener('click', () => { play('click'); renderCamp(); show('scrCamp'); });
$('campBack').addEventListener('click', () => { renderTitle(); show('scrTitle'); });
$('btnCampShop').addEventListener('click', () => { shopBack = 'scrCamp'; renderShop(); show('scrShop'); });
$('btnShop').addEventListener('click', () => { play('click'); shopBack = 'scrTitle'; renderShop(); show('scrShop'); });
$('btnCup').addEventListener('click', () => { play('click'); renderCup(); show('scrCup'); });
$('cupBack').addEventListener('click', () => { renderTitle(); show('scrTitle'); });
$('btnMenu').addEventListener('click', () => {
  const body = $('modalBody');
  body.innerHTML = '<h2>Pausa</h2><button type="button" class="big" id="mGo">▶ Continuar</button><button type="button" class="link" id="mAst"></button><br><button type="button" class="link" id="mOut">Sair da partida</button><br><button type="button" class="link" id="mSnd"></button><br><button type="button" class="link" id="mImg"></button>';
  $('mAst').textContent = save.assist ? '🐢 Câmera lenta na rebatida: ligada' : '🐢 Câmera lenta na rebatida: desligada';
  $('mAst').addEventListener('click', () => { save.assist = !save.assist; persist(); $('mAst').textContent = save.assist ? '🐢 Câmera lenta na rebatida: ligada' : '🐢 Câmera lenta na rebatida: desligada'; });
  $('mSnd').textContent = sound.muted ? '🔇 Ligar o som' : '🔊 Desligar o som';
  $('mImg').textContent = image.name;
  $('mImg').addEventListener('click', () => { image.next((v) => view3?.setQuality(v)); $('mImg').textContent = image.name; });
  $('modal').classList.remove('hidden');
  $('mGo').addEventListener('click', () => $('modal').classList.add('hidden'));
  $('mOut').addEventListener('click', () => { $('modal').classList.add('hidden'); m = null; renderTitle(); if (mode.kind === 'camp') { renderCamp(); show('scrCamp'); } else if (mode.kind === 'cup') { renderCup(); show('scrCup'); } else show('scrTitle'); });
  $('mSnd').addEventListener('click', () => { sound.muted = !sound.muted; $('mSnd').textContent = sound.muted ? '🔇 Ligar o som' : '🔊 Desligar o som'; });
});
document.addEventListener('pointerdown', unlock, { capture: true });
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });

// ---------- laço ----------
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
  layout(innerWidth, innerHeight, dpr);
  view3?.resize(innerWidth, innerHeight);
}
window.addEventListener('resize', resize);
resize();
let last = performance.now();
let ctrlT = 0;
function frame(/** @type {number} */ now) {
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  if (m && $('modal').classList.contains('hidden') && !$('hud').classList.contains('hidden')) {
    meterStep(dt);
    cpu(dt);
    step(m, dt * slowMo());
    react();
    swingAnim = Math.max(0, swingAnim - dt * 3);
    ctrlT -= dt;
    if (ctrlT <= 0) { ctrlT = 0.15; controls(); }
  }
  for (const f of fx) f.age += dt;
  fx = fx.filter((f) => f.age < f.life);
  if (view3) {
    demo ||= newMatch(['quintal', 'rua', 'praca', 'praia'][Math.floor(Math.random() * 4)], [{ name: '', color: '#ef4444', players: ['', ''], cpu: 1 }, { name: '', color: '#2563eb', players: ['', ''], cpu: 1 }]);
    view3.render(ctx, m || demo, { t: now / 1000, dt, aimX: m && human[1 - m.bat] ? aimX : null, ring: !!m && human[m.bat], fx, fallen, swingAnim, dpr: Math.min(2, window.devicePixelRatio || 1), idle: !m });
  } else if (m) render(ctx, m, { t: now / 1000, dt, aimX: human[1 - m.bat] ? aimX : null, ring: human[m.bat], fx, fallen, swingAnim, follow: true });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
renderTitle();

if (location.search.includes('teste')) Object.defineProperty(window, '__taco', { get: () => ({ m, human, save, mode, view3, aimX }) });
void crossTime; void starCount; void toast;
const env = /** @type {any} */ (import.meta).env || {};
if ('serviceWorker' in navigator && !env.DEV && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {}));
}
