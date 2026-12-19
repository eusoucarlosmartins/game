// main.js — telas, laço do jogo, bilhetes, caderno de pistas e enigmas.
import { LEVELS } from './levels.js';
import { COLORS } from './puzzles.js';
import { newGame, step, context, check, solve, stars, itemCounts } from './sim.js';
import { render, layout, snapCamera } from './render.js';
import { attachInput, readInput, clearInput } from './input.js';
import { play, unlock, sound } from './sound.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($('game'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));

// ---------- progresso ----------
const SAVE = 'fabrica-heitor';
const progress = (() => {
  try { return { unlocked: 1, stars: {}, ...JSON.parse(localStorage.getItem(SAVE) || '{}') }; } catch { return { unlocked: 1, stars: {} }; }
})();
const saveProgress = () => { try { localStorage.setItem(SAVE, JSON.stringify(progress)); } catch { /* sem espaço */ } };

// ---------- telas ----------
const SCREENS = ['scrTitle', 'scrLevels', 'scrIntro', 'scrWin'];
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
  'Dica: os bilhetes 📜 brilham no chão. Passe por cima para ler.',
  'Dica: o Robô Lata tem uma lanterna amarela. Fique fora da luz dele!',
  'Dica: a porta vermelha só abre com o cartão-chave 🔑.',
  'Dica: a poça de gosma deixa você lento. Dê a volta!',
  'Dica: as bandeirinhas 🚩 guardam o seu lugar se um monstro te pegar.',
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
    /** @type {HTMLElement} */ (b.querySelector('small')).textContent = ['Enigma sorteado a cada partida', 'Conte, combine e descubra', 'Cartão-chave e enigma', 'Poças de gosma', 'A grande fuga'][i] || '';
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
    b.append(go, again, el('br'), lv, el('br'), snd);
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
  });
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
  show('scrWin');
}
$('btnNext').addEventListener('click', () => {
  play('click');
  if (!game) return;
  if (game.levelIndex === LEVELS.length - 1) { renderLevels(); show('scrLevels'); }
  else openIntro(game.levelIndex + 1);
});
$('btnWinLevels').addEventListener('click', () => { renderLevels(); show('scrLevels'); });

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
    else if (ev.e === 'key') { play('key'); toast('🔑 Você pegou o cartão-chave! Ele abre a porta vermelha.', 3000); }
    else if (ev.e === 'unlock') { play('unlock'); toast('A porta abriu! 🔓'); }
    else if (ev.e === 'locked') { if (g.t - lastLocked > 3) { lastLocked = g.t; play('locked'); toast('Trancada! Precisa do cartão-chave 🔑'); } }
    else if (ev.e === 'alert') {
      play('alert');
      if (navigator.vibrate) navigator.vibrate(120);
      if (g.t - lastAlert > 6) toast('Um monstro te viu! Corra 👟 ou se esconda num armário!', 2600);
      lastAlert = g.t;
    } else if (ev.e === 'caught') { play('caught'); if (navigator.vibrate) navigator.vibrate([80, 60, 80]); toast('Pego! Voltando para a bandeirinha 🚩', 2400); }
    else if (ev.e === 'hide') { play('hide'); toast('Escondido! 🤫 Os monstros não te veem.', 1800); }
    else if (ev.e === 'unhide') play('unhide');
    else if (ev.e === 'checkpoint') { play('checkpoint'); toast('🚩 Lugar salvo!', 1500); }
    else if (ev.e === 'puzzle') openPuzzle();
    else if (ev.e === 'win') { play('win'); paused = true; setTimeout(levelWon, 700); }
  }
  g.events.length = 0;
}

const USE = { esconder: ['🚪', 'Esconder'], sair: ['🏃', 'Sair'], porta: ['🔐', 'Abrir'] };
let hudKey = '';
/** @param {NonNullable<typeof game>} g */
function hud(g) {
  const n = g.notes.filter(Boolean).length;
  const parts = [`📜 ${n}/${g.notes.length}`];
  for (const c of itemCounts(g)) parts.push(`${c.icon} ${c.got}`);
  if (g.W.keys.length) parts.push(g.hasKey ? '🔑 ✔' : '🔑 ✘');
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

// ---------- laço ----------
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  layout(w, h, dpr);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(/** @type {number} */ now) {
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  if (game) {
    if (!paused) {
      step(game, readInput(), dt);
      if (game.hero.moving) {
        stepT -= dt;
        if (stepT <= 0) { play('step'); stepT = game.hero.running ? 0.2 : 0.32; }
      }
      react(game);
    }
    hud(game);
    render(ctx, game, now / 1000, paused ? 0 : dt);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- botões ----------
attachInput($('stick'), $('stickKnob'), $('stickBase'), $('btnRun'), $('btnUse'));
document.addEventListener('pointerdown', unlock, { capture: true });
$('btnPlay').addEventListener('click', () => {
  play('click');
  renderLevels();
  // primeira vez: direto para a fase 1
  if (progress.unlocked === 1 && !Object.keys(progress.stars).length) openIntro(0);
  else show('scrLevels');
});
$('levelsBack').addEventListener('click', () => show('scrTitle'));
$('btnStart').addEventListener('click', () => { play('click'); startPlay(); });
$('btnNotes').addEventListener('click', showNotebook);
$('btnMenu').addEventListener('click', showMenu);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('modal').classList.contains('hidden')) { closeModal(); resume(); } else if (game && !paused) showMenu(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && game && !paused) showMenu(); });

// gancho para testes automáticos (?teste)
if (location.search.includes('teste')) Object.defineProperty(window, '__fab', { get: () => ({ game, paused }) });

const env = /** @type {any} */ (import.meta).env || {};
if ('serviceWorker' in navigator && !env.DEV && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {}));
}
