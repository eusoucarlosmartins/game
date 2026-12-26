// main.js — liga a simulação à tela: toque, painel, loja, cartões e progresso.
import * as G from './sim.js';
import { TOOLS, FINDS, CART } from './items.js';
import { createScene } from './scene.js';
import { createSound } from './sound.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($('view'));
const SAVE = 'chupao-areia';
const sound = createSound();
const scene = createScene(canvas);

/** @param {number} v */
const money = (v) => 'R$ ' + short(v);
/** @param {number} v */
function short(v) {
  const f = (/** @type {number} */ x, /** @type {number} */ d) => x.toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  return v >= 1e6 ? `${f(v / 1e6, 2)} mi` : v >= 1e5 ? `${f(v / 1e3, 0)} mil` : f(Math.floor(v), 0);
}
const qty = (/** @type {number} */ v) => v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 });
const clock = (/** @type {number} */ s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.max(1, Math.round(s / 60))} min`);

// ---------- progresso ----------
let S = G.newGame(Math.floor(Math.random() * 1e6) + 1);
let started = false;
/** @type {string} */ let welcome = '';
try {
  const d = JSON.parse(localStorage.getItem(SAVE) || 'null'), old = G.unpack(d);
  if (old) {
    S = old; started = true;
    const away = (Date.now() - Number(d.at)) / 1000;
    if (away > 60 && S.units.length && S.hauls.length && !S.over) { const got = G.offline(S, away); if (got > 0) welcome = `Enquanto você estava fora, a turma vendeu ${money(got)} de areia.`; }
  }
} catch { /* progresso ilegível: começa do zero */ }
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify({ ...G.pack(S), at: Date.now() })); } catch { /* sem espaço */ } };
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); fingers.clear(); } });
window.addEventListener('pagehide', save);

// ---------- avisos ----------
let toastT = 0;
/** @param {string} text @param {number} [t] */
function toast(text, t = 2.4) { $('toast').textContent = text; $('toast').hidden = false; toastT = t; }

// ---------- toque: um dedo cava, dois movem a câmera ----------
/** @type {Map<number, { x: number, y: number, pan: boolean }>} */
const fingers = new Map();
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  sound.start();
  try { canvas.setPointerCapture(e.pointerId); } catch { /* dedo já saiu */ }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.button === 1 });
  if (!$('shop').hidden) openShop(null);
});
canvas.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  const dx = e.clientX - f.x, dy = e.clientY - f.y, other = [...fingers.entries()].find(([id]) => id !== e.pointerId)?.[1];
  if (other) {
    const before = Math.hypot(f.x - other.x, f.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
    if (before > 20 && after > 20) scene.zoom(before / after);
    scene.pan(dx / 2, dy / 2);
  } else if (f.pan) scene.pan(dx, dy);
  f.x = e.clientX; f.y = e.clientY;
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, (e) => {
  fingers.delete(/** @type {PointerEvent} */ (e).pointerId);
  for (const f of fingers.values()) f.pan = true; // depois da pinça, o dedo que sobra não cava sem querer
});
canvas.addEventListener('wheel', (e) => { e.preventDefault(); scene.zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
$('zin').onclick = () => scene.zoom(0.8);
$('zout').onclick = () => scene.zoom(1.25);

// ---------- loja ----------
const TABS = [['cavar', '⛏️ Cavar'], ['peneira', '💦 Peneira'], ['caminhao', '🚚 Frota'], ['melhorias', '⭐ Extras']];
const HINT = { cavar: 'Está faltando areia: cave mais rápido.', peneira: 'Tem areia suja parada: melhore a peneira.', caminhao: 'O pátio está enchendo: faltam caminhões (ou um pátio maior).' };
let tab = 'cavar', shown = '';
/** @param {string | null} t */
function openShop(t) {
  if (t) tab = t;
  $('shop').hidden = !t; $('bottom').hidden = !!t; $('zoom').hidden = !!t;
  shown = ''; drawShop(); layout();
}
for (const [id, name] of TABS) {
  const b = document.createElement('button');
  b.textContent = name; b.dataset.t = id; b.onclick = () => openShop(id);
  $('tabs').append(b);
}
{ const b = document.createElement('button'); b.className = 'close'; b.textContent = '✕'; b.setAttribute('aria-label', 'Fechar loja'); b.onclick = () => openShop(null); $('tabs').append(b); }

function drawShop() {
  if ($('shop').hidden) return;
  const list = G.shop(S).filter((o) => o.tab === tab);
  // só refaz a lista quando algo muda, para o toque não se perder
  const key = tab + list.map((o) => o.own + (o.lock ? 'l' : S.money >= o.price ? 1 : 0)).join();
  $('hint').textContent = HINT[G.bottleneck(S)];
  if (key === shown) return;
  shown = key;
  for (const b of $('tabs').children) b.classList.toggle('sel', /** @type {HTMLElement} */ (b).dataset.t === tab);
  const top = $('offers').scrollTop;
  $('offers').replaceChildren(...list.map((o) => {
    const b = document.createElement('button'), can = !o.done && !o.lock && S.money >= o.price;
    b.className = `offer${can ? ' can' : ''}${o.done ? ' done' : ''}`;
    const icon = document.createElement('span'), mid = document.createElement('div'), name = document.createElement('b'), desc = document.createElement('small'), price = document.createElement('em'), own = document.createElement('small');
    icon.textContent = o.lock ? '🔒' : o.emoji; name.textContent = o.name; desc.textContent = o.lock || o.desc;
    price.textContent = o.done ? 'completo' : money(o.price); own.textContent = o.own;
    mid.append(name, desc); price.append(own); b.append(icon, mid, price);
    b.onclick = () => {
      sound.start();
      if (G.buy(S, o.id)) { sound.buy(); toast(o.id === 'licenca' ? 'Licença aprovada! Agora dá para cavar dentro d\'água.' : `${o.name}: comprado!`); drawShop(); save(); } else if (!o.done) toast(o.lock || `Faltam ${money(o.price - S.money)}.`);
    };
    return b;
  }));
  $('offers').scrollTop = top;
}
$('shopBtn').onclick = () => openShop(G.bottleneck(S));
for (const b of /** @type {NodeListOf<HTMLElement>} */ ($('flow').querySelectorAll('button'))) b.onclick = () => openShop(b.dataset.tab || 'cavar');
$('sell').onclick = () => { sound.start(); const v = G.sellCart(S); if (v) { sound.coin(); toast(`+${money(v)}`, 0.8); } };

// ---------- cartões ----------
$('card').onclick = () => {
  const type = S.card?.type;
  G.acceptCard(S);
  if (type === 'capivara') { sound.find(); toast('Capivara da sorte! Tudo em dobro por 20 s.'); } else if (type === 'atolou') { sound.buy(); toast('Desatolou! Bora.'); }
};
let cardKey = '';
function drawCard() {
  const c = S.card, el = $('card');
  el.hidden = !c;
  if (!c) { cardKey = ''; return; }
  const left = Math.ceil(c.left), text = {
    obra: c.on ? [`🏗️ Entregue ${qty(Math.min(c.got, c.need))} de ${qty(c.need)} m³`, `${left} s · prêmio ${money(c.bonus)}`] : [`🏗️ Uma obra quer ${qty(c.need)} m³ em 60 s`, `prêmio ${money(c.bonus)} · toque para aceitar (${left} s)`],
    chuva: ['🌧️ Chuva forte!', `máquinas de terra mais lentas, chupões mais rápidos · ${left} s`],
    capivara: ['🦫 Uma capivara apareceu!', `toque para fazer carinho e render em dobro (${left} s)`],
    atolou: ['🚚 Um caminhão atolou!', `toque para empurrar (${left} s)`],
  }[c.type];
  el.classList.toggle('on', c.on);
  if (cardKey !== c.type) { cardKey = c.type; sound.alert(); }
  const small = document.createElement('small');
  small.textContent = text[1];
  el.replaceChildren(text[0], small);
}

// ---------- menu e fim ----------
function openMenu() {
  const t = S.over;
  $('menuTitle').textContent = t ? '🏆 Você chupou tudo!' : 'Chupão de Areia';
  $('menuText').textContent = t
    ? `O areal de ${qty(S.T.total)} m³ acabou e virou um lago com árvores e capivaras.\nTempo: ${clock(S.time)} · Faturamento: ${money(S.earned)} · Achados: ${S.finds.filter((f) => f.got).length} de ${FINDS.length}`
    : `${welcome ? welcome + '\n' : ''}${started ? `Faltam ${qty(Math.min(S.left, S.T.total))} de ${qty(S.T.total)} m³ · jogando há ${clock(S.time)}${S.prestige ? ` · areal nº ${S.prestige + 1} (+${S.prestige * 25}% no preço)` : ''}` : `Um areal com ${qty(S.T.total)} m³ de areia é seu. Você tem as mãos e um carrinho. Tire tudo!`}`;
  welcome = '';
  $('play').textContent = t ? `Novo areal (+25% no preço)` : started ? 'Continuar' : 'Começar a cavar';
  $('again').hidden = !started;
  $('again').textContent = t ? 'Ver o lago' : 'Começar de novo';
  $('album').replaceChildren(...S.finds.map((f) => {
    const d = document.createElement('div'), s = document.createElement('span');
    d.className = f.got ? '' : 'no'; s.textContent = FINDS[f.id].emoji;
    d.append(s, f.got ? FINDS[f.id].name : '???');
    return d;
  }));
  $('menu').hidden = false; $('menu').scrollTop = 0;
}
/** @param {number} prestige */
function fresh(prestige) { S = G.newGame(Math.floor(Math.random() * 1e6) + 1, prestige); started = true; openShop(null); scene.home(); scene.land(S.T); save(); }
$('more').onclick = openMenu;
$('play').onclick = () => { sound.start(); if (S.over) fresh(S.prestige + 1); if (!started || S.time < 1) toast('Segure o dedo na areia para cavar.', 6); started = true; $('menu').hidden = true; };
$('again').onclick = () => { if (S.over) { $('menu').hidden = true; return; } if (confirm('Apagar este areal e começar outro do zero?')) { fresh(0); $('menu').hidden = true; } };
$('mute').onclick = () => { sound.start(); $('mute').textContent = sound.toggle() ? '🔊' : '🔇'; };
$('save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...G.pack(S), at: Date.now() })], { type: 'application/json' }));
  a.download = 'chupao-de-areia.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$('load').onclick = () => {
  const f = document.createElement('input');
  f.type = 'file'; f.accept = '.json,application/json';
  f.onchange = async () => {
    try {
      const got = G.unpack(JSON.parse(await /** @type {File} */ (f.files?.[0]).text()));
      if (!got) throw new Error('outro arquivo');
      if (!confirm('Trocar o progresso deste aparelho pelo do arquivo?')) return;
      S = got; started = true; scene.land(S.T); save(); openMenu();
    } catch { alert('Esse arquivo não é um progresso do Chupão de Areia.'); }
  };
  f.click();
};

// ---------- painel ----------
function panel() {
  $('money').textContent = money(S.money);
  $('perSec').textContent = S.boost > 0 ? `🦫 em dobro · ${Math.ceil(S.boost)} s` : `${money(S.rate.money)} por segundo`;
  $('leftBar').style.width = `${(S.left / S.T.total) * 100}%`;
  $('leftText').textContent = `faltam ${Math.ceil(S.left).toLocaleString('pt-BR')} m³ de areia`;
  const cap = G.capacity(S), stock = S.raw + S.clean, jam = G.bottleneck(S);
  $('fDig').textContent = `${qty(S.rate.dig)}/s`; $('fWash').textContent = S.sieve ? `${qty(S.rate.wash)}/s` : 'não tem';
  $('fYard').textContent = cap < 1000 ? `${qty(stock)}/${cap}` : `${Math.round((stock / cap) * 100)}% cheio`; $('fSell').textContent = `${qty(S.rate.sell)}/s`;
  $('yardBar').style.width = `${Math.min(100, (stock / cap) * 100)}%`;
  for (const b of /** @type {NodeListOf<HTMLElement>} */ ($('flow').querySelectorAll('button'))) b.classList.toggle('jam', b.id !== 'yardBox' && b.dataset.tab === jam && S.time > 20);
  /** @type {HTMLButtonElement} */ ($('sell')).disabled = stock < 0.05;
  $('sell').hidden = S.hauls.length >= 3; // com frota rodando, o carrinho se aposenta
  $('sell').textContent = `🛒 Vender ${qty(Math.min(CART.cap, stock))} m³`;
  const n = G.shop(S).filter((o) => !o.done && !o.lock && S.money >= o.price).length;
  $('badge').hidden = !n; $('badge').textContent = String(n);
  drawShop(); drawCard();
}
function layout() { scene.resize($('top').offsetHeight, $('shop').hidden ? $('bottom').offsetHeight : $('shop').offsetHeight); }
window.addEventListener('resize', layout);

// ---------- laço ----------
const WHY = { cheio: 'Pátio cheio! Venda areia ou compre mais caminhões.', fundo: 'Aqui já acabou a areia. Tente outro ponto.', licenca: 'Chegou no nível da água. Tire a licença ambiental (Loja → Extras).', mangote: 'Fundo demais para a pá: compre o mangote (Loja → Cavar).' };
let digging = false, last = 0, acc = 0, ui = 0, saveT = 0, tip = 0;
function frame(/** @type {number} */ now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - (last || now)) / 1000);
  last = now;
  if (document.hidden) return;
  if (!$('menu').hidden && !S.over) { scene.draw(S, dt); return; } // menu aberto: jogo parado
  const f = fingers.size === 1 ? [...fingers.values()][0] : null, at = f && !f.pan && !S.over ? scene.pick(f.x, f.y, S.T) : null;
  acc += dt;
  while (acc >= G.DT) {
    acc -= G.DT;
    if (at) {
      const r = G.dig(S, at.x, at.z, G.DT);
      digging = r === 'ok';
      if (r !== 'ok' && tip <= 0) { toast(WHY[r]); tip = 2.5; }
      if (digging) scene.burst(at.x, Math.max(0, S.T.h[Math.round(at.z / 2 + 31.5) * 64 + Math.round(at.x / 2 + 31.5)]), at.z, 2, TOOLS[S.tool].wet ? 0xbfe9f5 : 0xe8c07a);
    }
    G.step(S);
    scene.land(S.T);
  }
  if (!at) digging = false;
  sound.dig(digging, TOOLS[S.tool].wet);
  scene.brush(at ? { ...at, r: TOOLS[S.tool].radius } : null, S.T);
  for (const e of S.events.splice(0)) {
    if (e.e === 'sale') sound.coin();
    if (e.e === 'slump') { sound.slump(e.v); scene.burst(e.x, Math.max(S.T.level, S.T.h[Math.round(e.z / 2 + 31.5) * 64 + Math.round(e.x / 2 + 31.5)]), e.z, 8, 0xe8c98f); }
    if (e.e === 'find') { sound.find(); scene.find(e.id, S); toast(`${FINDS[e.id].emoji} Achou: ${FINDS[e.id].name}! +${money(e.money)}`, 4); }
    if (e.e === 'obra') { sound.find(); toast(`🏗️ Obra entregue! +${money(e.money)}`, 3); }
    if (e.e === 'perdeu') toast('O prazo da obra acabou.', 3);
    if (e.e === 'end') { sound.end(); save(); openShop(null); scene.home(); setTimeout(openMenu, 3500); }
  }
  tip -= dt;
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true;
  if ((ui -= dt) <= 0) { ui = 0.2; panel(); }
  if ((saveT -= dt) <= 0) { saveT = 5; if (started) save(); }
  scene.draw(S, dt);
}
scene.land(S.T); panel(); layout(); openMenu();
requestAnimationFrame(frame);
