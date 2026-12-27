// main.js — telas, laço do jogo, bilhetes, caderno de pistas e enigmas.
import { LEVELS } from './levels.js';
import { COLORS } from './puzzles.js';
import { newGame, step, objective, context, check, solve, stars, itemCounts } from './sim.js';
import { render, layout, snapCamera } from './render.js';
import { createScene } from './scene.js';
import { path } from './world.js';
import { picture, under } from '../../comum/cena.js';
import { attachInput, readInput, clearInput } from './input.js';
import { play, unlock, sound } from './sound.js';
import { newMatch, mpStep, answer, mpContext, canSpot, worldFor, mpSnapshot, mpApply, MP } from './mp.js';
import { hostRoom, joinRoom } from './net.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($('game'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));

// o jogo em 3D fica por baixo; sem 3D no aparelho (ou por escolha), vale o desenho clássico
const image = picture('fabrica-imagem');
/** @type {ReturnType<typeof createScene> | null} */
let view3 = null;
if (image.value !== 9) { const cv = under(canvas); try { view3 = createScene(cv, image.value); document.body.classList.add('em3d'); } catch { cv.remove(); } }

// ---------- progresso ----------
const SAVE = 'fabrica-heitor';
const progress = (() => {
  try { return { unlocked: 1, stars: {}, ...JSON.parse(localStorage.getItem(SAVE) || '{}') }; } catch { return { unlocked: 1, stars: {} }; }
})();
const saveProgress = () => { try { localStorage.setItem(SAVE, JSON.stringify(progress)); } catch { /* sem espaço */ } };

// ---------- telas ----------
const SCREENS = ['scrTitle', 'scrLevels', 'scrIntro', 'scrWin', 'scrMp', 'scrMpWait'];
/** @param {string | null} id */
function show(id) {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
  const playing = id === null;
  $('hud').classList.toggle('hidden', !playing);
  $('controls').classList.toggle('hidden', !playing);
}
let toastTimer = 0;
/** @param {string} text @param {number} [ms] */
function toast(text, ms = 2200) {
  const el = $('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.add('hidden'), ms);
}

const TIPS = [
  'Dica: os bilhetes 📜 brilham no chão. Passe por cima para ler. O mapinha no canto mostra por onde você já andou.',
  'Dica: ache os fusíveis e use o gerador ⚡ para a porta da saída ter energia. O ratinho 🐭 distrai os monstros!',
  'Dica: a porta vermelha só abre com o cartão vermelho.',
  'Dica: a poça de gosma deixa você lento. Dê a volta!',
  'Dica: primeiro o cartão vermelho, depois o azul. As bandeirinhas 🚩 guardam o seu lugar.',
  'Dica: o Robô Lata tem uma lanterna amarela. Fique fora da luz dele!',
  'Dica: solte o ratinho 🐭 e passe enquanto os monstros olham para ele.',
  'Dica: a fábrica é enorme. Se ficar perdido um tempo, uma seta amarela mostra o rumo.',
];

/** @type {ReturnType<typeof newGame> | null} */
let game = null;
let paused = true;

function renderLevels() {
  const list = $('levelList');
  list.innerHTML = '';
  LEVELS.forEach((L, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lvl';
    b.disabled = i >= progress.unlocked;
    const st = progress.stars[L.id] || 0;
    b.innerHTML = `<span class="n">${i + 1}</span><span><b></b><small></small></span><span class="st">${b.disabled ? '🔒' : '★'.repeat(st) + '☆'.repeat(3 - st)}</span>`;
    /** @type {HTMLElement} */ (b.querySelector('b')).textContent = L.name;
    /** @type {HTMLElement} */ (b.querySelector('small')).textContent = L.desc;
    b.addEventListener('click', () => { play('click'); openIntro(i); });
    list.appendChild(b);
  });
}

/** @param {number} i */
function openIntro(i) {
  game = newGame(i);
  snapCamera(game);
  paused = true;
  $('introNum').textContent = `Fase ${i + 1} de ${LEVELS.length}`;
  $('introName').textContent = game.level.name;
  $('introGoal').textContent = game.goal;
  $('introTip').textContent = TIPS[i] || '';
  show('scrIntro');
}

function startPlay() {
  closeModal();
  clearInput();
  show(null);
  paused = false;
  if (game && game.levelIndex === 0) toast('Use o joystick para andar. Ache os 3 bilhetes 📜!', 3500);
}

// ---------- janelas ----------
let modalOnClose = () => {};
/** @param {(body: HTMLElement) => void} build @param {() => void} [onClose] */
function openModal(build, onClose = () => {}) {
  paused = true;
  clearInput();
  const body = $('modalBody');
  body.innerHTML = '';
  build(body);
  modalOnClose = onClose;
  $('modal').classList.remove('hidden');
}
function closeModal() {
  if ($('modal').classList.contains('hidden')) return;
  $('modal').classList.add('hidden');
  const f = modalOnClose;
  modalOnClose = () => {};
  f();
}
$('modalClose').addEventListener('click', () => { closeModal(); resume(); });
function resume() { if (game && !game.won) paused = false; }

/** Cria um elemento com texto. @param {string} tag @param {string} [cls] @param {string} [text] */
function el(tag, cls = '', text = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** Lista de pistas achadas (as que faltam aparecem como ???). @param {HTMLElement} parent */
function notesList(parent) {
  if (!game) return;
  const g = game;
  const ul = el('ul', 'notes-list');
  g.riddle.notes.forEach((n, i) => ul.appendChild(el('li', g.notes[i] ? '' : 'missing', g.notes[i] ? `📜 ${n}` : '📜 ??? (ainda não achou)')));
  parent.appendChild(ul);
}

/** @param {number} i */
function showNote(i) {
  if (!game) return;
  const g = game;
  openModal((b) => {
    b.appendChild(el('p', 'kicker', `Bilhete ${g.notes.filter(Boolean).length} de ${g.riddle.notes.length}`));
    b.appendChild(el('div', 'paper', g.riddle.notes[i]));
    const ok = el('button', 'big', 'Guardar no caderno 📒');
    ok.addEventListener('click', () => { closeModal(); resume(); });
    b.appendChild(ok);
  }, () => { $('btnNotes').classList.add('pulse'); setTimeout(() => $('btnNotes').classList.remove('pulse'), 2400); });
}

function showNotebook() {
  if (!game) return;
  const g = game;
  openModal((b) => {
    b.appendChild(el('h2', '', '📒 Caderno de pistas'));
    b.appendChild(el('p', 'found', g.goal));
    notesList(b);
    const ok = el('button', 'big', 'Voltar ao jogo');
    ok.addEventListener('click', () => { closeModal(); resume(); });
    b.appendChild(ok);
  });
}

function showMenu() {
  if (mp.match) {
    openModal((b) => {
      b.appendChild(el('h2', '', 'Pega-pega'));
      b.appendChild(el('p', 'found', 'O jogo continua rodando!'));
      const go = el('button', 'big', '▶ Voltar ao jogo');
      go.addEventListener('click', () => closeModal());
      const out = el('button', 'link', 'Sair da sala');
      out.addEventListener('click', () => mpLeave(''));
      b.append(go, out);
    });
    return;
  }
  if (!game) return;
  openModal((b) => {
    b.appendChild(el('h2', '', 'Pausa'));
    const go = el('button', 'big', '▶ Continuar');
    go.addEventListener('click', () => { closeModal(); resume(); });
    const again = el('button', 'big', '↺ Recomeçar a fase');
    again.style.background = '#0f766e'; again.style.boxShadow = '0 6px 0 #115e59';
    again.addEventListener('click', () => { closeModal(); if (game) openIntro(game.levelIndex); });
    const lv = el('button', 'link', 'Escolher fase');
    lv.addEventListener('click', () => { closeModal(); renderLevels(); show('scrLevels'); });
    const snd = el('button', 'link', sound.muted ? '🔇 Ligar o som' : '🔊 Desligar o som');
    snd.addEventListener('click', () => { sound.muted = !sound.muted; snd.textContent = sound.muted ? '🔇 Ligar o som' : '🔊 Desligar o som'; });
    const img = el('button', 'link', image.name);
    img.addEventListener('click', () => { image.next((v) => view3?.setQuality(v)); img.textContent = image.name; });
    b.append(go, again, el('br'), lv, el('br'), snd, el('br'), img);
  });
}

// ---------- enigmas ----------
const hex = (/** @type {string} */ c) => COLORS[/** @type {keyof typeof COLORS} */ (c)].hex;
let wrongTries = 0;

function openPuzzle() {
  if (!game) return;
  const g = game;
  const pz = g.riddle.puzzle;
  openModal((b) => {
    b.appendChild(el('p', 'kicker', '🚪 Porta trancada'));
    b.appendChild(el('p', 'q', g.riddle.question));
    const area = el('div');
    b.appendChild(area);
    const found = g.notes.filter(Boolean).length;
    const tail = el('div');
    b.appendChild(tail);
    if (found < g.riddle.notes.length) tail.appendChild(el('p', 'found', `Você achou ${found} de ${g.riddle.notes.length} bilhetes. As pistas ajudam!`));
    notesList(tail);
    const hintBox = el('div');
    tail.appendChild(hintBox);
    const showHintBtn = () => {
      if (wrongTries < 2 || hintBox.childElementCount) return;
      const hb = el('button', 'small-btn', '💡 Quero uma dica');
      hb.addEventListener('click', () => { hintBox.innerHTML = ''; hintBox.appendChild(el('p', 'hint', `💡 ${g.riddle.extraHint}`)); });
      hintBox.appendChild(hb);
    };
    showHintBtn();
    /** @param {any} answer */
    const tryAnswer = (answer) => {
      if (check(pz, answer)) {
        play('right');
        wrongTries = 0;
        closeModal();
        solve(g);
        react(g); // o jogo está pausado: trata a vitória já
        return true;
      }
      play('wrong');
      wrongTries++;
      const sheet = /** @type {HTMLElement} */ ($('modal').querySelector('.sheet'));
      sheet.classList.remove('shake'); void sheet.offsetWidth; sheet.classList.add('shake');
      showHintBtn();
      return false;
    };

    buildPuzzle(area, pz, tryAnswer);
  });
}

/**
 * Monta os controles do enigma (cores, teclado de números, alavancas ou
 * opções). `tryAnswer` devolve true se acertou.
 * @param {HTMLElement} area @param {import('./levels.js').Puzzle} pz @param {(a: any) => boolean} tryAnswer
 */
function buildPuzzle(area, pz, tryAnswer) {
  if (pz.type === 'cores') {
    /** @type {string[]} */
    let seq = [];
    const slots = el('div', 'slots');
    const draw = () => {
      slots.innerHTML = '';
      for (let i = 0; i < pz.answer.length; i++) {
        const s = el('div', 'slot');
        if (seq[i]) { s.style.background = hex(seq[i]); s.style.borderStyle = 'solid'; }
        slots.appendChild(s);
      }
    };
    draw();
    const row = el('div', 'colors');
    for (const c of pz.options) {
      const btn = el('button', 'color');
      btn.setAttribute('aria-label', c);
      btn.style.background = hex(c);
      btn.addEventListener('click', () => {
        play('click');
        seq.push(c);
        draw();
        if (seq.length === pz.answer.length) setTimeout(() => { if (!tryAnswer(seq)) { seq = []; draw(); } }, 250);
      });
      row.appendChild(btn);
    }
    area.append(slots, row);
  } else if (pz.type === 'codigo') {
    let code = '';
    const disp = el('div', 'display', ' ');
    const pad = el('div', 'keypad');
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✔'];
    for (const k of keys) {
      const btn = el('button', '', k);
      btn.addEventListener('click', () => {
        play('click');
        if (k === '⌫') code = code.slice(0, -1);
        else if (k === '✔') { if (code && !tryAnswer(code)) code = ''; }
        else if (code.length < pz.answer.length) {
          code += k;
          if (code.length === pz.answer.length) setTimeout(() => { if (!tryAnswer(code)) { code = ''; disp.textContent = ' '; } }, 250);
        }
        disp.textContent = code || ' ';
      });
      pad.appendChild(btn);
    }
    area.append(disp, pad);
  } else if (pz.type === 'alavancas') {
    const state = pz.answer.map(() => false);
    const row = el('div', 'levers');
    state.forEach((_, i) => {
      const lv = el('button', 'lever');
      lv.appendChild(el('span', '', String(i + 1)));
      lv.setAttribute('aria-label', `Alavanca ${i + 1}`);
      lv.addEventListener('click', () => { play('click'); state[i] = !state[i]; lv.classList.toggle('up', state[i]); });
      row.appendChild(lv);
    });
    const go = el('button', 'small-btn go', 'Testar ✔');
    go.addEventListener('click', () => tryAnswer([...state]));
    const r = el('div', 'row'); r.appendChild(go);
    area.append(row, el('br'), r);
  } else if (pz.type === 'escolha') {
    area.appendChild(el('div', 'prompt', pz.prompt));
    const row = el('div', 'opts');
    for (const o of pz.options) {
      const btn = el('button', 'opt', o);
      btn.addEventListener('click', () => tryAnswer(o));
      row.appendChild(btn);
    }
    area.appendChild(row);
  }
}

// ---------- fim da fase ----------
function levelWon() {
  if (!game) return;
  const g = game;
  const st = stars(g);
  const L = g.level;
  progress.stars[L.id] = Math.max(progress.stars[L.id] || 0, st);
  progress.unlocked = Math.max(progress.unlocked, Math.min(LEVELS.length, g.levelIndex + 2));
  saveProgress();
  const last = g.levelIndex === LEVELS.length - 1;
  $('winArt').textContent = last ? '🏆' : '🎉';
  $('winTitle').textContent = last ? 'O Heitor escapou!' : 'Porta aberta!';
  $('winStars').textContent = '★'.repeat(st) + '☆'.repeat(3 - st);
  $('winText').textContent = (last ? 'Lá fora estava a bola dele, esperando. ⚽ Parabéns! ' : '')
    + (g.caught === 0 ? 'Nenhum monstro te pegou!' : `Os monstros te pegaram ${g.caught} ${g.caught === 1 ? 'vez' : 'vezes'}.`)
    + (st < 3 ? ' Jogue de novo para ganhar 3 estrelas.' : '');
  $('btnNext').textContent = last ? 'Jogar de novo' : 'Próxima fase ▶';
  $('btnWinLevels').textContent = 'Escolher fase';
  show('scrWin');
}
$('btnNext').addEventListener('click', () => {
  play('click');
  if (mp.match) {
    mp.again.me = true;
    mp.link?.send({ t: 'again' });
    toast('Esperando o outro jogador aceitar a revanche…', 4000);
    mpRematch();
    return;
  }
  if (!game) return;
  if (game.levelIndex === LEVELS.length - 1) { renderLevels(); show('scrLevels'); }
  else openIntro(game.levelIndex + 1);
});
$('btnWinLevels').addEventListener('click', () => {
  if (mp.match) { mpLeave(''); return; }
  renderLevels(); show('scrLevels');
});

// ---------- eventos do jogo ----------
let lastAlert = -10, lastLocked = -10, stepT = 0;
/** @param {NonNullable<typeof game>} g */
function react(g) {
  for (const ev of g.events) {
    if (ev.e === 'note') { play('note'); showNote(/** @type {number} */ (ev.i)); }
    else if (ev.e === 'item') {
      play('gear');
      const it = g.W.items[/** @type {number} */ (ev.i)];
      const c = itemCounts(g)[it.kind];
      toast(`${c.icon} ${c.got}`, 1200);
    }
    else if (ev.e === 'key') { play('key'); toast('🔴 Cartão vermelho! Ele abre a porta vermelha.', 3000); }
    else if (ev.e === 'bluekey') { play('key'); toast('🔵 Cartão azul! Ele abre a porta azul.', 3000); }
    else if (ev.e === 'fuse') { play('gear'); const n = g.fuses.filter((f) => f.taken).length; toast(n === g.fuses.length ? '⚡ Todos os fusíveis! Agora vá até o gerador.' : `⚡ Fusível ${n} de ${g.fuses.length}`, 2200); }
    else if (ev.e === 'toy') { play('key'); toast('🐭 Ratinho de corda! Aperte o botão rosa para distrair os monstros.', 3000); }
    else if (ev.e === 'lure') { play('gear'); toast('🎵 Os monstros foram atrás do ratinho!', 2000); }
    else if (ev.e === 'power') { play('unlock'); toast('⚡ Energia ligada! Agora corra para a saída 🚪', 3200); }
    else if (ev.e === 'needfuse') { play('locked'); toast(`Faltam fusíveis: ${g.fuses.filter((f) => f.taken).length} de ${g.fuses.length} ⚡`, 2200); }
    else if (ev.e === 'nopower') { play('locked'); toast('A porta está sem energia! Ligue o gerador ⚡', 2600); }
    else if (ev.e === 'lockedblue') { if (g.t - lastLocked > 3) { lastLocked = g.t; play('locked'); toast('Trancada! Precisa do cartão azul 🔵'); } }
    else if (ev.e === 'unlock') { play('unlock'); toast('A porta abriu! 🔓'); }
    else if (ev.e === 'locked') { if (g.t - lastLocked > 3) { lastLocked = g.t; play('locked'); toast('Trancada! Precisa do cartão vermelho 🔴'); } }
    else if (ev.e === 'alert') {
      play('alert');
      if (navigator.vibrate) navigator.vibrate(120);
      if (g.t - lastAlert > 6) toast('Um monstro te viu! Corra 👟 ou se esconda num armário!', 2600);
      lastAlert = g.t;
    } else if (ev.e === 'caught') { play('caught'); if (navigator.vibrate) navigator.vibrate([80, 60, 80]); toast('Pego! Voltando para a bandeirinha 🚩', 2400); }
    else if (ev.e === 'sleepy') toast('😴 Os monstros ficaram com sono. Aproveite para passar!', 3200);
    else if (ev.e === 'hide') { play('hide'); toast('Escondido! 🤫 Os monstros não te veem.', 1800); }
    else if (ev.e === 'unhide') play('unhide');
    else if (ev.e === 'checkpoint') { play('checkpoint'); toast('🚩 Lugar salvo!', 1500); }
    else if (ev.e === 'puzzle') openPuzzle();
    else if (ev.e === 'win') { play('win'); paused = true; setTimeout(levelWon, 700); }
  }
  g.events.length = 0;
}

const USE = { esconder: ['🚪', 'Esconder'], sair: ['🏃', 'Sair'], porta: ['🔐', 'Abrir'], gerador: ['⚡', 'Ligar'] };
let hudKey = '';
/** @param {NonNullable<typeof game>} g */
function hud(g) {
  const n = g.notes.filter(Boolean).length;
  const parts = [`📜 ${n}/${g.notes.length}`];
  for (const c of itemCounts(g)) parts.push(`${c.icon} ${c.got}`);
  for (const k of g.W.keys) parts.push(`${k.door === 'Q' ? '🔵' : '🔴'}${(k.door === 'Q' ? g.hasBlue : g.hasKey) ? '✔' : '✘'}`);
  if (g.fuses.length) parts.push(g.power ? '⚡✔' : `⚡${g.fuses.filter((f) => f.taken).length}/${g.fuses.length}`);
  $('btnToy').classList.toggle('hidden', g.bag === 0);
  $('toyCount').textContent = String(g.bag);
  const c = context(g);
  const key = `${g.level.name}|${parts.join('  ')}|${c}|${n}`;
  if (key !== hudKey) {
    hudKey = key;
    $('hudLevel').textContent = g.level.name;
    $('hudItems').textContent = parts.join('   ');
    $('notesCount').textContent = String(n);
    const u = c ? USE[c] : ['✋', 'Usar'];
    $('useIcon').textContent = u[0];
    $('useLabel').textContent = u[1];
    $('btnUse').classList.toggle('ready', !!c);
  }
  const bar = /** @type {HTMLElement} */ ($('stamina'));
  bar.style.width = `${(g.hero.stamina / 3) * 100}%`;
  /** @type {HTMLElement} */ (bar.parentElement).classList.toggle('tired', g.hero.tired);
}

// ---------- pega-pega online ----------
/** Estado do modo online. */
const mp = {
  /** @type {import('./mp.js').MpMatch | null} */
  match: null,
  me: 0, // 0 = foge, 1 = procura
  host: false,
  /** @type {import('./net.js').Link | null} */
  link: null,
  /** @type {{ close: () => void } | null} */
  room: null,
  remote: { x: 0, y: 0, run: false, useN: 0, seen: 0 },
  useN: 0,
  netT: 0,
  hostRole: 'foge',
  names: ['', ''],
  again: { me: false, them: false },
  ended: false,
  /** @type {any} */
  snap: null,
};
const myName = () => /** @type {HTMLInputElement} */ ($('mpName')).value.trim() || 'Jogador';
try { /** @type {HTMLInputElement} */ ($('mpName')).value = localStorage.getItem('fabrica-nome') || ''; } catch { /* */ }

/** Erro na tela da sala. @param {string} msg */
function mpError(msg) { const e = $('mpErr'); e.textContent = msg; e.classList.toggle('hidden', !msg); }

/** Começa (ou recomeça) a partida. Quem cria a sala sorteia e avisa o outro. @param {number} seed @param {string} hostRole */
function mpStart(seed, hostRole) {
  mp.hostRole = hostRole;
  const hostSide = hostRole === 'foge' ? 0 : 1;
  mp.me = mp.host ? hostSide : 1 - hostSide;
  const names = /** @type {[string, string]} */ (hostSide === 0 ? [mp.names[0], mp.names[1]] : [mp.names[1], mp.names[0]]);
  mp.match = newMatch(seed, names);
  mp.ended = false;
  mp.again = { me: false, them: false };
  mp.remote = { x: 0, y: 0, run: false, useN: 0, seen: 0 };
  game = null;
  $('btnToy').classList.add('hidden');
  closeModal();
  clearInput();
  show(null);
  $('btnNotes').classList.add('hidden');
  toast(mp.me === 0 ? `Você FOGE 🏃! ${MP.hunterWait} segundos de vantagem. Resolva as portas e chegue na saída 🚪.` : `Você PROCURA 🔦! Conte até ${MP.hunterWait}… e vá atrás de ${names[0]}!`, 4200);
}

/** Lado de quem entrou. */
const guestSide = () => 1 - mp.me;

function mpLeave(/** @type {string} */ why) {
  mp.link?.close();
  mp.room?.close();
  mp.link = null; mp.room = null; mp.match = null;
  closeModal();
  $('btnNotes').classList.remove('hidden');
  $('danger').classList.add('hidden');
  show('scrMp');
  if (why) toast(why, 3500);
}

/** Mensagens que chegam do outro aparelho. @param {any} msg */
function mpMessage(msg) {
  if (!msg) return;
  if (mp.host) {
    if (msg.t === 'i') { Object.assign(mp.remote, { x: +msg.x || 0, y: +msg.y || 0, run: !!msg.r }); mp.remote.useN = msg.u | 0; }
    else if (msg.t === 'ans' && mp.match) answer(mp.match, guestSide(), msg.door | 0, !!msg.ok);
    else if (msg.t === 'again') { mp.again.them = true; if (!mp.again.me) toast('O outro jogador quer revanche!'); mpRematch(); }
  } else {
    if (msg.t === 'welcome' || msg.t === 'new') { mp.names = [String(msg.hostName || 'Jogador').slice(0, 12), myName()]; mpStart(msg.seed, msg.hostRole); }
    else if (msg.t === 's' && mp.match) {
      mp.snap = msg.s;
      if (msg.s.ph === 'end') { mp.match.phase = 'end'; mp.match.winner = msg.s.w; mp.match.why = msg.s.y; }
      for (const ev of msg.ev || []) mpReact(ev);
    }
    else if (msg.t === 'again') { mp.again.them = true; if (!mp.again.me) toast('O outro jogador quer revanche!'); }
  }
}

function mpRematch() {
  if (!mp.host || !mp.again.me || !mp.again.them || !mp.link) return;
  const seed = Math.floor(Math.random() * 2 ** 31);
  const role = mp.hostRole === 'foge' ? 'procura' : 'foge'; // troca os papéis
  mp.link.send({ t: 'new', seed, hostRole: role, hostName: mp.names[0] });
  mpStart(seed, role);
}

/** Som, aviso e enigma para um evento da partida. @param {{ e: string, side?: number, door?: number }} ev */
function mpReact(ev) {
  const m = mp.match;
  if (!m) return;
  const mine = ev.side === mp.me;
  if (ev.e === 'open') { if (mine) { play('unlock'); toast('Porta aberta para você! 🔓'); } else toast(mp.me === 0 ? '⚠️ Quem procura abriu uma porta!' : '⚠️ Quem foge abriu uma porta!', 1800); }
  else if (ev.e === 'wrong' && mine) { play('wrong'); toast(`Errou! Espere ${MP.lock} segundos ⏳`, 2000); }
  else if (ev.e === 'hide' && mine) { play('hide'); toast('Escondido! 🤫 Mas cuidado: quem procura pode abrir o armário.', 2600); }
  else if (ev.e === 'unhide' && mine) play('unhide');
  else if (ev.e === 'search' && mine && m.phase === 'play') { play('locked'); toast('Vazio! 🤷', 1200); }
  else if (ev.e === 'puzzle' && mine) mpPuzzle(/** @type {number} */ (ev.door));
  else if (ev.e === 'end') mpEnd();
}

/** Abre o enigma de uma porta (ou da saída, door = -1). O jogo continua rodando! @param {number} door */
function mpPuzzle(door) {
  const m = mp.match;
  if (!m) return;
  const R = door === -1 ? m.exit : m.riddles[door];
  const me = m.players[mp.me];
  openModal((b) => {
    b.appendChild(el('p', 'kicker', door === -1 ? '🚪 Saída da fábrica' : '❓ Porta com enigma'));
    b.appendChild(el('p', 'q', R.question));
    if (me.lock > 0) b.appendChild(el('p', 'lockmsg', `⏳ Espere ${Math.ceil(me.lock)} s para tentar de novo`));
    const area = el('div');
    b.appendChild(area);
    b.appendChild(el('p', 'found', 'Rápido! O jogo continua enquanto você pensa.'));
    buildPuzzle(area, R.puzzle, (ans) => {
      const ok = check(R.puzzle, ans);
      const cur = mp.match;
      if (!cur || cur.players[mp.me].lock > 0) return false;
      if (mp.host) answer(cur, mp.me, door, ok);
      else {
        mp.link?.send({ t: 'ans', door, ok });
        if (!ok) { cur.players[mp.me].lock = MP.lock; mpReact({ e: 'wrong', side: mp.me }); }
        else if (door >= 0) cur.players[mp.me].open[door] = true; // já anda; o anfitrião confirma
      }
      if (ok) { play('right'); closeModal(); }
      else {
        const sheet = /** @type {HTMLElement} */ ($('modal').querySelector('.sheet'));
        sheet.classList.remove('shake'); void sheet.offsetWidth; sheet.classList.add('shake');
        if (mp.host) closeModal();
        else closeModal();
      }
      return ok;
    });
  });
  paused = false; // o pega-pega não pausa
}

function mpEnd() {
  const m = mp.match;
  if (!m || mp.ended) return;
  mp.ended = true;
  closeModal();
  const won = m.winner === mp.me;
  play(won ? 'win' : m.winner === 2 ? 'checkpoint' : 'caught');
  $('winArt').textContent = m.winner === 2 ? '⏰' : won ? '🏆' : '😅';
  $('winTitle').textContent = m.winner === 2 ? 'Empate: acabou o tempo!' : won ? 'Você venceu!' : 'Não foi dessa vez!';
  $('winStars').textContent = '';
  const f = m.players[0].name, h = m.players[1].name;
  $('winText').textContent = m.why === 'escapou' ? `${f} abriu a saída e escapou da fábrica! 🚪`
    : m.why === 'achou no armário' ? `${h} abriu o armário e achou ${f}! 🔦`
    : m.why === 'pegou' ? `${h} pegou ${f}! 🔦` : 'Ninguém venceu desta vez.';
  $('btnNext').textContent = '🔁 Revanche (trocando os papéis)';
  $('btnWinLevels').textContent = 'Sair da sala';
  setTimeout(() => show('scrWin'), 900);
}

/** @param {number} dt @param {number} t */
function mpFrame(dt, t) {
  const m = /** @type {import('./mp.js').MpMatch} */ (mp.match);
  const modalOpen = !$('modal').classList.contains('hidden');
  const inp = modalOpen ? { x: 0, y: 0, run: false, use: false } : readInput();
  if (mp.host) {
    const rem = mp.remote;
    const ruse = rem.useN !== rem.seen;
    rem.seen = rem.useN;
    /** @type {[any, any]} */
    const inputs = [null, null];
    inputs[mp.me] = inp;
    inputs[guestSide()] = { x: rem.x, y: rem.y, run: rem.run, use: ruse };
    mpStep(m, inputs, dt);
    const evs = m.events.splice(0);
    for (const ev of evs) mpReact(ev);
    mp.netT -= dt;
    if (mp.link && (mp.netT <= 0 || evs.length)) {
      mp.netT = 0.05;
      mp.link.send({ t: 's', s: mpSnapshot(m), ev: evs.filter((e) => e.e !== 'puzzle' || e.side !== mp.me) });
    }
  } else {
    if (inp.use) {
      // portas e saída: o enigma abre aqui mesmo; o resto vai para o anfitrião
      const c = mpContext(m, mp.me);
      if (c === 'porta' || c === 'saida') {
        let best = -1, bd = 1.3;
        m.doors.forEach((d, i) => { const dd = Math.hypot(d.x + 0.5 - m.players[mp.me].x, d.y + 0.5 - m.players[mp.me].y); if (!m.players[mp.me].open[i] && dd < bd) { bd = dd; best = i; } });
        mpPuzzle(c === 'saida' ? -1 : best);
      } else mp.useN++;
    }
    mp.netT -= dt;
    if (mp.link && mp.netT <= 0) {
      mp.netT = 1 / 30;
      mp.link.send({ t: 'i', x: +inp.x.toFixed(2), y: +inp.y.toFixed(2), r: inp.run ? 1 : 0, u: mp.useN });
    }
    if (mp.snap) {
      // a porta que eu acabei de abrir continua aberta até o anfitrião confirmar
      const mine = [...m.players[mp.me].open];
      mpApply(m, mp.snap, dt);
      m.players[mp.me].open = m.players[mp.me].open.map((o, i) => o || mine[i]);
    }
    if (m.phase === 'end') mpEnd();
  }
  // passos
  const me = m.players[mp.me];
  if (me.moving) { stepT -= dt; if (stepT <= 0) { play('step'); stepT = me.running ? 0.2 : 0.32; } }
  // tela: cada um vê do seu jeito (a luz é só em volta de si)
  const other = m.players[1 - mp.me];
  const view = /** @type {any} */ ({
    W: worldFor(m, mp.me), levelIndex: 1, hero: { ...me, grace: 0, shirt: mp.me === 0 ? '#f97316' : '#7c3aed', cap: mp.me === 1 ? '#4c1d95' : '' },
    monsters: [], notes: [], items: [], keysTaken: [], checkpointsOn: [], riddle: {},
    others: [{ ...other, grace: 0, visible: canSpot(m, mp.me), noise: mp.me === 1 ? other.noise : 0, shirt: mp.me === 0 ? '#7c3aed' : '#f97316', cap: mp.me === 0 ? '#4c1d95' : '' }],
  });
  view.W.notes = []; view.W.items = []; view.W.keys = [];
  if (view3) view3.render(ctx, view, { dt, key: m }); else render(ctx, view, t, dt);
  // alto da tela
  const opened = me.open.filter(Boolean).length;
  const clock = `${Math.floor(m.clock / 60)}:${String(Math.floor(m.clock % 60)).padStart(2, '0')}`;
  const wait = m.t < MP.hunterWait ? ` · ⏳ ${Math.ceil(MP.hunterWait - m.t)}` : '';
  $('hudLevel').textContent = mp.me === 0 ? `🏃 Você foge · ${clock}${wait}` : `🔦 Você procura · ${clock}${wait}`;
  $('hudItems').textContent = `🚪 ${opened} porta${opened === 1 ? '' : 's'}`;
  const c = mpContext(m, mp.me);
  const USE2 = { esconder: ['🚪', 'Esconder'], sair: ['🏃', 'Sair'], porta: ['❓', 'Enigma'], saida: ['🔐', 'Saída'], procurar: ['🔦', 'Abrir'] };
  const u = c ? USE2[/** @type {keyof typeof USE2} */ (c)] : ['✋', 'Usar'];
  $('useIcon').textContent = u[0];
  $('useLabel').textContent = u[1];
  $('btnUse').classList.toggle('ready', !!c);
  const bar = /** @type {HTMLElement} */ ($('stamina'));
  bar.style.width = `${(me.stamina / 3) * 100}%`;
  /** @type {HTMLElement} */ (bar.parentElement).classList.toggle('tired', me.tired);
  // quem foge sente quando quem procura está perto
  const close = mp.me === 0 && m.phase === 'play' && m.t >= MP.hunterWait && Math.hypot(other.x - me.x, other.y - me.y) < 5;
  $('danger').classList.toggle('hidden', !close);
}

// telas da sala
let hostRole = 'foge';
$('btnMp').addEventListener('click', () => { play('click'); mpError(''); show('scrMp'); });
$('mpBack').addEventListener('click', () => show('scrTitle'));
for (const [tab, pane, other, otherPane] of [['tabHost', 'paneHost', 'tabJoin', 'paneJoin'], ['tabJoin', 'paneJoin', 'tabHost', 'paneHost']]) {
  $(tab).addEventListener('click', () => {
    $(tab).classList.add('on'); $(other).classList.remove('on');
    $(pane).classList.remove('hidden'); $(otherPane).classList.add('hidden');
    mpError('');
  });
}
document.querySelectorAll('.role').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.role').forEach((q) => q.classList.remove('on'));
  b.classList.add('on');
  hostRole = /** @type {HTMLElement} */ (b).dataset.role || 'foge';
}));
const saveName = () => { try { localStorage.setItem('fabrica-nome', myName()); } catch { /* */ } };

$('btnMpHost').addEventListener('click', async () => {
  saveName();
  mpError('');
  const senha = /** @type {HTMLInputElement} */ ($('mpHostPass')).value.trim();
  mp.host = true;
  try {
    mp.room = await hostRoom({
      senha,
      onError: (why) => mpError(why),
      onGuest: (link, hello) => {
        mp.link = link;
        mp.names = [myName(), String(hello.name || 'Jogador').slice(0, 12)];
        const seed = Math.floor(Math.random() * 2 ** 31);
        link.send({ t: 'welcome', seed, hostRole, hostName: myName() });
        mpStart(seed, hostRole);
        toast(`${mp.names[1]} entrou na sala!`);
        return { onMessage: mpMessage, onClose: (why) => mpLeave(why) };
      },
    });
    const code = /** @type {any} */ (mp.room).code;
    $('mpRoomCode').textContent = code;
    $('mpRoomPass').textContent = senha ? `Senha: ${senha}` : 'Sem senha';
    show('scrMpWait');
  } catch { mpError('Não deu para criar a sala. Confira a internet.'); }
});
$('mpWaitBack').addEventListener('click', () => { mp.room?.close(); mp.room = null; show('scrMp'); });

$('btnMpJoin').addEventListener('click', async () => {
  saveName();
  mpError('');
  const code = /** @type {HTMLInputElement} */ ($('mpCode')).value.trim();
  if (!/^\d{4}$/.test(code)) { mpError('O código tem 4 números.'); return; }
  mp.host = false;
  $('btnMpJoin').textContent = 'Entrando…';
  try {
    mp.link = await joinRoom(code, { name: myName(), senha: /** @type {HTMLInputElement} */ ($('mpJoinPass')).value.trim() }, { onMessage: mpMessage, onClose: (why) => mpLeave(why) });
  } catch (e) { mpError(/** @type {Error} */ (e).message); }
  $('btnMpJoin').textContent = 'Entrar';
});

// ---------- laço ----------
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  layout(w, h, dpr);
  view3?.resize(w, h);
}
window.addEventListener('resize', resize);
resize();

/** @type {import('./sim.js').Game | null} */
let demo = null;
let demoT = 0, demoGo = { x: 0, y: 0 };
let last = performance.now();
function frame(/** @type {number} */ now) {
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  if (mp.match) mpFrame(dt, now / 1000);
  else if (game) {
    if (!paused) {
      step(game, readInput(), dt);
      if (game.hero.moving) {
        stepT -= dt;
        if (stepT <= 0) { play('step'); stepT = game.hero.running ? 0.2 : 0.32; }
      }
      react(game);
    }
    hud(game);
    if (view3) view3.render(ctx, game, { dt, key: game }); else render(ctx, game, now / 1000, paused ? 0 : dt);
  } else if (view3) {
    // atrás do menu, um Heitor de enfeite passeia pela fábrica
    if (!demo || demo.t > 60 || demo.won) { demo = newGame(1 + Math.floor(Math.random() * (LEVELS.length - 1))); demo.power = true; }
    if ((demoT -= dt) < 0) { demoT = 0.25; const to = objective(demo), way = path(demo.W, demo.hero, to); demoGo = way[0] || to; }
    const dx = demoGo.x - demo.hero.x, dy = demoGo.y - demo.hero.y, d = Math.hypot(dx, dy) || 1; if (d < 0.1) demoT = 0;
    demo.hero.grace = 0.01; step(demo, { x: dx / d, y: dy / d }, dt); demo.events.length = 0; demo.hero.grace = 0;
    view3.render(ctx, demo, { dt, key: demo, idle: true });
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- botões ----------
attachInput($('stick'), $('stickKnob'), $('stickBase'), $('btnRun'), $('btnUse'), $('btnToy'));
document.addEventListener('pointerdown', unlock, { capture: true });
$('btnPlay').addEventListener('click', () => {
  play('click');
  renderLevels();
  // primeira vez: direto para a fase 1
  if (progress.unlocked === 1 && !Object.keys(progress.stars).length) openIntro(0);
  else show('scrLevels');
});
$('btnImg').textContent = image.name;
$('btnImg').addEventListener('click', () => { image.next((v) => view3?.setQuality(v)); $('btnImg').textContent = image.name; });
$('levelsBack').addEventListener('click', () => show('scrTitle'));
$('btnStart').addEventListener('click', () => { play('click'); startPlay(); });
$('btnNotes').addEventListener('click', showNotebook);
$('btnMenu').addEventListener('click', showMenu);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('modal').classList.contains('hidden')) { closeModal(); resume(); } else if (game && !paused) showMenu(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && game && !paused && !mp.match) showMenu(); });

// gancho para testes automáticos (?teste)
if (location.search.includes('teste')) Object.defineProperty(window, '__fab', { get: () => ({ game, paused, mp, view3 }) });

const env = /** @type {any} */ (import.meta).env || {};
if ('serviceWorker' in navigator && !env.DEV && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {}));
}
