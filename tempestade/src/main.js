// main.js — liga física, cena, som, controles e telas.
import { createScene } from './scene.js';
import { createSound } from './sound.js';
import { LEVELS, DT, newGame, step, speed, lead, target, result, retry, pilot, zoneAt } from './sim.js';
import { JOBS, half } from './world.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const KEY = 'tempestade-save';
/** @typedef {import('./sim.js').Level} Level */
/** @type {{ level: Level, sound: boolean, auto: boolean, q: number, best: Partial<Record<Level, { time: number, stars: number }>> }} */
const save = { level: 'facil', sound: true, auto: false, q: -1, best: {} };
try {
  const s = JSON.parse(localStorage.getItem(KEY) || '{}');
  if (Object.hasOwn(LEVELS, s.level)) save.level = s.level;
  save.sound = s.sound !== false; save.auto = s.auto === true; if ([0, 1, 2].includes(s.q)) save.q = s.q;
  for (const k of /** @type {Level[]} */ (Object.keys(LEVELS))) { const b = s.best?.[k]; if (b && Number.isFinite(b.time) && [1, 2, 3].includes(b.stars)) save.best[k] = { time: b.time, stars: b.stars }; }
} catch { /* sem jogo salvo */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* sem espaço */ } };
const clock = (/** @type {number} */ t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

const canvas = /** @type {HTMLCanvasElement} */ ($('view'));
const scene = createScene(canvas, { quality: save.q < 0 ? 2 : save.q, auto: save.q < 0 });
const sound = createSound(save.sound);
let R = newGame(save.level), mode = /** @type {'menu' | 'jogo' | 'pausa' | 'fim'} */ ('menu'), acc = 0, last = 0, wait = 0, tally = 0, toastT = 0, count = '';

// ---- controles ----
const keys = new Set(), touch = { steer: 0, gas: false, brake: false, id: -1, x: 0 };
addEventListener('keydown', (e) => {
  if (mode === 'jogo' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) { if (mode === 'jogo') pause(); else if (mode === 'pausa') resume(); }
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
const letGo = () => { keys.clear(); Object.assign(touch, { steer: 0, gas: false, brake: false, id: -1 }); $('stick').classList.remove('on'); $('gas').classList.remove('on'); $('brake').classList.remove('on'); };
addEventListener('blur', letGo);
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'jogo' || touch.id >= 0 || e.clientX > innerWidth * 0.62) return;
  touch.id = e.pointerId; touch.x = e.clientX; touch.steer = 0;
  canvas.setPointerCapture(e.pointerId);
  Object.assign($('stick').style, { left: `${e.clientX}px`, top: `${e.clientY}px` }); $('stick').classList.add('on'); knob();
});
const knob = () => { /** @type {HTMLElement} */ ($('stick').firstElementChild).style.transform = `translateX(${touch.steer * 40}px)`; };
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== touch.id) return;
  const d = e.clientX - touch.x, max = 52;
  if (Math.abs(d) > max) touch.x = e.clientX - Math.sign(d) * max; // o centro acompanha o dedo: voltar responde na hora
  const v = Math.max(-1, Math.min(1, d / max)), dead = 0.06;
  touch.steer = Math.abs(v) < dead ? 0 : Math.sign(v) * ((Math.abs(v) - dead) / (1 - dead)) ** 1.25; knob();
});
for (const ev of /** @type {const} */ (['pointerup', 'pointercancel'])) canvas.addEventListener(ev, (e) => { if (e.pointerId !== touch.id) return; touch.id = -1; touch.steer = 0; $('stick').classList.remove('on'); });
for (const k of /** @type {const} */ (['gas', 'brake'])) {
  const b = $(k), set = (/** @type {boolean} */ v) => { touch[k] = v; b.classList.toggle('on', v); };
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); set(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => set(false));
}
// sem lupa nem seleção no iPhone
for (const el of [canvas, $('pads')]) el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => { if (mode === 'jogo') e.preventDefault(); });
/** @returns {import('./sim.js').Input} */
function input() {
  const k = (/** @type {string[]} */ ...c) => c.some((x) => keys.has(x)), dir = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0), brake = touch.brake || k('Space', 'ArrowDown', 'KeyS');
  return { steer: dir || touch.steer, gas: touch.gas || k('ArrowUp', 'KeyW') || (save.auto && !brake) ? 1 : 0, brake };
}

// ---- telas ----
/** @param {string} text @param {number} [t] */
function toast(text, t = 1.8) { $('toast').textContent = text; $('toast').classList.add('on'); toastT = t; }
function show() { $('menu').hidden = mode !== 'menu'; $('hud').hidden = mode !== 'jogo'; $('panel').hidden = mode !== 'pausa' && mode !== 'fim'; if (mode !== 'jogo') { letGo(); sound.quiet(); } }
function menu() {
  mode = 'menu'; R = newGame(save.level); R.wait = 0; scene.cut();
  $('levels').replaceChildren(.../** @type {Level[]} */ (Object.keys(LEVELS)).map((k) => { const b = document.createElement('button'); b.textContent = LEVELS[k].name; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k === save.level)); b.onclick = () => { save.level = k; store(); menu(); }; return b; }));
  const b = save.best[save.level];
  $('best').textContent = b ? `Melhor no ${LEVELS[save.level].name}: ${clock(b.time)} ${'★'.repeat(b.stars)}` : `Terceira estrela: chegar em até ${clock(LEVELS[save.level].par)}`;
  labels(); show();
}
function labels() {
  $('mute').textContent = sound.on ? '🔊 Som ligado' : '🔇 Som desligado';
  $('qual').textContent = `Imagem: ${save.q < 0 ? 'automática' : ['leve', 'média', 'completa'][save.q]}`;
  /** @type {HTMLInputElement} */ ($('autogas')).checked = save.auto;
}
$('autogas').onchange = () => { save.auto = /** @type {HTMLInputElement} */ ($('autogas')).checked; store(); };
$('mute').onclick = () => { save.sound = sound.toggle(); store(); labels(); };
$('qual').onclick = () => { save.q = save.q >= 2 ? -1 : save.q + 1; store(); if (save.q >= 0) scene.quality = save.q; labels(); };
function begin() { R = newGame(save.level); mode = 'jogo'; acc = 0; tally = 0; count = ''; toastT = 0; $('toast').classList.remove('on'); scene.cut(); sound.start(); show(); }
$('play').onclick = begin; $('over').onclick = begin; $('toMenu').onclick = menu; $('pause').onclick = () => pause();
/** @param {string} title @param {string} text @param {string} go @param {() => void} act @param {string[]} [items] */
function panel(title, text, go, act, items = []) {
  $('panelTitle').textContent = title; $('panelText').textContent = text; $('go').textContent = go; $('go').onclick = act; $('stars').hidden = true;
  $('list').replaceChildren(...items.map((t) => { const l = document.createElement('li'); l.textContent = t; return l; })); $('over').hidden = go === 'Jogar de novo';
}
function pause() { if (mode !== 'jogo' || R.phase === 'pego' || R.phase === 'chegou') return; mode = 'pausa'; panel('Pausa', 'A tempestade também parou. Por enquanto.', 'Continuar', resume); show(); }
function resume() { mode = 'jogo'; sound.start(); show(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
function finish() {
  const r = result(R); mode = 'fim';
  const items = JOBS.map((j) => { const d = R.done.find((x) => x.id === j.id); return `${j.emoji} ${j.name}: ${d ? `${d.cargo}% inteira` : R.phase === 'chegou' || R.lost.includes(j.id) ? 'ficou para trás' : 'não chegou'}`; });
  if (r.won) {
    const old = save.best[save.level];
    const record = !old || R.time < old.time;
    save.best[save.level] = { time: Math.min(R.time, old?.time ?? Infinity), stars: Math.max(r.stars, old?.stars ?? 0) }; store();
    panel('O farol acendeu!', `Tempo: ${clock(R.time)}${record && old ? ', seu novo recorde' : ''}. ${r.stars === 3 ? 'Fuga perfeita.' : r.good < 3 ? 'Leve as três cargas com 70% ou mais para ganhar outra estrela.' : `Chegue em até ${clock(LEVELS[R.level].par)} para ganhar outra estrela.`}`, 'Jogar de novo', begin, items);
    $('stars').hidden = false; $('stars').textContent = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars); $('stars').setAttribute('aria-label', `${r.stars} de 3 estrelas`);
  } else panel('A areia te alcançou', `Você parou no trecho ${zoneAt(R.t.s).name}. Dá para continuar do último ponto de entrega.`, 'Continuar', () => { retry(R); mode = 'jogo'; count = ''; tally = 0; scene.cut(); sound.start(); show(); }, items);
  show();
}

/** @param {import('./sim.js').Ev} e */
function tell(e) {
  const j = JOBS[e.id || 0];
  if (e.e === 'pega') toast(`${j.emoji} ${j.name} a bordo! Leve até: ${j.place}`, 2.4);
  else if (e.e === 'entrega') toast(`${j.emoji} Entregue! ${Math.round(e.v || 0)}% inteira`);
  else if (e.e === 'perdeu') toast(`${j.emoji} ${j.name}: ficou para trás`);
  else if (e.e === 'turbo') toast('Turbo!', 0.8);
  else if (e.e === 'agua') toast('Na água! Correndo, a rampa salva o pulo.', 2);
  sound.cue(e.e, e.v);
}
let hudT = 0;
/** @param {{ x: number, y: number, show: boolean }} p @param {number} dt */
function hud(p, dt) {
  $('pin').hidden = !p.show; $('pin').style.transform = `translate(${p.x * innerWidth}px, ${p.y * innerHeight}px)`;
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  const c = R.phase === 'larga' ? String(Math.ceil(R.wait)) : '';
  if (c !== count) { count = c; $('count').textContent = c; if (c) sound.cue('conta'); }
  if ((hudT += dt) < 0.08) return;
  hudT = 0;
  const j = JOBS[R.job] || JOBS[JOBS.length - 1], g = target(R), m = Math.max(0, Math.round(lead(R))), v = Math.abs(speed(R));
  $('goal').style.visibility = $('storm').style.visibility = R.phase === 'chegou' ? 'hidden' : 'visible';
  $('goalKind').textContent = R.carrying ? `Leve até: ${j.place}` : 'Pegue a carga'; $('goalName').textContent = `${j.emoji} ${j.name}`;
  $('cargo').style.visibility = R.carrying ? 'visible' : 'hidden'; $('cargoBar').style.width = `${R.cargo}%`;
  $('pinM').textContent = `${Math.max(0, Math.round(g.s - R.t.s))} m`; $('pin').classList.toggle('gold', R.carrying);
  $('time').textContent = clock(R.time); $('kmh').textContent = String(Math.round(v * 3.6));
  $('stormM').textContent = `${m} m`; $('stormBar').style.transform = `scaleX(${1 - Math.min(1, m / LEVELS[R.level].max)})`; $('storm').classList.toggle('near', m < 45);
}

let shot = -1;
/** @param {number} now */
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (mode === 'pausa') return;
  if (mode === 'menu') { scene.render(R, dt, { menu: true }); return; }
  if (mode === 'jogo') {
    acc += dt;
    const bot = shot >= 0;
    while (acc >= DT) { step(R, bot ? pilot(R, shot) : input()); acc -= DT; }
    for (const e of R.events) tell(e);
    if (R.phase === 'chegou' || R.phase === 'pego') { wait += dt; if (wait > (R.phase === 'chegou' ? 3.6 : 1.3)) { wait = 0; scene.render(R, dt, {}); R.events = []; finish(); return; } } else wait = 0;
  }
  const close = 1 - Math.min(1, Math.max(0, (lead(R) - 5) / 110));
  if (mode === 'jogo') sound.drive(Math.abs(speed(R)), R.t.gas, Math.min(1, Math.abs(R.t.slip) / 6), close, R.t.air);
  const first = R.phase === 'larga' && R.time === 0, k = Math.max(0, (R.wait - 0.7) / 2.3);
  const p = scene.render(R, dt, { ahead: mode === 'jogo' && R.phase === 'corre' ? acc : 0, intro: first ? k * k * (3 - 2 * k) : 0 });
  R.events = [];
  if (mode === 'jogo') hud(p, dt);
  tally++;
}
const fit = () => scene.resize(innerWidth, innerHeight);
addEventListener('resize', fit); fit(); menu();
requestAnimationFrame((t) => { last = t; frame(t); });
if (['localhost', '127.0.0.1'].includes(location.hostname)) /** @type {any} */ (window).__t = { get R() { return R; }, set bot(/** @type {number} */ v) { shot = v; }, scene, step, pilot, DT, half, get frames() { return tally; }, get mode() { return mode; } };
