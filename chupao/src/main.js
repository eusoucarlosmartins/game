// main.js — liga a simulação à tela: toque, painel, loja, cartões e progresso.
import * as G from './sim.js';
import { TOOLS, YARDS, MACHINES } from './items.js';
import { PLACES, placeOf } from './places.js';
import { N, cell } from './terrain.js';
import { PREFIX, SNAP_EVERY, INPUT_EVERY, cleanName, newFeed, snapshot, apply, glide, inputMsg, obey } from './online.js';
import { hostRoom, joinRoom } from '../../futebol/src/net.js';
import { createScene } from './scene.js';
import { createSound } from './sound.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($('view'));
const SAVE = 'chupao-areia';
const sound = createSound();
let quality = -1; // -1: automática
try { const v = Number(localStorage.getItem('chupao-areia-imagem') ?? -1); if ([0, 1, 2].includes(v)) quality = v; } catch { /* sem acesso */ }
const scene = createScene(canvas, { quality: quality < 0 ? 2 : quality, auto: quality < 0 });

/** @param {number} v */
const money = (v) => 'R$ ' + short(v);
/** @param {number} v */
function short(v) {
  const f = (/** @type {number} */ x, /** @type {number} */ d) => x.toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  return v >= 1e6 ? `${f(v / 1e6, 2)} mi` : v >= 1e5 ? `${f(v / 1e3, 0)} mil` : f(Math.floor(v), 0);
}
const qty = (/** @type {number} */ v) => v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 });
const clock = (/** @type {number} */ s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.max(1, Math.round(s / 60))} min`);

// ---------- progresso: um por lugar ----------
const keyOf = (/** @type {string} */ id) => (id === 'areal' ? SAVE : `${SAVE}-${id}`);
const seed = () => Math.floor(Math.random() * 1e6) + 1;
/** @param {string} id @returns {any} */
function stored(id) { try { return JSON.parse(localStorage.getItem(keyOf(id)) || 'null'); } catch { return null; } }
let S = G.newGame(seed());
let started = false;
/** @type {string} */ let welcome = '';
/** Abre o jogo guardado de um lugar, ou um novo. @param {string} id */
function openPlace(id) {
  const d = stored(id), old = G.unpack(d);
  welcome = '';
  if (old && old.place.id === id) {
    S = old; started = true;
    const away = (Date.now() - Number(d.at)) / 1000;
    if (away > 60 && S.units.length && S.hauls.length && !S.over) { const got = G.offline(S, away); if (got > 0) welcome = `Enquanto você estava fora, a turma vendeu ${money(got)} de areia.`; }
  } else { S = G.newGame(seed(), 0, id); started = false; }
  try { localStorage.setItem(`${SAVE}-lugar`, id); } catch { /* sem espaço */ }
}
{ let id = 'areal'; try { id = placeOf(localStorage.getItem(`${SAVE}-lugar`)).id; } catch { /* sem acesso */ } openPlace(id); }
/** Visita não salva: o progresso é de quem criou a sala. */
const save = () => { if (guest() || !started) return; try { localStorage.setItem(keyOf(S.place.id), JSON.stringify({ ...G.pack(S), left: S.left / S.T.total, at: Date.now() })); } catch { /* sem espaço */ } };
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); fingers.clear(); } });
window.addEventListener('pagehide', save);

// ---------- dupla: estado ----------
/** @type {{ link: import('../../futebol/src/net.js').Link | null, room: { code: string, close: () => void } | null, host: boolean, name: string, busy: boolean, finger: { x: number, z: number } | null, feed: ReturnType<typeof newFeed> | null, t: number, events: any[] }} */
const room = { link: null, room: null, host: false, name: '', busy: false, finger: null, feed: null, t: 0, events: [] };
function guest() { return !!room.link && !room.host; }
const me = () => (guest() ? 2 : 1);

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
      if (can && guest()) room.link?.send({ t: 'buy', id: o.id }); // quem criou a sala confirma
      else if (G.buy(S, o.id)) { drawShop(); save(); } else if (!o.done) toast(o.lock || `Faltam ${money(o.price - S.money)}.`);
    };
    return b;
  }));
  $('offers').scrollTop = top;
}
$('shopBtn').onclick = () => openShop(G.bottleneck(S));
for (const b of /** @type {NodeListOf<HTMLElement>} */ ($('flow').querySelectorAll('button'))) b.onclick = () => openShop(b.dataset.tab || 'cavar');
$('sell').onclick = () => {
  sound.start();
  const v = G.sellCart(S, me()); // na visita é só a prévia: o valor certo chega em seguida
  if (!v) return;
  if (guest()) room.link?.send({ t: 'sell' });
  sound.coin(); toast(`+${money(v)}`, 0.8);
};

// ---------- dirigir ----------
const mine = () => S.units.find((u) => u.drive === me());
/** Índice da máquina que a visita quer dirigir (-1: nenhuma). */
let wish = -1;
/** @param {number} dir 1 próxima, -1 anterior, 0 começa pela mais forte */
function takeWheel(dir) {
  const list = S.units.filter((u) => u.k !== 'ajudante' && (!u.drive || u.drive === me()));
  if (!list.length) return;
  const strong = (/** @type {{ k: string }} */ u) => MACHINES.find((m) => m.id === u.k)?.rate || 0, now = mine();
  const u = dir && now ? list[(list.indexOf(now) + dir + list.length) % list.length] : list.reduce((a, b) => (strong(b) > strong(a) ? b : a));
  if (guest()) wish = S.units.indexOf(u);
  G.drive(S, me(), u);
  if (!dir) { scene.view.dist = Math.min(scene.view.dist, 110); toast('Segure o dedo aonde a máquina deve ir. Para os lados, ela vira.', 4); }
  panel(); layout();
}
function leaveWheel() { wish = -1; G.drive(S, me(), null); scene.home(); panel(); layout(); }
let near = true;
$('eye').onclick = () => { near = !near; $('eye').textContent = near ? '🎥' : '🦅'; };
$('driveBtn').onclick = () => { sound.start(); takeWheel(0); };
$('next').onclick = () => takeWheel(1); $('prev').onclick = () => takeWheel(-1); $('park').onclick = leaveWheel;

// ---------- cartões ----------
$('card').onclick = () => {
  const type = S.card?.type;
  if (guest()) room.link?.send({ t: 'card' });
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
    cheia: ['🌊 Cheia do rio!', `a água trouxe ${qty(c.got)} m³ de areia nova · ${left} s`],
    vento: ['🌪️ Tempestade de areia!', `o vento empurra as dunas e atrasa as máquinas · ${left} s`],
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
  const others = room.link || room.room;
  $('menuTitle').textContent = t ? '🏆 Você chupou tudo!' : 'Chupão de Areia';
  $('menuText').textContent = t
    ? `${S.place.end} Foram ${qty(S.T.total)} m³.\nTempo: ${clock(S.time)} · Faturamento: ${money(S.earned)} · Achados: ${S.finds.filter((f) => f.got).length} de ${S.finds.length}`
    : `${welcome ? welcome + '\n' : ''}${started ? `${S.place.emoji} ${S.place.name}: faltam ${qty(Math.min(S.left, S.T.total))} de ${qty(S.T.total)} m³ · jogando há ${clock(S.time)}${S.prestige ? ` · rodada ${S.prestige + 1} (+${S.prestige * 25}% no preço)` : ''}` : `${S.place.start}\nSão ${qty(S.T.total)} m³ de areia.`}`;
  welcome = '';
  $('play').textContent = t ? 'Cavar de novo aqui (+25% no preço)' : started ? 'Continuar' : 'Começar a cavar';
  $('again').hidden = !started || guest(); $('where').hidden = !!others; $('files').hidden = guest();
  /** @type {HTMLButtonElement} */ ($('play')).disabled = t && guest();
  if (guest()) $('play').textContent = t ? `Esperando ${room.name}…` : 'Jogar';
  drawPlaces(); roomView();
  $('again').textContent = t ? 'Ver o lago' : 'Começar de novo';
  $('album').replaceChildren(...S.finds.map((f) => {
    const d = document.createElement('div'), s = document.createElement('span');
    d.className = f.got ? '' : 'no'; s.textContent = S.place.finds[f.id].emoji;
    d.append(s, f.got ? S.place.finds[f.id].name : '???');
    return d;
  }));
  $('menu').hidden = false; $('menu').scrollTop = 0;
}
function drawPlaces() {
  $('places').replaceChildren(...PLACES.map((p) => {
    const b = document.createElement('button'), name = document.createElement('b'), desc = document.createElement('small'), state = document.createElement('em');
    const here = p.id === S.place.id, d = here ? null : stored(p.id), old = here ? S : d && Array.isArray(d.h) ? d : null, round = Math.floor(Number(old?.prestige)) || 0;
    const left = here ? S.left / S.T.total : Number(d?.left);
    name.textContent = `${p.emoji} ${p.name}`; desc.textContent = p.desc;
    state.textContent = !old || (here && !started) ? 'novo' : `${old.over ? '🏆 vazio' : left >= 0 ? `${Math.floor((1 - left) * 100)}% cavado` : 'em andamento'}${round ? ` · ⭐ ${round}` : ''}`;
    b.className = here ? 'sel' : ''; b.append(name, desc, state);
    b.onclick = () => { if (here) return; save(); leaveWheel(); openPlace(p.id); show(); openMenu(); };
    return b;
  }));
}
/** Mostra na tela o jogo que está em S. */
function show() { S.events.length = 0; scene.place(S.place.id); scene.home(); scene.land(S.T); shown = ''; panel(); layout(); }
/** @param {number} prestige */
function fresh(prestige) { S = G.newGame(seed(), prestige, S.place.id); started = true; openShop(null); show(); save(); if (room.link) greet(); }
$('more').onclick = openMenu;
$('play').onclick = () => { sound.start(); if (S.over && !guest()) fresh(S.prestige + 1); if (!started || S.time < 1) toast('Segure o dedo na areia para cavar.', 6); started = true; $('menu').hidden = true; };
$('again').onclick = () => { if (S.over) { $('menu').hidden = true; return; } if (confirm(`Apagar o progresso em ${S.place.name} e começar do zero?`)) { fresh(0); $('menu').hidden = true; } };
const imageName = () => { $('qual').textContent = `🖼️ Imagem: ${quality < 0 ? 'automática' : ['leve', 'média', 'completa'][quality]}`; };
$('qual').onclick = () => { quality = quality >= 2 ? -1 : quality + 1; scene.setQuality(quality); imageName(); try { localStorage.setItem('chupao-areia-imagem', String(quality)); } catch { /* sem espaço */ } };
imageName();
$('mute').onclick = () => { sound.start(); $('mute').textContent = sound.toggle() ? '🔊' : '🔇'; };
$('save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ jogo: SAVE, lugares: PLACES.map((p) => (p.id === S.place.id ? { ...G.pack(S), left: S.left / S.T.total, at: Date.now() } : stored(p.id))).filter(Boolean) })], { type: 'application/json' }));
  a.download = 'chupao-de-areia.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$('load').onclick = () => {
  const f = document.createElement('input');
  f.type = 'file'; f.accept = '.json,application/json';
  f.onchange = async () => {
    try {
      const d = JSON.parse(await /** @type {File} */ (f.files?.[0]).text()), list = (Array.isArray(d?.lugares) ? d.lugares.slice(0, 9) : [d]).map((/** @type {any} */ x) => ({ x, g: G.unpack(x) })).filter((/** @type {any} */ o) => o.g);
      if (!list.length) throw new Error('outro arquivo');
      if (!confirm('Trocar o progresso deste aparelho pelo do arquivo?')) return;
      for (const { x, g } of list) localStorage.setItem(keyOf(g.place.id), JSON.stringify({ ...G.pack(g), left: g.left / g.T.total, at: Number(x.at) || Date.now() }));
      const same = list.find((/** @type {any} */ o) => o.g.place.id === S.place.id) || list[0];
      openPlace(same.g.place.id); show(); openMenu();
      if (room.link) greet();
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
  $('sell').textContent = '🛒 Vender';
  { const small = document.createElement('small'); small.textContent = `${qty(Math.min(YARDS[S.yard].cart, stock))} m³`; $('sell').append(small); }
  const u = mine(), can = S.units.some((x) => x.k !== 'ajudante');
  $('driveBtn').hidden = !can || !!u;
  if ($('driver').hidden === !!u) { $('driver').hidden = !u; layout(); }
  if (u) {
    const m = MACHINES.find((x) => x.id === u.k), small = document.createElement('small');
    small.textContent = stock >= cap - 0.01 ? 'pátio cheio: venda areia!' : u.hold ? `no volante: rende ${G.DRIVE_BOOST.toLocaleString('pt-BR')}× mais` : 'segure o dedo aonde ela deve ir';
    $('driverName').replaceChildren(`${m?.emoji} ${m?.name}`, small);
  }
  const n = G.shop(S).filter((o) => !o.done && !o.lock && S.money >= o.price).length;
  $('badge').hidden = !n; $('badge').textContent = String(n);
  drawShop(); drawCard();
}
function layout() { scene.resize($('top').offsetHeight, $('shop').hidden ? $('bottom').offsetHeight : $('shop').offsetHeight); }
window.addEventListener('resize', layout);

// ---------- laço ----------
const surface = (/** @type {number} */ x, /** @type {number} */ z) => Math.max(S.T.level, S.T.h[cell(z) * N + cell(x)]);
const WHY = { cheio: 'Pátio cheio! Venda areia ou compre mais caminhões.', fundo: 'Aqui já acabou a areia. Tente outro ponto.', licenca: 'Aqui só dá para ir mais fundo com licença. Tire a licença ambiental (Loja → Extras).', mangote: 'Fundo demais para a pá: compre o mangote (Loja → Cavar).' };
let digging = false, last = 0, acc = 0, ui = 0, saveT = 0, tip = 0;
/** Avisa e toca o som do que aconteceu na simulação. @param {any[]} list */
function tell(list) {
  for (const e of list) {
    if (e.e === 'sale') sound.coin();
    if (e.e === 'buy') { sound.buy(); toast(e.id === 'licenca' ? 'Licença aprovada! Agora dá para cavar mais fundo.' : e.who !== me() && room.name ? `${room.name} comprou: ${e.name}` : `${e.name}: comprado!`); }
    if (e.e === 'slump') { sound.slump(e.v); scene.burst(e.x, surface(e.x, e.z), e.z, 8, 0xe8c98f); }
    if (e.e === 'find') { const f = S.place.finds[e.id]; sound.find(); scene.find(e.id, S); toast(`${f.emoji} Achou: ${f.name}! +${money(e.money)}`, 4); }
    if (e.e === 'obra') { sound.find(); toast(`🏗️ Obra entregue! +${money(e.money)}`, 3); }
    if (e.e === 'perdeu') toast('O prazo da obra acabou.', 3);
    if (e.e === 'end') { sound.end(); save(); openShop(null); scene.home(); setTimeout(openMenu, 3500); }
  }
}
function frame(/** @type {number} */ now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - (last || now)) / 1000);
  last = now;
  if (document.hidden) return;
  const menu = !$('menu').hidden;
  if (menu && !S.over && !room.link) { scene.draw(S, dt); return; } // sozinho, o menu pausa o jogo
  const f = fingers.size === 1 && !menu ? [...fingers.values()][0] : null, at = f && !f.pan && !S.over ? scene.pick(f.x, f.y, S.T) : null, u = mine(), tool = TOOLS[S.tool];
  let result = '';
  if (guest()) {
    glide(S, dt);
    S.cart = S.cart.map((c) => Math.max(0, c - dt));
    G.steer(S, 2, at);
    if ((room.t -= dt) <= 0) { room.t = INPUT_EVERY; room.link?.send(inputMsg(at, wish)); }
    if (at && !u) result = G.room(S) <= 0.01 ? 'cheio' : 'ok';
  } else {
    acc += dt;
    while (acc >= G.DT) {
      acc -= G.DT;
      if (u) G.steer(S, 1, at); else if (at) result = G.dig(S, at.x, at.z, G.DT);
      if (room.link) { if (S.units.some((x) => x.drive === 2)) G.steer(S, 2, room.finger); else if (room.finger) G.dig(S, room.finger.x, room.finger.z, G.DT); }
      G.step(S);
      scene.land(S.T);
    }
    const events = S.events.splice(0);
    tell(events);
    if (room.link && room.feed) {
      room.events.push(...events);
      if ((room.t -= dt) <= 0) { room.t = SNAP_EVERY; room.link.send(snapshot(S, room.feed, at, room.events.splice(0))); }
    }
  }
  if (result) {
    digging = result === 'ok';
    if (!digging && tip <= 0) { toast(WHY[/** @type {keyof typeof WHY} */ (result)]); tip = 2.5; }
  }
  if (!at || u) digging = !!u && u.busy && u.hold;
  if (digging && at && !u && Math.random() < dt * 20) scene.burst(at.x, surface(at.x, at.z), at.z, 2, tool.wet ? 0xbfe9f5 : 0xe8c07a);
  if (!S.over && !(menu && !room.link)) { if (digging && at && !u && Math.random() < dt * 14) scene.toss(at.x, at.z); if (room.finger && room.link && !S.units.some((x) => x.drive === (me() === 1 ? 2 : 1)) && G.room(S) > 0.01 && Math.random() < dt * 14) scene.toss(room.finger.x, room.finger.z); }
  scene.ride(u, near);
  if (u && (near || !fingers.size)) scene.follow(u, dt);
  sound.air(u && $('menu').hidden ? (u.busy ? 1 : Math.hypot(u.vx, u.vz) > 0.5 ? 0.6 : 0.25) : 0, u ? G.BODY[u.k].size : 1, !started || S.over ? 0 : S.rain > 0 ? 0.06 : 0.018);
  sound.dig(digging, u ? u.k.startsWith('chupao') : tool.wet);
  scene.brush(at ? { ...at, r: u ? 3 : tool.radius } : null, S.T);
  scene.brush(room.link && room.finger ? { ...room.finger, r: tool.radius } : null, S.T, 1);
  tip -= dt;
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true;
  if ((ui -= dt) <= 0) { ui = 0.2; panel(); }
  if ((saveT -= dt) <= 0) { saveT = 5; save(); }
  scene.draw(S, dt);
}

// ---------- sala ----------
const field = (/** @type {string} */ id) => /** @type {HTMLInputElement} */ ($(id));
try { field('myName').value = localStorage.getItem(`${SAVE}-nome`) || ''; } catch { /* sem nome salvo */ }
/** @param {string} text @param {boolean} [bad] */
function roomSay(text, bad = false) { $('roomStatus').hidden = !text; $('roomStatus').textContent = text; $('roomStatus').classList.toggle('bad', bad); }
function roomView() {
  $('roomForm').hidden = !!(room.link || room.room); $('roomLeave').hidden = !(room.link || room.room);
  $('roomCode').hidden = !room.room || !!room.link; $('roomCode').textContent = room.room?.code || '';
  for (const id of ['roomCreate', 'roomJoin']) /** @type {HTMLButtonElement} */ ($(id)).disabled = room.busy;
}
/** Manda o areal inteiro para quem entrou. */
function greet() { room.feed = newFeed(S); room.events.length = 0; room.finger = null; room.link?.send({ t: 'map', save: G.pack(S) }); }
function saveName() { const n = cleanName(field('myName').value); try { localStorage.setItem(`${SAVE}-nome`, n); } catch { /* sem espaço */ } return n; }
/** @param {string} why */
function onClose(why) {
  const wasGuest = guest(), saved = S.place.id;
  room.link = null; room.finger = null; room.feed = null;
  for (const u of S.units) if (u.drive === 2) { u.drive = 0; u.hold = false; }
  if (wasGuest) { wish = -1; scene.iam(1); let id = saved; try { id = placeOf(localStorage.getItem(`${SAVE}-lugar`)).id; } catch { /* sem acesso */ } openShop(null); openPlace(id); show(); openMenu(); }
  roomSay(room.room ? `${why} A sala continua aberta.` : why, true); toast(why, 4); roomView();
}
async function createRoom() {
  const name = saveName(), senha = field('roomPass').value.trim();
  room.busy = true; roomSay('Criando a sala…'); roomView();
  try {
    room.room = await hostRoom({
      senha, prefix: PREFIX, onError: (why) => roomSay(why, true),
      onGuest: (link, hello) => {
        room.link = link; room.name = cleanName(hello.name); started = true;
        link.send({ t: 'welcome', name }); greet();
        roomSay(`🟢 ${room.name} está cavando com você.`); toast(`${room.name} entrou na sala!`, 4); $('menu').hidden = !S.over;
        return { onMessage: (m) => { const r = obey(S, m); if (r) room.finger = r.finger; }, onClose };
      },
    });
    room.host = true;
    roomSay(`Passe este código para a outra pessoa${senha ? ` e a senha: ${senha}` : ' (sala sem senha)'}. Pode ir jogando enquanto espera.`);
  } catch { roomSay('Não deu para criar a sala. Confira a internet.', true); }
  room.busy = false; openMenu();
}
async function enterRoom() {
  const name = saveName(), code = field('roomJoinCode').value.replace(/\D/g, '');
  if (code.length !== 4) { roomSay('O código tem 4 números.', true); return; }
  save(); room.busy = true; roomSay('Entrando na sala…'); roomView();
  let ready = false;
  /** @type {any} */ let first = null;
  const open = (/** @type {any} */ m) => {
    const got = G.unpack(m.save);
    if (!got) { roomSay('Versões diferentes do jogo: atualizem a página nos dois aparelhos.', true); return; }
    leaveWheel(); S = got; wish = -1; scene.iam(2); show(); $('menu').hidden = !S.over;
    roomSay(`🟢 Você está no areal de ${room.name}. O progresso fica no aparelho de ${room.name}.`); roomView();
    toast(`Você entrou no jogo de ${room.name}!`, 4);
  };
  try {
    room.host = false;
    room.link = await joinRoom(code, { name, senha: field('roomPass').value.trim() }, {
      onMessage: (m) => {
        if (m?.t === 'welcome') room.name = cleanName(m.name);
        else if (m?.t === 'map') { if (ready) open(m); else first = m; } else if (m?.t === 'snap' && ready) { room.finger = apply(S, m); scene.land(S.T); tell(S.events.splice(0)); }
      },
      onClose,
    }, PREFIX);
    ready = true;
    if (first) open(first);
  } catch (e) { roomSay(/** @type {Error} */ (e).message, true); }
  room.busy = false; roomView();
}
$('roomOpen').onclick = () => { $('roomFields').hidden = !$('roomFields').hidden; };
$('roomCreate').onclick = createRoom; $('roomJoin').onclick = enterRoom;
$('roomLeave').onclick = () => { const link = room.link; room.room?.close(); room.room = null; if (link) { link.close(); onClose('Você saiu da sala.'); } else roomSay(''); room.host = false; openMenu(); };

show(); openMenu();
requestAnimationFrame(frame);
if (['localhost', '127.0.0.1'].includes(location.hostname)) /** @type {any} */ (window).__c = { get S() { return S; }, G, scene, drive: takeWheel };
