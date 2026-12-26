// main.js — menu, pedais, painel e o laço do jogo.
import { CARS, physics } from './cars.js';
import { CIRCUITS, buildCircuit, buildStrip } from './track.js';
import { course, driver, newRace, step, total, ranking, fmt, ideal, carById, targetSpeed, lineAt, lineColor, DT } from './sim.js';
import { createScene, LANES } from './scene.js';
import { createSound } from './sound.js';
import { recordKey, getRecord, saveRecord, ghostAt } from './records.js';
import { newDrag, stepDrag, QUARTER, LAUNCH, SHIFT_ZONE } from './drag.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($('gl'));
const sound = createSound();

const LEVELS = [
  { id: 'facil', name: 'Tranquilos', skill: [[115, 65], [92, 52], [72, 42]] },
  { id: 'medio', name: 'Bons de braço', skill: [[42, 26], [30, 18], [22, 14]] },
  { id: 'dificil', name: 'Pilotos', skill: [[20, 12], [11, 6], [4, 2]] },
];
const NAMES = ['Tião', 'Nanda', 'Juca'];
const LENS = [{ id: 'trecho', name: '3 curvas' }, { id: 'volta', name: 'Volta inteira' }];
const MODES = [{ id: 'circuito', name: '🏁 Circuito' }, { id: 'arrancada', name: '🚦 Arrancada 402 m' }];
const START = 60; // onde os carros ficam parados na reta da arrancada (m)

/** @type {{ mode: string, car: string, track: string, len: 'trecho' | 'volta', level: string, help: boolean }} */
const cfg = { mode: 'circuito', car: 'gol', track: 'interlagos', len: 'trecho', level: 'facil', help: true };
try { Object.assign(cfg, JSON.parse(localStorage.getItem('freada-opcoes') || '{}')); } catch { /* opções padrão */ }

/** @type {any} */
let game = null;

/** @param {string} id @param {{ id: string, name: string }[]} list @param {'car'|'track'|'len'|'level'|'mode'} key @param {(item: any) => string} [html] */
function chooser(id, list, key, html) {
  const box = $(id);
  box.innerHTML = '';
  for (const item of list) {
    const b = document.createElement('button');
    if (html) b.innerHTML = html(item); else b.textContent = item.name;
    b.classList.toggle('sel', cfg[key] === item.id);
    b.onclick = () => { /** @type {any} */ (cfg)[key] = item.id; menu(); };
    box.append(b);
  }
}

/** Medalha pelo tempo, comparado com a volta perfeita. @param {number} time @param {number} best */
const medal = (time, best) => (time <= best * 1.04 ? '🥇' : time <= best * 1.08 ? '🥈' : time <= best * 1.15 ? '🥉' : '');

/** @type {Record<string, number>} */
const perfectCache = {};
/** Tempo da volta perfeita na combinação escolhida. */
function perfect() {
  const k = recordKey(cfg.car, cfg.track, cfg.len);
  if (!perfectCache[k]) {
    const I = ideal(course(buildCircuit(cfg.track), cfg.len), physics(carById(cfg.car)));
    perfectCache[k] = I.t[I.t.length - 1];
  }
  return perfectCache[k];
}

function menu() {
  const drag = cfg.mode === 'arrancada';
  chooser('modes', MODES, 'mode');
  $('circuitOpts').hidden = drag;
  const card = (/** @type {any} */ c) => `<i style="background:#${c.color.toString(16).padStart(6, '0')}"></i>${c.name}<small>${c.cv} cv</small>`;
  chooser('cars', CARS.filter((c) => !c.race), 'car', card);
  chooser('raceCars', CARS.filter((c) => c.race), 'car', card);
  chooser('tracks', CIRCUITS, 'track');
  chooser('lens', LENS, 'len');
  chooser('levels', LEVELS, 'level');
  const c = carById(cfg.car);
  $('carInfo').textContent = `${c.desc} ${c.kg} kg · 0 a 100 em ${String(c.t100).replace('.', ',')} s · máxima ${c.vmax} km/h · 100 a 0 em ${String(c.brake100).replace('.', ',')} m${c.id === 'sandero' ? '' : c.race ? ' (só potência e peso são oficiais; o resto é estimado)' : ' (frenagem estimada)'}`;
  const r = getRecord(drag ? `${cfg.car}|arrancada` : recordKey(cfg.car, cfg.track, cfg.len));
  if (drag) $('record').textContent = r ? `🏁 Seu recorde nos 402 m com este carro: ${fmt(r.time)} s` : 'Sem recorde nos 402 m com este carro ainda.';
  else $('record').textContent = r ? `${medal(r.time, perfect()) || '🏁'} Seu recorde aqui: ${fmt(r.time)} · volta perfeita ${fmt(perfect())} (o recorde aparece como carro transparente)` : `Sem recorde aqui ainda. Volta perfeita: ${fmt(perfect())}`;
  /** @type {HTMLInputElement} */ ($('help')).checked = cfg.help;
}

function start() {
  cfg.help = /** @type {HTMLInputElement} */ ($('help')).checked;
  try { localStorage.setItem('freada-opcoes', JSON.stringify(cfg)); } catch { /* sem espaço */ }
  game?.scene.dispose();
  $('hud').classList.toggle('drag', cfg.mode === 'arrancada');
  $('brakeLabel').textContent = cfg.mode === 'arrancada' ? 'MARCHA' : 'FREIO';
  $('zone').style.width = '0';
  if (cfg.mode === 'arrancada') { startDrag(); return; }
  const C = course(buildCircuit(cfg.track), cfg.len);
  const level = LEVELS.find((l) => l.id === cfg.level) || LEVELS[0];
  const me = driver(cfg.car, 'Você', true);
  const rivals = level.skill.map(([early, lazy], i) => driver(cfg.car, NAMES[i], false, { early: early + Math.random() * 8, lazy: lazy + Math.random() * 6 }));
  const race = newRace(C, [me, ...rivals], 3 + Math.random());
  const scene = createScene(canvas, C);
  scene.resize();
  const key = recordKey(cfg.car, cfg.track, cfg.len);
  const rec = getRecord(key);
  const color = carById(cfg.car).color;
  const paints = [color, 0xff4b33, 0x2563eb, 0xf59e0b].map((c, i) => (i && c === color ? 0x7c3aed : c));
  const cars = race.drivers.map((_, i) => scene.car(paints[i], false, !!carById(cfg.car).race));
  const tags = race.drivers.map((d, i) => tag(i ? d.name : 'EU', i ? '' : 'me'));
  const ghost = rec ? { car: scene.car(0x93c5fd, true), tag: tag('RECORDE', 'ghost'), rec } : null;
  $('tags').replaceChildren(...tags, ...(ghost ? [ghost.tag] : []));
  $('lights').replaceChildren(...Array.from({ length: 5 }, () => document.createElement('i')));
  $('lights').hidden = false;
  game = { race, me, scene, cars, tags, ghost, key, path: [0], sample: 0, lit: 0, acc: 0, last: 0, bannerT: 0, over: 0, line: ideal(C, me.p).points };
  $('menu').hidden = true; $('end').hidden = true; $('hud').hidden = false;
  banner('');
  release();
  sound.start();
}

/** @param {string} text @param {string} cls */
function tag(text, cls) {
  const el = document.createElement('div');
  el.className = `tag ${cls}`;
  el.textContent = text;
  return el;
}

/** @param {string} top @param {string} [main] @param {boolean} [good] */
function banner(top, main = '', good = false) {
  const el = $('banner');
  el.replaceChildren();
  if (top) {
    el.append(top);
    const em = document.createElement('em');
    em.textContent = main;
    em.className = good ? 'good' : '';
    el.append(em);
  }
  el.classList.toggle('show', !!top);
  if (game) game.bannerT = 2.8;
}

/** @param {number} k */
function cornerNews(k) {
  const r = game.me.report[k];
  const lost = `${r.lost >= 0 ? '+' : '−'}${Math.abs(r.lost).toFixed(2).replace('.', ',')} s`;
  if (r.out) banner(`Curva ${r.n} · escapou`, lost);
  else if (r.slid) banner(`Curva ${r.n} · escorregou`, lost);
  else if (r.lost < 0.3) banner(`Curva ${r.n}`, `perfeita! ${lost}`, true);
  else if (r.brakeDiff !== null && r.brakeDiff > 8) banner(`Freou ${Math.round(r.brakeDiff)} m antes`, lost);
  else if (r.brakeDiff !== null && r.brakeDiff < -8) banner(`Freou ${Math.round(-r.brakeDiff)} m tarde`, lost);
  else banner(`Curva ${r.n} · acelere antes`, lost);
}

function events() {
  const { race, me } = game;
  for (const e of race.events.splice(0)) {
    if (e.e === 'go') { sound.go(); $('lights').hidden = true; }
    if (e.i !== 0) continue;
    if (e.e === 'jump') banner('Queimou a largada', '+1 s');
    if (e.e === 'slide') navigator.vibrate?.(60);
    if (e.e === 'off') { sound.skid(); banner(me.hot ? 'Freou tarde demais' : 'Acelerou cedo demais', 'foi para a grama'); navigator.vibrate?.(200); }
    if (e.e === 'corner') cornerNews(e.k);
    if (e.e === 'finish') { game.over = 2.2; sound.stop(); banner('Chegada!', fmt(total(me)), true); }
  }
}

function hud() {
  const { race, me } = game;
  const C = race.C;
  $('time').textContent = fmt(total(me));
  const order = ranking(race);
  const pos = order.indexOf(me);
  $('pos').textContent = `${pos + 1}º de ${order.length}`;
  $('prog').style.width = `${Math.min(100, (me.s / C.finish) * 100)}%`;
  const rival = order[pos === 0 ? 1 : 0];
  $('myKmh').textContent = String(Math.round(me.v * 3.6));
  $('rvKmh').textContent = String(Math.round(rival.v * 3.6));
  $('rvName').textContent = `${rival.name.toUpperCase()} · ${pos === 0 ? '2º' : '1º'}`;
  const gap = me.s - rival.s;
  $('gapM').textContent = `${gap >= 0 ? '+' : '−'}${Math.abs(gap) < 20 ? Math.abs(gap).toFixed(1).replace('.', ',') : Math.round(Math.abs(gap))} m`;
  const bar = $('gapBar'), w = Math.min(50, Math.abs(gap));
  bar.style.width = `${w}%`;
  bar.style.left = `${gap >= 0 ? 50 : 50 - w}%`;
  bar.style.background = gap >= 0 ? '#c8f31d' : '#ff4b33';

  $('gear').textContent = `${me.gear}ª`;
  $('rpm').style.width = `${me.rpm * 100}%`;
  const grip = $('grip');
  grip.style.width = `${Math.min(100, (me.grip / 1.15) * 100)}%`;
  grip.style.background = me.grip > 1.04 ? '#ff4b33' : me.grip > 0.85 ? '#facc15' : '#c8f31d';
  $('gas').style.setProperty('--k', String(me.thr));
  $('brake').style.setProperty('--k', String(me.brk));
  cue();
}

/** A placa da próxima curva: velocidade para manter e o que fazer agora. */
function cue() {
  const { race, me } = game;
  const C = race.C, k = me.corner, c = C.corners[k], box = $('next');
  box.hidden = !c || me.done || race.lights > 0;
  if (c && !me.done) {
    const limit = Math.round(Math.sqrt(me.p.lat * c.radius) * 3.6);
    const kmh = me.v * 3.6, bp = game.line[k], dist = c.start - me.s;
    const fast = me.v > targetSpeed(C, me) + 1;
    let state = '', title = '', sub = '';
    if (me.wide > 0.5 && me.off <= 0) { state = 'stop'; title = 'ESCORREGANDO!'; sub = 'alivie o pé até o carro voltar'; }
    else if (dist <= 0 && me.s >= c.apex) { state = 'go'; title = 'ACELERE!'; sub = 'a curva está abrindo'; }
    else if (fast && (dist <= 0 || (bp >= 0 && me.s > bp - me.v * 0.3))) {
      state = 'stop'; title = 'FREIE!'; sub = `reduza até ${limit} km/h`;
    } else if (!fast && me.brake) {
      state = 'go'; title = 'SOLTE O FREIO!'; sub = `já chegou a ${limit} km/h · segurando, o carro para`;
    } else if (!fast && dist <= 0) {
      state = 'ok'; title = `✓ MANTENHA ${limit}`; sub = 'espere o meio da curva para acelerar';
    } else {
      title = `CURVA ${c.side > 0 ? '↱' : '↰'} em ${Math.max(0, Math.round(dist / 5) * 5)} m`;
      sub = kmh > limit ? `entre a ${limit} km/h` : 'pode acelerar';
    }
    if (!cfg.help && state === 'stop') { state = ''; title = `CURVA em ${Math.max(0, Math.round(dist))} m`; }
    $('nextKmh').textContent = String(limit);
    $('nextTitle').textContent = title;
    $('nextSub').textContent = sub;
    box.className = state;
  }
}

function draw(/** @type {number} */ dt) {
  const { race, me, scene, cars, tags, ghost } = game;
  // entre um passo e outro da física, avança um tiquinho: movimento sem trancos
  const at = (/** @type {any} */ d) => d.s + (race.lights <= 0 ? d.v * game.acc : 0);
  /** afastamento do carro: faixa + traçado de corrida + o quanto abriu */
  const lane = (/** @type {any} */ d, /** @type {number} */ i) => LANES[i] * 0.7 + lineAt(race.C, d.corner, d.s)
    + d.wideSide * (d.wide + (d.off > 0 ? Math.sin((d.off / 1.6) * Math.PI) * 2.5 : 0));
  if (cfg.help && !me.done) {
    // linha na pista: segue o traçado do jogador e muda de cor com a velocidade dele
    const corners = race.C.corners, I = race.ideals[0];
    let k = me.corner;
    scene.guide(at(me), (s) => {
      while (k < corners.length && corners[k].end <= s) k++;
      return LANES[0] * 0.7 + lineAt(race.C, k, s);
    }, (s) => lineColor(I, s, me.v), race.C.finish);
  } else scene.guide(null);
  scene.follow(at(me), dt, lane(me, 0), me.v, me.along, (me.v / 55) * 0.05 + (me.wide > 0.3 ? 0.14 : 0));
  race.drivers.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const wob = d.off > 0 ? Math.sin(d.off * 22) * 0.2 : 0;
    const slide = d.off > 0 ? 0 : -d.wideSide * Math.min(0.22, d.wide * 0.06); // escorregando, o carro aponta para dentro
    cars[i].place(at(d), lane(d, i), d.braking, wob + slide, Math.max(-0.05, Math.min(0.03, d.along * 0.006)));
  });
  if (ghost) ghost.car.place(ghostAt(ghost.rec, race.time), 0, false);
  scene.render();
  const put = (/** @type {HTMLElement} */ el, /** @type {any} */ car, /** @type {number} */ s) => {
    const p = scene.screen(car.group);
    const near = Math.abs(s - me.s) < 90 && s > me.s - 7;
    el.hidden = !p.ok || !near;
    el.style.left = `${p.x}px`; el.style.top = `${p.y}px`;
  };
  race.drivers.forEach((/** @type {any} */ d, /** @type {number} */ i) => put(tags[i], cars[i], d.s));
  if (ghost) put(ghost.tag, ghost.car, ghostAt(ghost.rec, race.time));
}

function frame(/** @type {number} */ now) {
  requestAnimationFrame(frame);
  if (!game || !$('menu').hidden || !$('end').hidden) return;
  const dt = Math.min(0.1, (now - (game.last || now)) / 1000);
  game.last = now;
  if (game.drag) { dragFrame(dt); return; }
  const { race, me } = game;
  game.acc += dt;
  while (game.acc >= DT) {
    game.acc -= DT;
    step(race);
    if (race.lights <= 0 && !me.done) {
      game.sample += DT;
      if (game.sample >= 0.2) { game.sample -= 0.2; game.path.push(me.s); }
    }
    events();
  }
  lights(race.lights);
  sound.motor(me.rpm, me.done ? 0 : me.thr, me.off > 0 ? 0 : Math.min(1, me.wide / 2));
  if (game.bannerT > 0 && (game.bannerT -= dt) <= 0) $('banner').classList.remove('show');
  hud();
  draw(dt);
  if (me.done && (game.over -= dt) <= 0) finish();
}

/** As cinco luzes acendem uma a uma e apagam juntas. @param {number} left segundos até apagar */
function lights(left) {
  if (left <= 0) return;
  const lit = Math.min(5, Math.max(0, Math.floor((3.2 - left) / 0.5) + 1));
  if (lit > game.lit) { game.lit = lit; sound.light(); }
  [...$('lights').children].forEach((el, i) => el.classList.toggle('on', i < lit));
}

// ---------------- Arrancada ----------------
function startDrag() {
  const D = newDrag(cfg.car, cfg.level);
  const scene = createScene(canvas, { T: buildStrip(START + QUARTER + 300), len: 'trecho', finish: START + QUARTER + 2, corners: [], startLine: START + 3 });
  scene.resize();
  const color = carById(cfg.car).color, wing = !!carById(cfg.car).race;
  const cars = [scene.car(color, false, wing), scene.car(color === 0xff4b33 ? 0x7c3aed : 0xff4b33, false, wing)];
  const tags = [tag('EU', 'me'), tag(D.bot.name, '')];
  $('tags').replaceChildren(...tags);
  $('lights').replaceChildren(...Array.from({ length: 5 }, () => document.createElement('i')));
  $('lights').hidden = false;
  game = { drag: true, D, me: D.me, scene, cars, tags, key: `${cfg.car}|arrancada`, lit: 0, acc: 0, last: 0, bannerT: 0, over: 0 };
  $('menu').hidden = true; $('end').hidden = true; $('hud').hidden = false;
  banner('');
  release();
  sound.start();
}

const SHIFT_TEXT = { perfeita: 'troca perfeita!', cedo: 'cedo demais · perdeu força', tarde: 'tarde · bateu no corte' };
const LAUNCH_TEXT = { perfeita: 'perfeita!', patinou: 'patinou · giro alto demais', afogou: 'afogou · giro baixo demais' };

function dragFrame(/** @type {number} */ dt) {
  const { D, me, scene, cars, tags } = game;
  game.acc += dt;
  while (game.acc >= DT) {
    game.acc -= DT;
    stepDrag(D);
    for (const e of D.events.splice(0)) {
      if (e.e === 'go') { sound.go(); $('lights').hidden = true; }
      if (e.i !== 0) continue;
      if (e.e === 'launch') { banner('Largada', LAUNCH_TEXT[/** @type {'perfeita'} */ (e.q)], e.q === 'perfeita'); if (e.q === 'patinou') sound.skid(); }
      if (e.e === 'shift') banner(`${me.gear - 1}ª → ${me.gear}ª`, SHIFT_TEXT[/** @type {'perfeita'} */ (e.q)], e.q === 'perfeita');
      if (e.e === 'finish') { game.over = 2.2; banner('Chegada!', `${fmt(me.time)} s`, true); }
    }
  }
  lights(D.lights);
  const spin = me.launch === 'patinou' && me.launchT > 0;
  sound.motor(me.rpm, me.done ? 0 : me.gas ? 1 : 0.2, spin ? 0.8 : 0);
  if (game.bannerT > 0 && (game.bannerT -= dt) <= 0) $('banner').classList.remove('show');

  // painel
  const bot = D.bot, ahead = me.s >= bot.s;
  $('time').textContent = fmt(me.done ? me.time : D.time);
  $('pos').textContent = `${ahead ? 1 : 2}º de 2`;
  $('prog').style.width = `${Math.min(100, (me.s / QUARTER) * 100)}%`;
  $('myKmh').textContent = String(Math.round(me.v * 3.6));
  $('rvKmh').textContent = String(Math.round(bot.v * 3.6));
  $('rvName').textContent = `${bot.name.toUpperCase()} · ${ahead ? '2º' : '1º'}`;
  const gap = me.s - bot.s;
  $('gapM').textContent = `${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(1).replace('.', ',')} m`;
  const bar = $('gapBar'), w = Math.min(50, Math.abs(gap) * 2);
  bar.style.width = `${w}%`;
  bar.style.left = `${gap >= 0 ? 50 : 50 - w}%`;
  bar.style.background = gap >= 0 ? '#c8f31d' : '#ff4b33';
  $('gear').textContent = `${me.gear}ª`;
  $('rpm').style.width = `${me.rpm * 100}%`;
  const last = me.gear >= me.p.tops.length, zone = me.launch === null ? LAUNCH : SHIFT_ZONE;
  $('zone').style.left = `${zone[0] * 100}%`;
  $('zone').style.width = last && me.launch !== null ? '0' : `${(zone[1] - zone[0]) * 100}%`;
  $('gas').style.setProperty('--k', me.gas ? '1' : '0');
  $('brake').style.setProperty('--k', held.brake.size ? '1' : '0');
  const box = $('next');
  box.hidden = me.done;
  $('nextKmh').textContent = `${me.gear}ª`;
  let state = '', title = '', sub = '';
  if (me.launch === null && D.lights > 0) { title = 'GIRO NA FAIXA VERDE'; sub = 'dê toques no ACELERA até as luzes apagarem'; state = me.rpm >= LAUNCH[0] && me.rpm <= LAUNCH[1] ? 'ok' : ''; }
  else if (me.launch === null) { state = 'go'; title = 'ACELERE!'; sub = 'as luzes apagaram'; }
  else if (!last && me.rpm >= SHIFT_ZONE[0]) { state = 'stop'; title = 'TROQUE!'; sub = 'toque em MARCHA agora'; }
  else { title = last ? 'PÉ NO FUNDO' : 'SEGURE O ACELERA'; sub = last ? 'última marcha' : 'troque quando o giro chegar no verde'; }
  $('nextTitle').textContent = title;
  $('nextSub').textContent = sub;
  box.className = state;

  // cena
  const at = (/** @type {any} */ d) => START + d.s + (D.lights <= 0 ? d.v * game.acc : 0);
  scene.guide(null);
  scene.follow(at(me), dt, LANES[0], me.v, me.along, (me.v / 55) * 0.05 + (spin ? 0.14 : 0));
  D.cars.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const wob = d.launch === 'patinou' && d.launchT > 0 ? Math.sin(d.launchT * 30) * 0.05 : 0;
    cars[i].place(at(d), LANES[i], d.done, wob, Math.max(-0.05, Math.min(0.035, d.along * 0.007)));
  });
  scene.render();
  D.cars.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const p = scene.screen(cars[i].group);
    tags[i].hidden = !p.ok || d.s < me.s - 7 || d.s > me.s + 90;
    tags[i].style.left = `${p.x}px`; tags[i].style.top = `${p.y}px`;
  });
  if (me.done && (game.over -= dt) <= 0) dragFinish();
}

function dragFinish() {
  const { D, me } = game;
  let guard = 0;
  while (!D.over && guard++ < 60 * 120) stepDrag(D);
  sound.stop();
  const isRecord = saveRecord(game.key, me.time, [0]);
  const order = [...D.cars].sort((a, b) => a.time - b.time);
  $('endTitle').textContent = order[0] === me ? '🏆 Você venceu!' : '2º lugar';
  $('endSub').textContent = `Seu tempo nos 402 m: ${fmt(me.time)} s · chegou a ${Math.round(me.top * 3.6)} km/h${isRecord ? ' · NOVO RECORDE!' : ''}`;
  $('rank').replaceChildren(...order.map((d, i) => {
    const li = document.createElement('li');
    li.className = d === me ? 'me' : '';
    const a = document.createElement('span'), b = document.createElement('b');
    a.textContent = `${i + 1}º ${d.name}`;
    b.textContent = i ? `+${fmt(d.time - order[0].time)}` : fmt(d.time);
    li.append(a, b);
    return li;
  }));
  $('endH').textContent = 'Largada e trocas de marcha';
  const cls = (/** @type {string} */ q) => (q === 'perfeita' ? 'ok' : 'bad');
  const react = me.reaction ? ` · demorou ${me.reaction.toFixed(2).replace('.', ',')} s para acelerar` : '';
  $('corners').innerHTML = `<tr><th>Momento</th><th>Como foi</th></tr><tr><td>Largada</td><td class="${cls(me.launch)}">${LAUNCH_TEXT[/** @type {'perfeita'} */ (me.launch)]}${react}</td></tr>`
    + me.shifts.map((/** @type {any} */ s) => `<tr><td>${s.from}ª → ${s.from + 1}ª</td><td class="${cls(s.q)}">${SHIFT_TEXT[/** @type {'perfeita'} */ (s.q)]}</td></tr>`).join('');
  $('hud').hidden = true; $('end').hidden = false; $('tags').replaceChildren();
}

function finish() {
  const { race, me } = game;
  // quem ainda não chegou termina em seguida, para a classificação sair completa
  let guard = 0;
  while (!race.over && guard++ < 60 * 900) step(race);
  sound.stop();
  game.path.push(race.C.finish);
  const isRecord = saveRecord(game.key, total(me), game.path);
  const order = ranking(race);
  const pos = order.indexOf(me) + 1;
  const best = race.ideals[0].t[race.ideals[0].t.length - 1], m = medal(total(me), best);
  $('endTitle').textContent = `${pos === 1 ? '🏆 Você venceu!' : `${pos}º lugar`}${m ? ` · ${m}` : ''}`;
  $('endSub').textContent = `Seu tempo: ${fmt(total(me))}${me.penalty ? ` (com +${me.penalty} s de largada queimada)` : ''} · volta perfeita: ${fmt(race.ideals[0].t[race.ideals[0].t.length - 1])}${isRecord ? ' · NOVO RECORDE!' : ''}`;
  $('rank').replaceChildren(...order.map((d, i) => {
    const li = document.createElement('li');
    li.className = d === me ? 'me' : '';
    const a = document.createElement('span'), b = document.createElement('b');
    a.textContent = `${i + 1}º ${d.name}`;
    b.textContent = i ? `+${fmt(total(d) - total(order[0]))}` : fmt(total(d));
    li.append(a, b);
    return li;
  }));
  $('endH').textContent = 'Curva a curva (perto da volta perfeita)';
  $('corners').innerHTML = '<tr><th>Curva</th><th>Freada</th><th>Perdeu</th></tr>' + me.report.map((r) => {
    const brake = r.out ? 'escapou' : r.slid ? 'escorregou' : r.brakeDiff === null ? '—' : Math.abs(r.brakeDiff) <= 8 ? 'no ponto' : `${Math.round(Math.abs(r.brakeDiff))} m ${r.brakeDiff > 0 ? 'antes' : 'tarde'}`;
    return `<tr><td>${r.n}</td><td>${brake}</td><td class="${r.lost < 0.3 ? 'ok' : r.lost > 0.6 ? 'bad' : ''}">${r.lost.toFixed(2).replace('.', ',')} s</td></tr>`;
  }).join('');
  $('hud').hidden = true; $('end').hidden = false; $('tags').replaceChildren();
}

function quit() {
  sound.stop();
  $('hud').hidden = true; $('end').hidden = true; $('menu').hidden = false; $('tags').replaceChildren();
  menu();
}

// ---- pedais: dá para segurar os dois; soltar fora do botão também solta ----
/** @type {Record<'gas'|'brake', Set<string>>} */
const held = { gas: new Set(), brake: new Set() };
function sync() {
  for (const k of /** @type {const} */ (['gas', 'brake'])) {
    $(k).classList.toggle('on', held[k].size > 0);
    if (game) game.me[k] = held[k].size > 0;
  }
}
function release() { held.gas.clear(); held.brake.clear(); sync(); }
for (const k of /** @type {const} */ (['gas', 'brake'])) {
  const el = $(k);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); held[k].add(`p${e.pointerId}`); sync(); if (k === 'brake' && game?.drag) game.me.shift = true; });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    el.addEventListener(type, (e) => { held[k].delete(`p${/** @type {PointerEvent} */ (e).pointerId}`); sync(); });
  }
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
const KEYS = /** @type {Record<string, 'gas'|'brake'>} */ ({ ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake' });
window.addEventListener('keydown', (e) => {
  const k = KEYS[e.code];
  if (!k || $('hud').hidden) return;
  e.preventDefault(); held[k].add(e.code); sync();
  if (k === 'brake' && game?.drag && !e.repeat) game.me.shift = true;
});
window.addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) { held[k].delete(e.code); sync(); } });
window.addEventListener('blur', release);
window.addEventListener('resize', () => game?.scene.resize());

$('start').onclick = start;
$('again').onclick = start;
$('toMenu').onclick = quit;
$('quit').onclick = quit;
$('mute').onclick = () => { $('mute').textContent = sound.toggle() ? '🔊' : '🔇'; };

menu();
requestAnimationFrame(frame);
