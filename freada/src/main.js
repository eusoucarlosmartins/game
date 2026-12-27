// main.js — menu, pedais, painel e o laço do jogo.
import { CARS, physics, drive, resist } from './cars.js';
import { CIRCUITS, buildCircuit, buildStrip } from './track.js';
import { course, driver, newRace, step, total, ranking, fmt, ideal, carById, lineAt, lineColor, advice, DT } from './sim.js';
import { createScene, LANES } from './scene.js';
import { LOOKS, MAX_Q } from './looks.js';
import { createSound } from './sound.js';
import { recordKey, getRecord, saveRecord, ghostAt } from './records.js';
import { hostRoom, joinRoom } from '../../futebol/src/net.js';
import { PREFIX, SEND_EVERY, cleanName, startMsg, readStart, posMsg, readPos, readDone, pedalForce } from './online.js';
import { CHAPTERS, STAGES, PRICE, PARTS, maxLevel, levels, cleanSave, tunedCar, rivalCar, rivalSkills, dragLevel, upgradeCost, chapterOpen, blocked, carFor, resume, ways, take, nextStage, starsFor, award, buyCar, buyUpgrade } from './campaign.js';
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
const MODES = [{ id: 'campanha', name: '🏆 Campanha' }, { id: 'circuito', name: '🏁 Circuito' }, { id: 'arrancada', name: '🚦 Arrancada 402 m' }];
const START = 60; // onde os carros ficam parados na reta da arrancada (m)

/** @type {{ mode: string, car: string, track: string, len: 'trecho' | 'volta', level: string, help: boolean, look: string, gfx: string }} */
const cfg = { mode: 'circuito', car: 'gol', track: 'interlagos', len: 'trecho', level: 'facil', help: true, look: 'tarde', gfx: 'auto' };
const SKIES = Object.entries(LOOKS).map(([id, l]) => ({ id, name: l.name }));
const GFX = [{ id: 'auto', name: 'Automática' }, { id: 'alta', name: 'Bonita' }, { id: 'leve', name: 'Leve' }];
/** Nível que este aparelho aguentou da última vez. */
let handled = MAX_Q;
try { handled = Number(localStorage.getItem('freada-nivel') ?? MAX_Q); if (!(handled >= 0 && handled <= MAX_Q)) handled = MAX_Q; } catch { /* sem memória */ }
const visual = () => ({
  look: cfg.look, quality: cfg.gfx === 'alta' ? MAX_Q : cfg.gfx === 'leve' ? 0 : handled, auto: cfg.gfx === 'auto',
  onQuality: (/** @type {number} */ q) => { handled = q; try { localStorage.setItem('freada-nivel', String(q)); } catch { /* sem espaço */ } },
});
try { Object.assign(cfg, JSON.parse(localStorage.getItem('freada-opcoes') || '{}')); } catch { /* opções padrão */ }

/** @type {any} */
let game = null;

/** @param {string} id @param {{ id: string, name: string }[]} list @param {'car'|'track'|'len'|'level'|'mode'|'look'|'gfx'} key @param {(item: any) => string} [html] */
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
  if (room.link && cfg.mode === 'campanha') cfg.mode = 'circuito'; // a campanha é só para um jogador
  const drag = cfg.mode === 'arrancada', camp = cfg.mode === 'campanha';
  chooser('modes', room.link ? MODES.slice(1) : MODES, 'mode');
  $('circuitOpts').hidden = drag;
  $('helpBox').hidden = drag;
  $('freeOpts').hidden = camp;
  $('campaign').hidden = $('resume').hidden = !camp;
  if (camp) campaignView();
  const card = (/** @type {any} */ c) => `<i style="background:#${c.color.toString(16).padStart(6, '0')}"></i>${c.name}<small>${c.cv} cv</small>`;
  chooser('cars', CARS.filter((c) => !c.race), 'car', card);
  chooser('raceCars', CARS.filter((c) => c.race), 'car', card);
  chooser('tracks', CIRCUITS, 'track');
  chooser('lens', LENS, 'len');
  chooser('levels', LEVELS, 'level');
  chooser('looks', SKIES, 'look');
  chooser('gfx', GFX, 'gfx');
  const c = carById(cfg.car);
  $('carInfo').textContent = `${c.desc} ${c.kg} kg · 0 a 100 em ${String(c.t100).replace('.', ',')} s · máxima ${c.vmax} km/h · 100 a 0 em ${String(c.brake100).replace('.', ',')} m${c.id === 'sandero' ? '' : c.race ? ' (só potência e peso são oficiais; o resto é estimado)' : ' (frenagem estimada)'}`;
  const r = getRecord(drag ? `${cfg.car}|arrancada` : recordKey(cfg.car, cfg.track, cfg.len));
  if (drag) $('record').textContent = r ? `🏁 Seu recorde nos 402 m com este carro: ${fmt(r.time)} s` : 'Sem recorde nos 402 m com este carro ainda.';
  else $('record').textContent = r ? `${medal(r.time, perfect()) || '🏁'} Seu recorde aqui: ${fmt(r.time)} · volta perfeita ${fmt(perfect())} (o recorde aparece como carro transparente)` : `Sem recorde aqui ainda. Volta perfeita: ${fmt(perfect())}`;
  /** @type {HTMLInputElement} */ ($('help')).checked = cfg.help;
  roomView();
}

/** O que está valendo nesta corrida: a escolha do menu ou, online, a de quem criou a sala. */
/** @type {typeof cfg & { stage: import('./campaign.js').Stage | null }} */
let play = { ...cfg, stage: null };

/** @param {{ mode: string, car: string, track: string, len: 'trecho' | 'volta', stage?: import('./campaign.js').Stage }} [conf] @param {number} [wait] segundos até as luzes apagarem */
function start(conf, wait = 3 + Math.random()) {
  cfg.help = /** @type {HTMLInputElement} */ ($('help')).checked;
  try { localStorage.setItem('freada-opcoes', JSON.stringify(cfg)); } catch { /* sem espaço */ }
  play = { ...cfg, stage: null, ...conf };
  const st = play.stage;
  game?.scene.dispose(); closeShow();
  $('hud').classList.toggle('drag', play.mode === 'arrancada');
  $('brakeLabel').textContent = play.mode === 'arrancada' ? 'MARCHA' : 'FREIO';
  $('zone').style.width = '0';
  if (play.mode === 'arrancada') { startDrag(wait); return; }
  const C = course(buildCircuit(play.track, st?.part), play.len);
  const level = LEVELS.find((l) => l.id === play.level) || LEVELS[0];
  const me = driver(play.car, 'Você', true, undefined, st ? tunedCar(save, play.car) : undefined);
  const rivals = room.link ? [other()] : st ? rivalSkills(st).map((s, i) => driver(st.rival, NAMES[i], false, { early: s.early + Math.random() * 8, lazy: s.lazy + Math.random() * 6 }, rivalCar(st))) : level.skill.map(([early, lazy], i) => driver(play.car, NAMES[i], false, { early: early + Math.random() * 8, lazy: lazy + Math.random() * 6 }));
  const race = newRace(C, [me, ...rivals], wait);
  const scene = createScene(canvas, C, visual());
  scene.resize();
  const key = st ? '' : recordKey(play.car, play.track, play.len); // o recorde vale só para o carro original
  const rec = key ? getRecord(key) : null;
  const color = carById(play.car).color;
  const paints = [color, 0xff4b33, 0x2563eb, 0xf59e0b].map((c, i) => (i && c === color ? 0x7c3aed : c));
  const cars = race.drivers.map((_, i) => scene.car(paints[i], false, i && st ? st.rival : play.car));
  const tags = race.drivers.map((d, i) => tag(i ? d.name : 'EU', i ? '' : 'me'));
  const ghost = rec && !room.link ? { car: scene.car(0x93c5fd, true, play.car), tag: tag('RECORDE', 'ghost'), rec } : null;
  $('tags').replaceChildren(...tags, ...(ghost ? [ghost.tag] : []));
  $('lights').replaceChildren(...Array.from({ length: 5 }, () => document.createElement('i')));
  $('lights').hidden = false;
  game = { online: !!room.link, remote: room.link ? rivals[0] : null, send: 0, race, me, scene, cars, tags, ghost, key, path: [0], sample: 0, lit: 0, acc: 0, last: 0, bannerT: 0, over: 0, spot: null };
  $('menu').hidden = true; $('end').hidden = true; $('hud').hidden = false;
  banner('');
  release();
  sound.start();
}

/** O carro do outro jogador. */
function other() {
  const d = driver(play.car, room.name);
  d.remote = true;
  return d;
}

/** Em pixels inteiros e por transform: com left/top o Safari deixava riscos para trás. @param {HTMLElement} el @param {{ x: number, y: number }} p */
function moveTag(el, p) {
  if (!el.hidden) el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0) translate(-50%, -100%)`;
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
  else if (r.call === 'early') banner(`Freou ${Math.round(r.brakeDiff)} m antes`, lost);
  else if (r.call === 'late') banner(`Freou ${Math.round(-r.brakeDiff)} m tarde`, lost);
  else if (r.slow > 6) banner(r.call ? `Freou no ponto, mas demais: entrou ${r.slow} km/h devagar` : `Entrou ${r.slow} km/h devagar`, lost);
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
    if (e.e === 'finish') { game.over = 2.2; tellDone(total(me)); sound.stop(); banner('Chegada!', fmt(total(me)), true); }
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
  game.spot = null;
  if (c && !me.done) {
    const limit = Math.round(Math.sqrt(me.p.lat * c.radius) * 3.6);
    const dist = c.start - me.s, { act, left } = advice(C, race.ideals[0], me), m = (/** @type {number} */ x) => Math.max(0, Math.round(x / 5) * 5);
    // a faixa na pista fica onde o pé tem que ir ao freio, para a velocidade de agora
    game.spot = (act === 'soon' || (act === 'free' && left < 160)) && !me.brake ? me.s + left - me.v * 0.15 : null;
    let state = '', title = '', sub = '';
    if (act === 'ease') { state = 'stop'; title = 'ESCORREGANDO!'; sub = 'alivie o pé até o carro voltar'; }
    else if (act === 'gas') { state = 'go'; title = 'ACELERE!'; sub = 'a curva está abrindo'; }
    else if (act === 'brake') {
      state = 'stop'; title = 'FREIE!';
      sub = me.brake && me.brakeAmt < 0.95 ? `só ${Math.round(me.brakeAmt * 100)}% de freio: suba o dedo no pedal` : `reduza até ${limit} km/h`;
    } else if (act === 'release') { state = 'go'; title = 'SOLTE O FREIO!'; sub = `já chegou a ${limit} km/h · segurando, o carro para`; }
    else if (act === 'hold') { state = 'ok'; title = `✓ MANTENHA ${limit}`; sub = 'meia força no ACELERA segura a velocidade'; }
    else if (act === 'soon') { state = 'soon'; title = me.brake ? 'FREOU CEDO' : `FREIE EM ${m(left)} m`; sub = me.brake ? 'dá para acelerar mais um pouco' : 'na faixa vermelha e branca da pista'; }
    else {
      title = `CURVA ${c.side > 0 ? '↱' : '↰'} em ${m(dist)} m`;
      sub = left === Infinity ? 'pode acelerar: não precisa frear' : me.brake ? 'ainda é cedo para frear' : `entre a ${limit} km/h`;
    }
    if (!cfg.help && (state === 'stop' || state === 'soon') && act !== 'ease') { state = ''; title = `CURVA em ${Math.max(0, Math.round(dist))} m`; }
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
    const push = me.gas && !me.brake ? Math.max(0, drive(me.p, me.v) - resist(me.p, me.v)) : 0; // o carro ainda vai ganhar velocidade até lá
    scene.guide(at(me), (s) => {
      while (k < corners.length && corners[k].end <= s) k++;
      return LANES[0] * 0.7 + lineAt(race.C, k, s);
    }, (s) => lineColor(I, s, push ? Math.sqrt(me.v ** 2 + 2 * push * Math.min(90, Math.max(0, s - me.s))) : me.v), race.C.finish);
    scene.mark(game.spot !== null && game.spot > me.s ? game.spot : null);
  } else { scene.guide(null); scene.mark(null); }
  scene.follow(at(me), dt, lane(me, 0), me.v, me.along, (me.v / 55) * 0.05 + (me.wide > 0.3 ? 0.14 : 0));
  race.drivers.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const wob = d.off > 0 ? Math.sin(d.off * 22) * 0.2 : 0;
    const slide = d.off > 0 ? 0 : -d.wideSide * Math.min(0.22, d.wide * 0.06); // escorregando, o carro aponta para dentro
    cars[i].place(at(d), lane(d, i), d.braking, wob + slide, Math.max(-0.05, Math.min(0.03, d.along * 0.006)));
  });
  if (ghost) ghost.car.place(ghostAt(ghost.rec, race.time), 0, false);
  scene.wheels(dt, race.drivers.map((/** @type {any} */ d, /** @type {number} */ i) => ({ car: cars[i], v: d.v, off: d.off > 0, slip: Math.max(Math.min(1, d.wide / 2), d.brk > 0.9 && d.v > 12 ? 0.3 : 0) })));
  scene.render();
  const put = (/** @type {HTMLElement} */ el, /** @type {any} */ car, /** @type {number} */ s) => {
    const p = scene.screen(car.group);
    const near = Math.abs(s - me.s) < 90 && s > me.s - 7;
    el.hidden = !p.ok || !near;
    moveTag(el, p);
  };
  race.drivers.forEach((/** @type {any} */ d, /** @type {number} */ i) => put(tags[i], cars[i], d.s));
  if (ghost) put(ghost.tag, ghost.car, ghostAt(ghost.rec, race.time));
}

function frame(/** @type {number} */ now) {
  requestAnimationFrame(frame);
  if (!$('menu').hidden) { showFrame(now); return; }
  if (!game || !$('menu').hidden || !$('end').hidden) return;
  const dt = Math.min(0.1, (now - (game.last || now)) / 1000);
  game.last = now;
  if (game.online && room.link && (game.send -= dt) <= 0 && !game.me.done) { game.send = SEND_EVERY; room.link.send(posMsg(game.me)); }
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

// ---------------- Vitrine: o carro escolhido aparece na pista, atrás do menu ----------------
/** @type {{ scene: ReturnType<typeof createScene>, look: string, gfx: string, id: string, car: any, last: number } | null} */
let show = null;
let showOff = false;
function closeShow() { show?.scene.dispose(); show = null; }
/** @param {number} now */
function showFrame(now) {
  if (showOff || (show && now - show.last < 30)) return; // 30 por segundo bastam no menu
  try {
    if (!show || show.look !== cfg.look || show.gfx !== cfg.gfx) {
      game?.scene.dispose(); game = null; closeShow();
      const scene = createScene(canvas, course(buildCircuit(cfg.track), 'trecho'), visual());
      scene.resize(); show = { scene, look: cfg.look, gfx: cfg.gfx, id: '', car: null, last: now };
    }
    const id = cfg.mode === 'campanha' && carById(save.car) ? save.car : cfg.car;
    if (show.id !== id) { if (show.car) show.scene.drop(show.car); show.id = id; show.car = show.scene.car(carById(id).color, false, id); show.car.place(30, LANES[0], false); }
    show.scene.showcase(Math.min(0.1, (now - show.last) / 1000)); show.last = now;
    show.scene.render();
  } catch { showOff = true; closeShow(); } // sem 3D no menu, o jogo segue igual
}
$('menu').addEventListener('scroll', () => $('menu').style.setProperty('--dim', String(Math.min(0.86, $('menu').scrollTop / 260))), { passive: true });

/** As cinco luzes acendem uma a uma e apagam juntas. @param {number} left segundos até apagar */
function lights(left) {
  if (left <= 0) return;
  const lit = Math.min(5, Math.max(0, Math.floor((3.2 - left) / 0.5) + 1));
  if (lit > game.lit) { game.lit = lit; sound.light(); }
  [...$('lights').children].forEach((el, i) => el.classList.toggle('on', i < lit));
}

// ---------------- Arrancada ----------------
function startDrag(/** @type {number} */ wait) {
  const st = play.stage;
  const D = st ? newDrag(st.rival, dragLevel(st), Math.random, tunedCar(save, play.car)) : newDrag(play.car, play.level);
  D.lights = wait;
  if (room.link) { D.bot.ai = null; D.bot.remote = true; D.bot.name = room.name; }
  const scene = createScene(canvas, { T: buildStrip(START + QUARTER + 300), len: 'trecho', finish: START + QUARTER + 2, corners: [], startLine: START + 3 }, visual());
  scene.resize();
  const color = carById(play.car).color, mine = play.car;
  const cars = [scene.car(color, false, mine), scene.car(color === 0xff4b33 ? 0x7c3aed : 0xff4b33, false, st ? st.rival : mine)];
  const tags = [tag('EU', 'me'), tag(D.bot.name, '')];
  $('tags').replaceChildren(...tags);
  $('lights').replaceChildren(...Array.from({ length: 5 }, () => document.createElement('i')));
  $('lights').hidden = false;
  game = { online: !!room.link, remote: room.link ? D.bot : null, send: 0, drag: true, D, me: D.me, scene, cars, tags, key: st ? '' : `${play.car}|arrancada`, lit: 0, acc: 0, last: 0, bannerT: 0, over: 0 };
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
      if (e.e === 'finish') { game.over = 2.2; tellDone(me.time); banner('Chegada!', `${fmt(me.time)} s`, true); }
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
  scene.wheels(dt, D.cars.map((/** @type {any} */ d, /** @type {number} */ i) => ({ car: cars[i], v: d.v, off: false, slip: d.launch && d.launchT > 0 ? (d.launch === 'patinou' ? 1 : 0.4) : 0 })));
  scene.render();
  D.cars.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const p = scene.screen(cars[i].group);
    tags[i].hidden = !p.ok || d.s < me.s - 7 || d.s > me.s + 90;
    moveTag(tags[i], p);
  });
  if (me.done && (game.over -= dt) <= 0) dragFinish();
}

/** Título e classificação do fim. Online, é refeito quando o outro jogador chega. */
function results() {
  const { me, remote } = game;
  const waiting = !!remote && !remote.done;
  const time = (/** @type {any} */ d) => (game.drag ? d.time : total(d));
  /** @type {any[]} */
  const order = game.drag
    ? [...game.D.cars].sort((a, b) => Number(b.done) - Number(a.done) || a.time - b.time)
    : ranking(game.race);
  const pos = order.indexOf(me) + 1;
  let m = '';
  if (!game.drag) { const t = game.race.ideals[0].t; m = medal(total(me), t[t.length - 1]); }
  $('endTitle').textContent = waiting ? `Esperando ${remote.name}…` : `${pos === 1 ? '🏆 Você venceu!' : `${pos}º lugar`}${m ? ` · ${m}` : ''}`;
  $('rank').replaceChildren(...order.map((d, i) => {
    const li = document.createElement('li');
    li.className = d === me ? 'me' : '';
    const a = document.createElement('span'), b = document.createElement('b');
    a.textContent = `${i + 1}º ${d.name}`;
    b.textContent = d.gaveUp ? 'desistiu' : !d.done ? 'correndo…' : i ? `+${fmt(time(d) - time(order[0]))}` : fmt(time(d));
    li.append(a, b);
    return li;
  }));
  const again = /** @type {HTMLButtonElement} */ ($('again'));
  again.hidden = !!room.link && !room.host;
  again.disabled = !!room.link && waiting;
  $('toMenu').textContent = play.stage ? 'Garagem e fases' : room.link && !room.host ? 'Voltar (quem criou a sala dá a próxima largada)' : 'Trocar carro ou pista';
}

function dragFinish() {
  const { D, me } = game;
  let guard = 0;
  while (!game.online && !D.over && guard++ < 60 * 120) stepDrag(D);
  sound.stop();
  const isRecord = !!game.key && saveRecord(game.key, me.time, [0]);
  results();
  stageResult(me.time <= D.bot.time ? 1 : 2, me.time - D.bot.time);
  $('endSub').textContent = `Seu tempo nos 402 m: ${fmt(me.time)} s · chegou a ${Math.round(me.top * 3.6)} km/h${isRecord ? ' · NOVO RECORDE!' : ''}`;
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
  while (!game.online && !race.over && guard++ < 60 * 900) step(race);
  sound.stop();
  game.path.push(race.C.finish);
  const isRecord = !!game.key && saveRecord(game.key, total(me), game.path);
  results();
  stageResult(ranking(race).indexOf(me) + 1);
  $('endSub').textContent = `Seu tempo: ${fmt(total(me))}${me.penalty ? ` (com +${me.penalty} s de largada queimada)` : ''} · volta perfeita: ${fmt(race.ideals[0].t[race.ideals[0].t.length - 1])}${isRecord ? ' · NOVO RECORDE!' : ''}`;
  $('endH').textContent = 'Curva a curva (perto da volta perfeita)';
  $('corners').innerHTML = '<tr><th>Curva</th><th>Freada</th><th>Perdeu</th></tr>' + me.report.map((r) => {
    const brake = r.out ? 'escapou' : r.slid ? 'escorregou' : r.brakeDiff === null ? '—' : r.call === 'ok' ? 'no ponto' : `${Math.round(Math.abs(r.brakeDiff))} m ${r.brakeDiff > 0 ? 'antes' : 'tarde'}`;
    return `<tr><td>${r.n}</td><td>${brake}</td><td class="${r.lost < 0.3 ? 'ok' : r.lost > 0.6 ? 'bad' : ''}">${r.lost.toFixed(2).replace('.', ',')} s</td></tr>`;
  }).join('');
  $('hud').hidden = true; $('end').hidden = false; $('tags').replaceChildren();
}

function quit() {
  sound.stop();
  // online, sair no meio da corrida conta como desistência, mas a sala continua
  if (game?.online && !game.me.done) room.link?.send({ t: 'quit' });
  $('hud').hidden = true; $('end').hidden = true; $('menu').hidden = false; $('tags').replaceChildren();
  menu();
}

// ---------------- Campanha ----------------
const SAVE = 'freada-campanha';
let save = cleanSave((() => { try { return JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch { return null; } })());
const keep = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* sem espaço */ } };
const coins = (/** @type {number} */ n) => `🪙 ${n.toLocaleString('pt-BR')}`;
let note = '';

/** @param {string} tagName @param {string} [cls] @param {string} [text] */
function el(tagName, cls = '', text = '') {
  const e = document.createElement(tagName);
  e.className = cls; e.textContent = text;
  return e;
}

/** @param {import('./campaign.js').Stage} st */
function startStage(st) {
  const why = blocked(save, st);
  if (why) { say(why); return; }
  start({ mode: st.mode, car: save.car, track: st.track, len: st.len, stage: st });
}
/** @param {string} text */
function say(text) { note = text; menu(); $('campNote').scrollIntoView({ block: 'center' }); }

/** Corre a fase; se o carro escolhido não serve nela, pega na garagem um que sirva. @param {import('./campaign.js').Stage} st */
function race(st) {
  const car = carFor(save, st);
  if (car && car !== save.car) { save.car = car; keep(); }
  startStage(st);
}

/** O botão grande no topo da campanha: começar ou continuar de onde parou. */
function resumeView() {
  const r = resume(save, play.stage?.id), st = r.stage, done = STAGES.filter((s) => save.stars[s.id]).length;
  const b = el('button', 'big go', { start: 'COMEÇAR CAMPANHA', continue: 'CONTINUAR', stars: 'BUSCAR 3 ESTRELAS', again: 'CORRER DE NOVO', power: 'CORRER PARA GANHAR MOEDAS' }[r.kind]);
  const where = st.mode === 'arrancada' ? '' : ` · ${CIRCUITS.find((t) => t.id === st.track)?.name}`, mine = tunedCar(save, r.car);
  b.append(el('small', '', `Capítulo ${st.chapter + 1}, fase ${st.n + 1}: ${st.name}${where}`), el('small', '', `com ${mine.name} · ${mine.cv} cv (mínimo ${st.min})`));
  b.onclick = () => race(st);
  const kids = [b, el('p', 'info', `${done} de ${STAGES.length} fases passadas. O progresso fica salvo sozinho ao fim de cada corrida.`)];
  if (r.kind === 'power') kids.unshift(...powerView(r.wanted));
  $('resume').replaceChildren(...kids);
}

/** Orientação: falta potência para a fase, e estes são os jeitos de chegar lá. @param {import('./campaign.js').Stage} st */
function powerView(st) {
  const best = save.cars.map((id) => tunedCar(save, id)).sort((x, y) => y.cv - x.cv)[0], all = ways(save, st);
  const tune = all.find((w) => !w.buy), shop = all.filter((w) => w.buy), rich = shop.filter((w) => w.cost <= save.coins).pop();
  const list = [...new Set([tune, shop[0], rich && rich !== shop[0] ? rich : shop[1]])].filter((w) => !!w);
  const box = el('div', 'ways');
  for (const w of list) {
    const short = w.cost - save.coins, name = carById(w.car).name, up = PARTS.filter((p) => w.parts[p.id]).map((p) => `${p.emoji} ${p.name} ${w.parts[p.id]}`).join('  ');
    const o = /** @type {HTMLButtonElement} */ (el('button', '', w.buy ? `🚗 Comprar ${name}${up ? ' e preparar' : ''}` : `🔧 Preparar ${name}`));
    o.append(el('b', '', `${w.cv} cv`), el('small', '', up || 'já serve do jeito que vem'), el('small', 'price', `${coins(w.cost)}${short > 0 ? ` · faltam ${money(short)}` : ''}`));
    o.disabled = short > 0;
    o.onclick = () => { if (confirm(`${w.buy ? 'Comprar' : 'Preparar'} ${name} por ${money(w.cost)} moedas?`) && take(save, w)) { keep(); say(`${name} pronto, com ${w.cv} cv!`); } };
    box.append(o);
  }
  return [
    el('p', 'need', `Próxima: capítulo ${st.chapter + 1}, fase ${st.n + 1} · mínimo ${st.min} cv`),
    el('p', 'info', `Seu carro mais forte é o ${best.name}, com ${best.cv} cv. ${tune ? 'Prepare o motor ou use um carro mais potente.' : 'Nem com todas as peças ele chega lá: é hora de mudar de categoria.'} Você tem ${money(save.coins)} moedas:`), box,
  ];
}
/** @param {number} n */
function money(n) { return n.toLocaleString('pt-BR'); }

function campaignView() {
  resumeView();
  const box = $('campaign'), kids = [el('p', 'coins', coins(save.coins))];
  const msg = el('p', 'info', note); msg.id = 'campNote'; msg.setAttribute('role', 'status');
  note = '';
  kids.push(msg, el('h2', '', 'Garagem'));
  const cars = el('div', 'cards');
  for (const c of CARS) {
    const mine = save.cars.includes(c.id), b = el('button', `${save.car === c.id ? 'on' : ''}${mine ? '' : ' locked'}`);
    const paint = el('i'); paint.style.background = `#${c.color.toString(16).padStart(6, '0')}`;
    b.append(paint, c.name, el('small', mine ? '' : 'price', mine ? `${tunedCar(save, c.id).cv} cv` : coins(PRICE[c.id])));
    b.setAttribute('aria-checked', String(save.car === c.id));
    b.setAttribute('role', 'radio');
    b.onclick = () => {
      if (mine) { save.car = c.id; keep(); menu(); return; }
      const ok = save.coins >= PRICE[c.id];
      if (ok && !confirm(`Comprar ${c.name} por ${PRICE[c.id].toLocaleString('pt-BR')} moedas?`)) return;
      if (buyCar(save, c.id)) { keep(); say(`${c.name} é seu!`); } else say(`Faltam ${(PRICE[c.id] - save.coins).toLocaleString('pt-BR')} moedas para o ${c.name}.`);
    };
    cars.append(b);
  }
  const now = tunedCar(save, save.car);
  kids.push(cars, el('h2', '', `Oficina · ${now.name} · ${now.cv} cv`));
  for (const [title, list] of /** @type {[string, typeof PARTS][]} */ ([['Potência', PARTS.filter((p) => p.gain)], ['Freada e curva', PARTS.filter((p) => !p.gain)]])) {
    const parts = el('div', 'parts');
    for (const p of list) {
      const u = levels(save, save.car), lv = u[p.id], top = maxLevel(p.id), full = lv >= top, cost = upgradeCost(save.car, p.id, lv);
      const more = p.gain && !full ? tunedCar({ ...save, up: { ...save.up, [save.car]: { ...u, [p.id]: lv + 1 } } }, save.car).cv - now.cv : 0;
      const b = /** @type {HTMLButtonElement} */ (el('button', '', `${p.emoji} ${p.name}`));
      b.append(el('span', 'lv', '●'.repeat(lv) + '○'.repeat(top - lv)), el('small', 'gain', more ? `+${more} cv` : ''), el('small', '', p.desc), el('small', 'price', full ? 'no máximo' : coins(cost)));
      b.disabled = full || save.coins < cost;
      b.onclick = () => { if (buyUpgrade(save, p.id)) { keep(); menu(); } };
      parts.append(b);
    }
    kids.push(el('p', 'info', title), parts);
  }
  const next = resume(save).wanted;
  CHAPTERS.forEach((c, i) => {
    const open = chapterOpen(save, i);
    kids.push(el('h2', '', `${open ? c.emoji : '🔒'} ${i + 1}. ${c.name}`));
    if (!open) { kids.push(el('p', 'info', 'Passe 4 fases do capítulo anterior para abrir.')); return; }
    kids.push(el('p', 'info', `Adversários de ${carById(c.rival).name} (${carById(c.rival).cv} cv). Qualquer carro vale, com a potência mínima da fase.`));
    for (const st of STAGES.filter((s) => s.chapter === i)) {
      const stars = save.stars[st.id] || 0, b = el('button', `stage${st === next ? ' next' : ''}`);
      const label = el('span', '', `${st.n + 1}. ${st.name}`);
      label.append(el('small', '', `${st.mode === 'arrancada' ? 'reta de 402 m, contra 1' : CIRCUITS.find((t) => t.id === st.track)?.name} · mín. ${st.min} cv${carFor(save, st) ? '' : ' 🔒'}`));
      b.append(label, el('b', '', stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : coins(st.prize)));
      b.onclick = () => startStage(st);
      kids.push(b);
    }
  });
  const copy = el('div', 'backup'), out = el('button', 'ghost', '⬇️ Baixar progresso'), load = el('button', 'ghost', '⬆️ Carregar');
  out.onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(save)], { type: 'application/json' }));
    a.download = 'ponto-de-freada.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  load.onclick = () => {
    const f = document.createElement('input');
    f.type = 'file'; f.accept = '.json,application/json';
    f.onchange = async () => {
      try {
        const d = JSON.parse(await /** @type {File} */ (f.files?.[0]).text());
        if (!Array.isArray(d?.cars) || typeof d.stars !== 'object') throw new Error('outro arquivo');
        if (!confirm('Trocar o progresso deste aparelho pelo do arquivo?')) return;
        save = cleanSave(d); keep(); say('Progresso carregado.');
      } catch { say('Esse arquivo não é um progresso do Ponto de Freada.'); }
    };
    f.click();
  };
  copy.append(out, load);
  kids.push(el('h2', '', 'Cópia do progresso'), copy);
  box.replaceChildren(...kids);
}

/** Fim de uma fase: estrelas, moedas e próxima fase. @param {number} place @param {number} [behind] */
function stageResult(place, behind = 0) {
  const st = play.stage;
  $('prize').hidden = !st;
  $('nextStage').hidden = true;
  if (!st) return;
  const wasOpen = chapterOpen(save, st.chapter + 1), firstWin = !STAGES.every((s) => save.stars[s.id]);
  const stars = starsFor(st, place, behind), won = award(save, st, stars);
  keep();
  const opened = st.chapter + 1 < CHAPTERS.length && !wasOpen && chapterOpen(save, st.chapter + 1);
  const all = firstWin && STAGES.every((s) => save.stars[s.id]);
  $('prize').textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  +${won} moedas (total ${save.coins.toLocaleString('pt-BR')})`
    + (stars ? '' : ' · fase não passada: tente de novo ou melhore o carro')
    + (opened ? ` · abriu o capítulo ${st.chapter + 2}: ${CHAPTERS[st.chapter + 1].name}!` : '')
    + (all ? ' · 🏆 Campanha completa! Parabéns!' : '');
  const n = nextStage(save, st);
  if (!stars || !n) return;
  const ready = !!carFor(save, n);
  $('nextStage').hidden = false;
  $('nextStage').textContent = ready ? 'Próxima fase' : `A próxima pede ${n.min} cv: ver opções`;
  $('nextStage').onclick = () => (ready ? race(n) : $('toMenu').click());
}

// ---------------- Online: sala com código e senha ----------------
/** @type {{ link: import('../../futebol/src/net.js').Link | null, room: { code: string, close: () => void } | null, host: boolean, name: string, busy: boolean }} */
const room = { link: null, room: null, host: false, name: '', busy: false };
const field = (/** @type {string} */ id) => /** @type {HTMLInputElement} */ ($(id));
try { field('myName').value = localStorage.getItem('freada-nome') || ''; } catch { /* sem nome salvo */ }

/** @param {string} text @param {boolean} [bad] */
function roomSay(text, bad = false) {
  $('roomStatus').hidden = !text;
  $('roomStatus').textContent = text;
  $('roomStatus').classList.toggle('bad', bad);
}

function roomView() {
  const inRoom = !!room.link || !!room.room;
  $('roomForm').hidden = inRoom;
  $('roomLeave').hidden = !inRoom;
  $('roomCode').hidden = !room.room || !!room.link;
  $('roomCode').textContent = room.room?.code || '';
  $('choices').hidden = !!room.link && !room.host; // quem entrou espera a largada
  $('levelBox').hidden = !!room.link;
  $('start').textContent = room.link ? `LARGAR contra ${room.name} 🏁` : 'LARGAR 🏁';
  /** @type {HTMLButtonElement} */ ($('roomCreate')).disabled = room.busy;
  /** @type {HTMLButtonElement} */ ($('roomJoin')).disabled = room.busy;
}

/** Avisa o outro aparelho do meu tempo final. @param {number} time */
function tellDone(time) { if (game.online) room.link?.send({ t: 'done', time }); }

/** O outro terminou ou saiu: atualiza a corrida e a tela do fim. @param {any} time */
function otherDone(time) {
  const d = game?.remote;
  if (!d || d.done) return;
  readDone(d, time);
  if (!$('end').hidden) results();
  else if (d.gaveUp && !$('hud').hidden) banner(d.name, 'saiu da corrida');
}

/** @param {any} m */
function onMessage(m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'pos' && game?.remote && !game.remote.done) readPos(game.remote, m);
  else if (m.t === 'done') otherDone(m.time);
  else if (m.t === 'quit') otherDone(null);
  else if (m.t === 'start' && !room.host) {
    const s = readStart(m);
    if (s) start(s.conf, s.lights); else roomSay('Versões diferentes do jogo: atualizem a página nos dois aparelhos.', true);
  }
}

/** @param {string} why */
function onClose(why) {
  room.link = null;
  otherDone(null);
  if (!room.host) room.room = null;
  roomSay(room.room ? `${why} A sala continua aberta.` : why, true);
  if (!$('end').hidden) results();
  menu();
}

function saveName() {
  const n = cleanName(field('myName').value);
  try { localStorage.setItem('freada-nome', n); } catch { /* sem espaço */ }
  return n;
}

async function createRoom() {
  const name = saveName(), senha = field('roomPass').value.trim();
  room.busy = true; roomSay('Criando a sala…'); roomView();
  try {
    room.room = await hostRoom({
      senha, prefix: PREFIX,
      onError: (why) => roomSay(why, true),
      onGuest: (link, hello) => {
        room.link = link; room.name = cleanName(hello.name);
        link.send({ t: 'welcome', name });
        roomSay(`🟢 ${room.name} entrou! Escolha o carro e a pista e dê a largada.`);
        // se estava correndo sozinho, volta ao menu para combinar a corrida
        if (!$('hud').hidden || !$('end').hidden) quit(); else menu();
        return { onMessage, onClose };
      },
    });
    room.host = true;
    roomSay(`Passe este código para a outra pessoa${senha ? ` e a senha: ${senha}` : ' (sala sem senha)'}`);
  } catch { roomSay('Não deu para criar a sala. Confira a internet.', true); }
  room.busy = false; roomView();
}

async function enterRoom() {
  const name = saveName(), code = field('roomJoinCode').value.replace(/\D/g, '');
  if (code.length !== 4) { roomSay('O código tem 4 números.', true); return; }
  room.busy = true; roomSay('Entrando na sala…'); roomView();
  try {
    room.host = false;
    room.link = await joinRoom(code, { name, senha: field('roomPass').value.trim() }, {
      onMessage: (m) => { if (m?.t === 'welcome') room.name = cleanName(m.name); else onMessage(m); },
      onClose,
    }, PREFIX);
    roomSay(`🟢 Você está na sala de ${room.name}. A corrida começa quando ${room.name} der a largada.`);
  } catch (e) { roomSay(/** @type {Error} */ (e).message, true); }
  room.busy = false; roomView();
}

function leaveRoom() {
  room.link?.close(); room.room?.close();
  room.link = null; room.room = null; room.host = false;
  roomSay(''); menu();
}

/** Botão de largar: sozinho, começa; na sala, avisa o outro aparelho e começa junto. */
function go() {
  if (!room.link) { start(); return; }
  if (!room.host) return;
  const wait = 3.5 + Math.random();
  room.link.send(startMsg(cfg, wait));
  start(undefined, wait);
}

// ---- pedais: dá para segurar os dois; a altura do dedo define a força ----
/** @type {Record<'gas'|'brake', Map<string, number>>} */
const held = { gas: new Map(), brake: new Map() };
function sync() {
  for (const k of /** @type {const} */ (['gas', 'brake'])) {
    const on = held[k].size > 0, amt = on ? Math.max(...held[k].values()) : 1;
    $(k).classList.toggle('on', on);
    if (game) { game.me[k] = on; game.me[`${k}Amt`] = amt; }
    if (game?.drag) continue;
    const pct = on && amt < 1 ? ` ${Math.round(amt * 100)}%` : '';
    $(`${k}Label`).textContent = (k === 'gas' ? 'ACELERA' : 'FREIO') + pct;
  }
}
function release() { held.gas.clear(); held.brake.clear(); sync(); }
for (const k of /** @type {const} */ (['gas', 'brake'])) {
  const el = $(k);
  const force = (/** @type {PointerEvent} */ e) => { const r = el.getBoundingClientRect(); return pedalForce(e.clientY, r.top, r.height); };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    sound.start(); // no celular, o som só liga depois de um toque
    held[k].set(`p${e.pointerId}`, force(e));
    sync();
    if (k === 'brake' && game?.drag) game.me.shift = true;
  });
  el.addEventListener('pointermove', (e) => { if (held[k].has(`p${e.pointerId}`)) { held[k].set(`p${e.pointerId}`, force(e)); sync(); } });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    el.addEventListener(type, (e) => { held[k].delete(`p${/** @type {PointerEvent} */ (e).pointerId}`); sync(); });
  }
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
// segurar o dedo abriria a lupa de texto do iPhone por cima do jogo
for (const id of ['pedals', 'dash', 'gl']) $(id).addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
const KEYS = /** @type {Record<string, 'gas'|'brake'>} */ ({ ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake' });
window.addEventListener('keydown', (e) => {
  const k = KEYS[e.code];
  if (!k || $('hud').hidden) return;
  e.preventDefault(); held[k].set(e.code, 1); sync();
  if (k === 'brake' && game?.drag && !e.repeat) game.me.shift = true;
});
window.addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) { held[k].delete(e.code); sync(); } });
window.addEventListener('blur', release);
window.addEventListener('resize', () => { game?.scene.resize(); show?.scene.resize(); });

$('start').onclick = go;
$('again').onclick = () => { if (play.stage && !room.link) startStage(play.stage); else go(); };
$('roomOpen').onclick = () => { $('roomFields').hidden = !$('roomFields').hidden; };
$('roomCreate').onclick = createRoom;
$('roomJoin').onclick = enterRoom;
$('roomLeave').onclick = leaveRoom;
$('toMenu').onclick = quit;
$('quit').onclick = quit;
$('mute').onclick = () => { $('mute').textContent = sound.toggle() ? '🔊' : '🔇'; };

// gancho para testes automáticos (?teste)
if (location.search.includes('teste')) Object.defineProperty(window, '__fr', { value: { get game() { return game; }, get show() { return show; }, at(/** @type {number} */ s) { game.race.lights = 0; $('lights').hidden = true; game.race.drivers.forEach((/** @type {any} */ d, /** @type {number} */ i) => { d.s = s - i * 6; d.v = 25; d.corner = Math.max(0, game.race.C.corners.findIndex((/** @type {any} */ c) => c.end > d.s)); }); } } });
menu();
requestAnimationFrame(frame);
