// main.js — telas, modos de jogo (computador, criar sala, entrar na sala) e o
// laço da partida. No online, quem criou a sala simula e manda o estado; quem
// entrou manda o joystick e suaviza o que recebe.
import { newMatch, step } from './sim.js';
import { aiInput, LEVELS } from './ai.js';
import { CREATURES, CREATURE_BY_ID } from './creatures.js';
import { render, layout, view, drawCreatureIcon, powerCharge } from './render.js';
import { createScene } from './scene.js';
import { picture, under } from '../../comum/cena.js';
import { attachInput, readInput } from './input.js';
import { hostRoom, joinRoom } from './net.js';
import { play, unlock } from './sound.js';
import { snapshot, smooth } from './sync.js';

/** @param {string} id */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($('field'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));

// o jogo em 3D fica por baixo; sem 3D no aparelho (ou por escolha), vale o desenho clássico
const image = picture('futebol-imagem');
/** @type {ReturnType<typeof createScene> | null} */
let view3 = null;
if (image.value !== 9) { const cv = under(canvas); try { view3 = createScene(cv, image.value); document.body.classList.add('em3d'); } catch { cv.remove(); } }
/** partida de enfeite, atrás do menu @type {import('./sim.js').Match | null} */
let demo = null;

// ---------- preferências ----------
const PREFS = 'bikebola-prefs';
const prefs = (() => {
  try { return { name: '', creature: 'faisca', level: 0, ...JSON.parse(localStorage.getItem(PREFS) || '{}') }; } catch { return { name: '', creature: 'faisca', level: 0 }; }
})();
const savePrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* */ } };
const myName = () => (prefs.name || '').trim() || 'Jogador';

// ---------- telas ----------
const SCREENS = ['scrHome', 'scrCpu', 'scrHost', 'scrJoin', 'scrEnd'];
/** @param {string | null} id */
function show(id) {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
  const playing = id === null;
  $('hud').classList.toggle('hidden', !playing);
  $('controls').classList.toggle('hidden', !playing);
  document.body.classList.toggle('playing', playing);
}
let toastTimer = 0;
/** @param {string} msg */
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $('toast').classList.add('hidden'), 3200);
}
/** @param {string} text @param {number} ms */
function banner(text, ms = 1400) {
  const b = $('banner');
  b.textContent = text;
  b.classList.remove('hidden');
  b.style.animation = 'none';
  void b.offsetWidth;
  b.style.animation = '';
  setTimeout(() => b.classList.add('hidden'), ms);
}

// ---------- monstrinhos ----------
function buildCreatures() {
  $('creatures').innerHTML = CREATURES.map((c) => `<button type="button" class="creature" data-c="${c.id}" style="--c:${c.color}">
    <canvas width="112" height="112"></canvas><b>${c.type} ${c.name}</b><small>${c.power}</small></button>`).join('');
  $('creatures').querySelectorAll('.creature').forEach((b) => {
    const el = /** @type {HTMLElement} */ (b);
    const cv = /** @type {HTMLCanvasElement} */ (el.querySelector('canvas')), id = /** @type {string} */ (el.dataset.c);
    if (view3) view3.portrait(cv, id); else drawCreatureIcon(cv, id);
    el.addEventListener('click', () => {
      prefs.creature = /** @type {string} */ (el.dataset.c);
      savePrefs();
      refreshCreatures();
      toast(`${CREATURE_BY_ID[prefs.creature].name}: ${CREATURE_BY_ID[prefs.creature].desc}`);
    });
  });
  refreshCreatures();
}
function refreshCreatures() {
  $('creatures').querySelectorAll('.creature').forEach((b) => b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.c === prefs.creature));
}

// ---------- partida ----------
/** @type {'cpu' | 'host' | 'guest' | null} */
let mode = null;
/** @type {import('./sim.js').Match | null} */
let match = null;
let level = LEVELS[0];
/** @type {import('./net.js').Link | null} */
let link = null;
/** @type {{ close: () => void } | null} */
let room = null;
/** comando remoto (anfitrião) */
const remote = { x: 0, y: 0, kickN: 0, powerN: 0, seenKick: 0, seenPower: 0 };
/** contadores locais do convidado */
const local = { kickN: 0, powerN: 0 };
let lastEndShown = false;
// gancho só para testes automáticos (?teste na URL)
if (location.search.includes('teste')) Object.defineProperty(window, '__bb', { get: () => ({ match, mode, view3 }) });
let wantAgain = { me: false, them: false };

/** @param {0 | 1} me @param {any} p0 @param {any} p1 */
function startMatch(me, p0, p1) {
  match = newMatch(p0, p1);
  view.me = me;
  lastEndShown = false;
  wantAgain = { me: false, them: false };
  $('againWait').classList.add('hidden');
  resize();
  show(null);
  const mine = CREATURE_BY_ID[match.players[me].creature];
  $('powerIcon').textContent = mine.type;
  $('powerName').textContent = mine.power;
  $('btnPower').style.setProperty('--pc', mine.color);
  updateHud();
  banner('Prepare-se!', 1300);
}

function updateHud() {
  if (!match) return;
  for (const i of /** @type {const} */ ([0, 1])) {
    const p = match.players[i];
    $(`sbIcon${i}`).textContent = CREATURE_BY_ID[p.creature].type;
    $(`sbName${i}`).textContent = p.name;
    $(`sbScore${i}`).textContent = String(match.score[i]);
  }
  const golden = match.golden && match.phase !== 'end';
  const s = Math.ceil(match.clock);
  $('sbClock').textContent = golden ? 'GOL DE OURO' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('sbClock').classList.toggle('golden', golden);
  const me = match.players[view.me];
  $('btnPower').style.setProperty('--p', String(powerCharge(me)));
  $('btnPower').classList.toggle('ready', powerCharge(me) >= 1);
}

/** Sons e faixas de cada acontecimento. @param {{ e: string, side?: number }[]} events */
function react(events) {
  for (const ev of events) {
    play(ev.e);
    if (ev.e === 'goal' && match) {
      const p = match.players[/** @type {number} */ (ev.side)];
      banner(ev.side === view.me ? 'GOOOL!' : `Gol do ${p.name}!`, 1800);
      if (navigator.vibrate) navigator.vibrate(ev.side === view.me ? [60, 40, 60] : 120);
    } else if (ev.e === 'golden') banner('Gol de ouro!', 1600);
    else if (ev.e === 'power' && ev.side === view.me && navigator.vibrate) navigator.vibrate(30);
  }
}

function showEnd() {
  if (!match || lastEndShown) return;
  lastEndShown = true;
  const won = match.winner === view.me;
  const winner = match.players[/** @type {0 | 1} */ (Math.max(0, match.winner))];
  $('endIcon').textContent = won ? '🏆' : '💪';
  $('endTitle').textContent = mode === 'cpu' ? (won ? 'Você venceu!' : 'O computador venceu') : `${winner.name} venceu!`;
  $('endScore').textContent = `${match.score[0]} × ${match.score[1]}`;
  setTimeout(() => show('scrEnd'), 900);
}

// ---------- laço ----------
const DT = 1 / 60;
let demoT = 0, acc = 0, last = performance.now(), netTimer = 0;
/** @type {any} estado mais recente recebido pelo convidado */
let target = null;

/** @param {number} now */
function frame(now) {
  const raw = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (match && (mode === 'cpu' || mode === 'host')) {
    acc += raw;
    /** @type {{ e: string, side?: number }[]} */
    const events = [];
    while (acc >= DT) {
      acc -= DT;
      const mine = readInput();
      const other = mode === 'cpu'
        ? aiInput(match, 1, level)
        : { x: remote.x, y: remote.y, kick: remote.kickN > remote.seenKick, power: remote.powerN > remote.seenPower };
      remote.seenKick = remote.kickN;
      remote.seenPower = remote.powerN;
      step(match, [mine, other], DT);
      events.push(...match.events);
      match.events.length = 0;
    }
    react(events);
    if (mode === 'host' && link) {
      netTimer += raw;
      pendingEvents.push(...events);
      if (netTimer >= 1 / 20) {
        netTimer = 0;
        link.send({ t: 's', m: snapshot(match), ev: pendingEvents.splice(0) });
      }
    }
    if (match.phase === 'end') showEnd();
  } else if (match && mode === 'guest') {
    // manda o joystick ~30 vezes por segundo; chute e poder como contadores
    netTimer += raw;
    const inp = readInput();
    if (inp.kick) local.kickN++;
    if (inp.power) local.powerN++;
    if (netTimer >= 1 / 30 || inp.kick || inp.power) {
      netTimer = 0;
      link?.send({ t: 'i', x: inp.x, y: inp.y, k: local.kickN, p: local.powerN });
    }
    if (target) smooth(match, target, raw);
    if (match.phase === 'end') showEnd();
  }
  if (view3 && !match) {
    if (!demo || demo.phase === 'end') { const a = Math.floor(Math.random() * 4); demo = newMatch({ creature: CREATURES[a].id, name: '' }, { creature: CREATURES[(a + 1 + Math.floor(Math.random() * 3)) % 4].id, name: '' }); }
    for (demoT += raw; demoT >= DT; demoT -= DT) step(demo, [aiInput(demo, 0, LEVELS[1]), aiInput(demo, 1, LEVELS[1])], DT);
    demo.events.length = 0;
    view3.render(demo, { dt: raw, me: 0, idle: true });
  }
  if (match) {
    if (view3) view3.render(match, { dt: raw, me: view.me }); else render(ctx, match);
    updateHud();
  }
  requestAnimationFrame(frame);
}
/** @type {{ e: string, side?: number }[]} */
const pendingEvents = [];

// ---------- modos ----------
function startCpu() {
  mode = 'cpu';
  const others = CREATURES.filter((c) => c.id !== prefs.creature);
  const foe = others[Math.floor(Math.random() * others.length)];
  startMatch(0, { creature: prefs.creature, name: myName() }, { creature: foe.id, name: `Robô ${foe.name}` });
}

async function openRoom() {
  unlock();
  $('hostError').classList.add('hidden');
  $('btnHostGo').setAttribute('disabled', '');
  const senha = /** @type {HTMLInputElement} */ ($('hostPass')).value.trim();
  try {
    room = await hostRoom({
      senha,
      onError: (why) => { $('hostError').textContent = why; $('hostError').classList.remove('hidden'); },
      onGuest: (l, hello) => {
        link = l;
        mode = 'host';
        const guest = { creature: CREATURE_BY_ID[hello.creature] ? hello.creature : 'gotinha', name: String(hello.name || 'Convidado').slice(0, 12) };
        l.send({ t: 'welcome', host: { name: myName(), creature: prefs.creature }, guest });
        toast(`${guest.name} entrou na sala!`);
        startMatch(0, { creature: prefs.creature, name: myName() }, guest);
        return {
          onMessage: (msg) => {
            if (msg.t === 'i') {
              remote.x = Number(msg.x) || 0;
              remote.y = Number(msg.y) || 0;
              remote.kickN = Math.max(remote.kickN, msg.k | 0);
              remote.powerN = Math.max(remote.powerN, msg.p | 0);
            } else if (msg.t === 'again') {
              wantAgain.them = true;
              maybeRematch();
            }
          },
          onClose: (why) => leave(why),
        };
      },
    });
    $('roomCode').textContent = room ? (/** @type {any} */ (room)).code : '····';
    $('hostPassInfo').textContent = senha ? `Senha: ${senha}` : 'Sala sem senha.';
    $('hostSetup').classList.add('hidden');
    $('hostWait').classList.remove('hidden');
  } catch {
    $('btnHostGo').removeAttribute('disabled');
  }
}

async function enterRoom() {
  unlock();
  const code = /** @type {HTMLInputElement} */ ($('joinCode')).value.replace(/\D/g, '');
  if (code.length !== 4) { $('joinError').textContent = 'O código tem 4 números.'; $('joinError').classList.remove('hidden'); return; }
  $('joinError').classList.add('hidden');
  $('joinStatus').classList.remove('hidden');
  $('btnJoinGo').setAttribute('disabled', '');
  try {
    link = await joinRoom(code, { name: myName(), creature: prefs.creature, senha: /** @type {HTMLInputElement} */ ($('joinPass')).value.trim() }, {
      onMessage: (msg) => {
        if (msg.t === 'welcome') {
          mode = 'guest';
          target = null;
          startMatch(1, msg.host, msg.guest);
        } else if (msg.t === 's') {
          target = msg.m;
          if (msg.ev && msg.ev.length) react(msg.ev);
          if (match && msg.m.ph === 'kickoff' && lastEndShown) {
            // o anfitrião começou a revanche
            startMatch(1, { creature: match.players[0].creature, name: match.players[0].name }, { creature: match.players[1].creature, name: match.players[1].name });
          }
        } else if (msg.t === 'again') {
          wantAgain.them = true;
          if (!wantAgain.me) toast('O outro jogador quer revanche!');
        }
      },
      onClose: (why) => leave(why),
    });
  } catch (err) {
    $('joinError').textContent = /** @type {Error} */ (err).message;
    $('joinError').classList.remove('hidden');
  } finally {
    $('joinStatus').classList.add('hidden');
    $('btnJoinGo').removeAttribute('disabled');
  }
}

function maybeRematch() {
  if (mode !== 'host' || !match || !wantAgain.me || !wantAgain.them) return;
  const [a, b] = match.players;
  startMatch(0, { creature: a.creature, name: a.name }, { creature: b.creature, name: b.name });
}

/** @param {string} [why] */
function leave(why) {
  link?.close();
  room?.close();
  link = null;
  room = null;
  match = null;
  mode = null;
  target = null;
  $('hostSetup').classList.remove('hidden');
  $('hostWait').classList.add('hidden');
  $('btnHostGo').removeAttribute('disabled');
  show('scrHome');
  if (why) toast(why);
}

// ---------- botões ----------
$('btnCpu').addEventListener('click', () => { unlock(); show('scrCpu'); });
$('levels').innerHTML = LEVELS.map((l, i) => `<button type="button" class="big-btn ${['green', 'blue', 'gray'][i]}" data-level="${i}">${['😊', '😎', '🔥'][i]} ${l.name}</button>`).join('');
$('levels').addEventListener('click', (e) => {
  const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-level]'));
  if (!b) return;
  prefs.level = Number(b.dataset.level);
  savePrefs();
  level = LEVELS[prefs.level];
  startCpu();
});
$('btnHost').addEventListener('click', () => { unlock(); show('scrHost'); });
$('btnHostGo').addEventListener('click', openRoom);
$('btnHostBack').addEventListener('click', () => leave());
$('btnJoin').addEventListener('click', () => { unlock(); show('scrJoin'); setTimeout(() => $('joinCode').focus(), 50); });
$('btnJoinGo').addEventListener('click', enterRoom);
$('joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') enterRoom(); });
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => show(/** @type {string} */ (/** @type {HTMLElement} */ (b).dataset.go))));
$('btnQuit').addEventListener('click', () => { if (mode === 'cpu' || window.confirm('Sair da partida?')) leave(); });
$('btnEndHome').addEventListener('click', () => leave());
$('btnAgain').addEventListener('click', () => {
  if (mode === 'cpu') { startCpu(); return; }
  wantAgain.me = true;
  link?.send({ t: 'again' });
  $('againWait').classList.remove('hidden');
  maybeRematch();
});
$('btnImg').textContent = image.name;
$('btnImg').addEventListener('click', () => { image.next((v) => view3?.setQuality(v)); $('btnImg').textContent = image.name; });
const nameInput = /** @type {HTMLInputElement} */ ($('nameInput'));
nameInput.value = prefs.name;
nameInput.addEventListener('input', () => { prefs.name = nameInput.value.slice(0, 12); savePrefs(); });

// ---------- tela ----------
function resize() {
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  // espaço do placar em cima e dos botões embaixo (no celular em pé)
  const portrait = h > w * 1.1;
  layout(w, h, dpr, portrait ? 96 : 66, portrait ? 150 : 8);
  view3?.resize(w, h);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

attachInput($('stick'), $('stickKnob'), $('stickBase'), $('btnKick'), $('btnPower'));
level = LEVELS[prefs.level] || LEVELS[0];
buildCreatures();
resize();
show('scrHome');
requestAnimationFrame(frame);
