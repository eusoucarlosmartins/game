// sim.js — regras do jogo, sem tela: cavar → peneirar → pátio → caminhões.
import { makeTerrain, take, relax, remaining, findSpot, pond, wind, silt, rng, cell, pos, N, CELL, RADIUS } from './terrain.js';
import { TOOLS, SIEVES, YARDS, MACHINES, TRUCKS, PERKS, CART_WAIT, machinesFor } from './items.js';
import { placeOf } from './places.js';

export const DT = 0.1;
/** Segundos para encher a caçamba. */
const LOAD = 1.2;
/** @type {Record<string, { size: number, room: number, reach: number, speed: number, cycle: number }>} */
export const BODY = { // size: tamanho; room: raio que ninguém mais ocupa; reach: até onde cava
  ajudante: { size: 1.2, room: 1.4, reach: 5, speed: 3.4, cycle: 1.2 }, retro: { size: 3, room: 4.6, reach: 8, speed: 5, cycle: 2.4 }, escavadeira: { size: 4, room: 6.4, reach: 11, speed: 4, cycle: 3 },
  chupao6: { size: 4, room: 6.6, reach: 2, speed: 4, cycle: 0 }, chupao12: { size: 5.5, room: 9.6, reach: 2.5, speed: 3.4, cycle: 0 }, chupaorei: { size: 8, room: 13.6, reach: 3, speed: 3, cycle: 0 },
  carregadeira: { size: 3.5, room: 5.2, reach: 7, speed: 5.5, cycle: 2.6 }, dragline: { size: 5.5, room: 9, reach: 16, speed: 3, cycle: 3.4 }, roda: { size: 8, room: 15, reach: 19, speed: 2.4, cycle: 0.6 },
};
/** @typedef {{ k: string, x: number, z: number, tx: number, tz: number, vx: number, vz: number, wait: number, busy: boolean, cycle: number, stall: number, tow: number, drive: number, hold: boolean, px?: number, pz?: number }} Unit
 * px, pz: posto de trabalho, no pé do monte, onde a máquina de terra fica parada;
 * cycle: 0 a 1, movimento do balde; stall: segundos sem conseguir andar; tow: sendo levada pelo guincho;
 * drive: quem dirige (0 ninguém, 1 dono da sala, 2 visita); hold: o dedo está mandando agora */
/** @typedef {{ k: string, st: 'wait' | 'load' | 'go', t: number, load: number, value: number, stuck: number }} Haul */
/** @typedef {{ type: 'obra' | 'chuva' | 'cheia' | 'vento' | 'capivara' | 'atolou', left: number, need: number, got: number, bonus: number, on: boolean }} Card */
/** @typedef {ReturnType<typeof newGame>} Game */

/** Esteira principal: entra no areal pelo sul, em x = 0, e termina em cima do monte sujo. */
export const BELT = { speed: 15, exit: RADIUS + 3, pile: { x: -17, z: RADIUS + 11 } };
const BIN = 0.25, BINS = 72; // a areia viaja em lotes de 0,25 s
/** Segundos do ponto da cava até o monte. @param {number} x @param {number} z */
export const travel = (x, z) => Math.min(16, (Math.abs(x) + Math.max(0, BELT.exit - z) + Math.hypot(BELT.pile.x, BELT.pile.z - BELT.exit)) / BELT.speed);

/** Quem dirige rende mais que a máquina sozinha. */
export const DRIVE_BOOST = 2.5;

/** @param {number} [seed] @param {number} [prestige] @param {string} [where] */
export function newGame(seed = 1, prestige = 0, where = 'areal') {
  const place = placeOf(where), T = makeTerrain(seed, place), r = rng(seed + 99);
  return {
    seed, prestige, place, floods: 0, T, left: T.total, money: 0, earned: 0, time: 0, over: false,
    belt: 0, bin: 0, bins: new Float64Array(BINS), // areia viajando na esteira ou no tubo
    raw: 0, clean: 0, tool: 0, sieve: 0, yard: 0, cart: [0, 0, 0], sold: 0,
    /** @type {Record<string, number>} */ own: {},
    /** @type {Unit[]} */ units: [],
    /** @type {Haul[]} */ hauls: [],
    finds: place.finds.map((_, id) => { const a = r() * 6.28, d = 10 + r() * 56; const x = Math.cos(a) * d, z = Math.sin(a) * d; return { id, x, z, y: Math.min(8 - (id / place.finds.length) * 17 + r() * 2, T.h[cell(z) * N + cell(x)] - 1.2), got: false }; }),
    /** @type {Card | null} */ card: null, nextCard: 100, water: 0, boost: 0, rain: 0, rumble: 0,
    rate: { dig: 0, wash: 0, sell: 0, money: 0 }, // médias por segundo, para o painel
    /** @type {{ e: string, [k: string]: any }[]} */ events: [],
    rand: rng(seed * 7 + 5),
  };
}

const lvl = (/** @type {Game} */ S, /** @type {string} */ id) => S.own[id] || 0;
export const count = lvl;
export const capacity = (/** @type {Game} */ S) => YARDS[S.yard].cap;
export const room = (/** @type {Game} */ S) => Math.max(0, capacity(S) - S.raw - S.clean - S.belt);
export const wash = (/** @type {Game} */ S) => SIEVES[S.sieve].rate;
/** Multiplicador do preço da areia. @param {Game} S */
export const priceMult = (S) => (1 + 0.06 * lvl(S, 'freguesia')) * (1 + 0.03 * lvl(S, 'mudas')) * (1 + 0.25 * S.prestige);
export const speed = (/** @type {Game} */ S) => 1 + 0.15 * lvl(S, 'estrada');
/** Até onde se cava sem mangote: acima da água, ou um pouco dentro dela com licença. @param {Game} S */
const dryLow = (S) => (S.place.id === 'deserto' ? (lvl(S, 'licenca') ? -99 : 0.3) : S.place.level + (lvl(S, 'licenca') ? -2 : 0.3));
/** Onde a ferramenta da mão alcança. @param {Game} S */
export const handLow = (S) => (TOOLS[S.tool].wet && lvl(S, 'licenca') ? -99 : dryLow(S));
/** R$ por m³ de areia suja e lavada, sem os bônus. @param {Game} S */
export const prices = (S) => ({ raw: S.place.raw, clean: SIEVES[S.sieve].value * (S.sieve ? S.place.value : 1) });

/** m³/s da sua ferramenta. @param {Game} S */
export const toolRate = (S) => TOOLS[S.tool].rate * (1 + 0.25 * lvl(S, 'cafe')) * (S.boost > 0 ? 2 : 1);
/** m³/s de uma máquina. @param {Game} S @param {import('./items.js').Machine} m */
export function machineRate(S, m) {
  const up = m.id === 'ajudante' ? 1 + 0.25 * lvl(S, 'cafe') : 1 + 0.15 * lvl(S, 'motor');
  return m.rate * up * (S.boost > 0 ? 2 : 1) * (S.rain > 0 ? (m.kind === 'dry' ? 0.6 : 1.3) : 1);
}
/** m³/s que as máquinas, a peneira e os caminhões aguentam. @param {Game} S */
export function limits(S) {
  let dig = 0, haul = 0;
  for (const m of MACHINES) dig += lvl(S, m.id) * machineRate(S, m);
  for (const t of TRUCKS) haul += (lvl(S, t.id) * t.cap) / (t.trip / speed(S) + LOAD);
  return { dig, wash: wash(S), haul };
}
/** Onde está o gargalo, para mostrar ao jogador. @param {Game} S @returns {'cavar' | 'peneira' | 'caminhao'} */
export function bottleneck(S) {
  const full = (S.raw + S.clean) / capacity(S);
  if (full < 0.45) return S.raw > S.clean && S.raw > capacity(S) * 0.25 ? 'peneira' : 'cavar';
  return S.raw > S.clean * 1.5 && wash(S) < limits(S).haul ? 'peneira' : 'caminhao';
}

/** Segurar o dedo na areia. @param {Game} S @param {number} x @param {number} z @param {number} dt */
export function dig(S, x, z, dt) {
  const t = TOOLS[S.tool], space = room(S);
  if (space <= 0.001) return 'cheio';
  const licensed = lvl(S, 'licenca'), low = handLow(S);
  const got = take(S.T, x, z, t.radius, Math.min(space, toolRate(S) * dt), low, t.wet ? 'suga' : 'raspa');
  drop(S, got, x, z);
  load(S, got, x, z);
  if (got > 0) return 'ok';
  const k = cell(z) * N + cell(x);
  const more = S.T.h[k] - S.T.floor[k] > 0.05;
  return !more ? 'fundo' : licensed ? 'mangote' : 'licenca';
}

/** Tira do pátio: primeiro a areia lavada. @param {Game} S @param {number} cap */
function loadUp(S, cap) {
  const c = Math.min(cap, S.clean), r = Math.min(cap - c, S.raw);
  S.clean -= c; S.raw -= r;
  return { load: c + r, value: (c * prices(S).clean + r * prices(S).raw) * priceMult(S) };
}
/** @param {Game} S @param {number} load @param {number} value */
function sell(S, load, value) {
  S.money += value; S.earned += value; S.sold += load;
  S.rate.sell += load * 0.2; S.rate.money += value * 0.2;
  if (S.card?.type === 'obra' && S.card.on) {
    S.card.got += load;
    if (S.card.got >= S.card.need) { S.money += S.card.bonus; S.earned += S.card.bonus; S.events.push({ e: 'obra', money: S.card.bonus }); S.card = null; }
  }
}
/** Vender na hora, sem caminhão. @param {Game} S @param {number} [who] */
export function sellCart(S, who = 1) {
  if (S.cart[who] > 0 || S.raw + S.clean < 0.05) return 0;
  const { load, value } = loadUp(S, YARDS[S.yard].cart);
  S.cart[who] = CART_WAIT;
  sell(S, load, value);
  return value;
}

// ---------- loja ----------
/** @typedef {{ id: string, tab: string, name: string, emoji: string, desc: string, price: number, own: string, done: boolean, lock: string }} Offer */
/** @param {Game} S @returns {Offer[]} */
export function shop(S) {
  /** @type {Offer[]} */
  const out = [];
  const tier = (/** @type {string} */ id, /** @type {string} */ tab, /** @type {any[]} */ list, /** @type {number} */ at, /** @type {(x: any) => string} */ desc, /** @type {string} */ emoji) => {
    const n = list[at + 1];
    out.push({ id, tab, name: n ? n.name : list[at].name, emoji: (n || list[at]).emoji || emoji, desc: desc(n || list[at]), price: n ? n.price : 0, own: `${at}/${list.length - 1}`, done: !n, lock: n?.wet && !lvl(S, 'licenca') ? 'Precisa da licença ambiental (aba Melhorias).' : '' });
  };
  const num = (/** @type {number} */ x) => x.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const each = (/** @type {string} */ tab, /** @type {any} */ m, /** @type {string} */ desc) => {
    const n = lvl(S, m.id);
    out.push({ id: m.id, tab, name: m.name, emoji: m.emoji, desc, price: Math.round((m.price * m.grow ** n) / 5) * 5, own: `${n}/${m.max}`, done: n >= m.max, lock: m.licence && !lvl(S, 'licenca') ? 'Precisa da licença ambiental (aba Melhorias).' : '' });
  };
  tier('tool', 'cavar', TOOLS, S.tool, (t) => `na sua mão: ${num(t.rate)} m³ por segundo${t.wet ? ', até dentro d\'água' : ''}`, '');
  for (const m of machinesFor(S.place.id)) each('cavar', m, `${m.desc} · ${num(m.rate)} m³/s`);
  tier('sieve', 'peneira', SIEVES, S.sieve, (t) => `${t.desc} · lava ${num(t.rate)} m³/s e vende a R$ ${num(Math.round(t.value * S.place.value))}/m³`, '');
  tier('yard', 'peneira', YARDS, S.yard, (t) => `guarda ${num(t.cap)} m³ · você vende ${num(t.cart)} m³ por toque`, '🏔️');
  for (const t of TRUCKS) each('caminhao', t, `${t.desc} · ida e volta em ${t.trip} s`);
  for (const p of PERKS) each('melhorias', p, p.id === 'licenca' ? S.place.licence : p.desc);
  return out;
}
/** @param {Game} S @param {string} id @param {number} [who] */
export function buy(S, id, who = 1) {
  const o = shop(S).find((x) => x.id === id);
  if (!o || o.done || o.lock || S.money < o.price) return false;
  S.money -= o.price;
  if (id === 'tool') S.tool++;
  else if (id === 'sieve') S.sieve++;
  else if (id === 'yard') S.yard++;
  else { S.own[id] = lvl(S, id) + 1; crew(S); }
  S.events.push({ e: 'buy', id, name: o.name, who });
  return true;
}
/** Balsa nova já entra num lugar livre; máquina de terra chega pela lateral. @param {Game} S @param {import('./items.js').Machine} m */
function start(S, m) {
  const p = parking(S.units.length), spot = m.kind === 'wet' ? berth(S, /** @type {Unit} */ ({ k: m.id, x: 0, z: 10 })) : null, { x, z } = spot || p;
  return { x, z, tx: x, tz: z, px: spot ? x : undefined, pz: spot ? z : undefined };
}
/** Deixa máquinas e caminhões em campo iguais ao que foi comprado. @param {Game} S */
export function crew(S) {
  S.water = pond(S.T);
  for (const m of MACHINES) for (let n = S.units.filter((u) => u.k === m.id).length; n < lvl(S, m.id); n++) S.units.push({ k: m.id, ...start(S, m), vx: 0, vz: 0, wait: 0, busy: false, cycle: S.rand(), stall: 0, tow: 0, drive: 0, hold: false });
  for (const t of TRUCKS) for (let n = S.hauls.filter((u) => u.k === t.id).length; n < lvl(S, t.id); n++) S.hauls.push({ k: t.id, st: 'wait', t: 0, load: 0, value: 0, stuck: 0 });
}

// ---------- passagem do tempo ----------
/** @param {Game} S @param {number} [dt] */
export function step(S, dt = DT) {
  if (S.over) return;
  S.time += dt;
  S.cart = S.cart.map((c) => Math.max(0, c - dt)); S.boost = Math.max(0, S.boost - dt); S.rain = Math.max(0, S.rain - dt);
  const fade = Math.exp(-dt * 0.2);
  for (const k of /** @type {const} */ (['dig', 'wash', 'sell', 'money'])) S.rate[k] *= fade;

  S.water = pond(S.T); // m² de lagoa
  for (const u of S.units) work(S, u, dt);
  arrive(S);
  spread(S, dt);
  // a areia escorrega no próprio ritmo, mesmo quando o tempo passa em saltos
  S.rumble = Math.max(0, S.rumble - dt);
  for (let n = Math.min(5, Math.max(1, Math.round(dt / DT))); n > 0; n--) {
    const slip = relax(S.T);
    if (slip.v > 2.2 && S.rumble <= 0 && S.time > 1) { S.rumble = 1.2; S.events.push({ e: 'slump', x: pos(slip.k % N), z: pos(Math.floor(slip.k / N)), v: slip.v }); }
  }
  if (S.rain > 0 && S.place.weather === 'vento') wind(S.T, dt);
  // o lençol freático repõe a água da cava; a chuva sobe um pouco o nível e a maré vai e vem
  const rest = S.place.level + (S.rain > 0 ? 0.35 : 0) + S.place.tide * Math.sin(S.time * 0.07);
  S.T.level += (rest - S.T.level) * Math.min(1, dt * 0.25);

  // peneira
  const w = Math.min(S.raw, wash(S) * dt);
  S.raw -= w; S.clean += w; S.rate.wash += w * 0.2;

  // caminhões: carregam cheios, ou com o que tiver depois de esperar um pouco
  for (const h of S.hauls) {
    const t = /** @type {import('./items.js').Truck} */ (TRUCKS.find((x) => x.id === h.k));
    if (h.stuck > 0) { h.stuck -= dt; continue; }
    if (h.st === 'wait') {
      h.t += dt;
      const stock = S.raw + S.clean;
      if (stock >= t.cap || (h.t > 4 && stock > t.cap * 0.25)) { Object.assign(h, loadUp(S, t.cap)); h.st = 'load'; h.t = 0; }
    } else if (h.st === 'load') {
      if ((h.t += dt / LOAD) >= 1) { h.st = 'go'; h.t = 0; }
    } else {
      const before = h.t;
      h.t += (dt * speed(S)) / t.trip;
      if (before < 0.5 && h.t >= 0.5) { sell(S, h.load, h.value); S.events.push({ e: 'sale', money: h.value }); h.load = 0; }
      if (h.t >= 1) { h.st = 'wait'; h.t = 0; }
    }
  }

  unearth(S);
  events(S, dt);
  S.left = remaining(S.T);
  if (S.left < S.T.total * 0.0008) {
    for (const k of S.T.inside) S.T.h[k] = S.T.floor[k];
    S.raw += S.belt; S.belt = 0; S.bins.fill(0);
    const { value, load } = loadUp(S, Infinity);
    sell(S, load, value);
    S.left = 0; S.over = true; S.card = null; S.T.level = Math.max(0, S.place.level); // no deserto, nasce o oásis
    unearth(S); // o que restava no fundo aparece
    S.events.push({ e: 'end' });
  }
}

/** Achados que a areia já não cobre. @param {Game} S */
function unearth(S) {
  for (const f of S.finds) {
    if (f.got) continue;
    const i = cell(f.x), j = cell(f.z);
    if (S.T.h[j * N + i] > Math.max(f.y, S.T.floor[j * N + i] + 0.3)) continue;
    f.got = true;
    const money = Math.round(Math.max(40, S.rate.money * 25));
    S.money += money; S.earned += money;
    S.events.push({ e: 'find', id: f.id, money });
  }
}

/** Põe areia na esteira (ou no tubo): ela chega ao monte depois da viagem. @param {Game} S @param {number} v @param {number} x @param {number} z */
function load(S, v, x, z) {
  if (v <= 0) return;
  S.belt += v; S.bins[(Math.floor((S.time + travel(x, z)) / BIN) + 1) % BINS] += v; S.rate.dig += v * 0.2;
}
/** O que terminou a viagem cai no monte. @param {Game} S */
function arrive(S) {
  const now = Math.floor(S.time / BIN);
  if (now - S.bin > BINS) S.bin = now - BINS;
  while (S.bin < now) { const i = ++S.bin % BINS, v = S.bins[i]; S.bins[i] = 0; S.raw += v; S.belt = Math.max(0, S.belt - v); }
}

/** Areia que saiu de baixo d'água deixa o lugar para a água: o nível baixa. @param {Game} S @param {number} v @param {number} x @param {number} z */
function drop(S, v, x, z) {
  const T = S.T;
  if (v <= 0 || T.h[cell(z) * N + cell(x)] > T.level) return;
  T.level = Math.max(S.place.level - S.place.tide - 0.9, T.level - v / Math.max(200, S.water));
}

/** A máquina pode ficar aqui? Balsa precisa de calado; o resto precisa de chão. @param {Game} S @param {boolean} wet @param {number} x @param {number} z */
function fits(S, wet, x, z) {
  if (Math.hypot(x, z) > RADIUS - (wet ? 2 : -16)) return false;
  const h = S.T.h[cell(z) * N + cell(x)];
  return wet ? h < S.T.level - 0.5 : h > S.T.level - 0.6;
}

const isWet = (/** @type {Unit} */ u) => u.k.startsWith('chupao');
/** Distância de um ponto a um trecho de esteira ou tubo. */
function toLine(/** @type {number} */ px, /** @type {number} */ pz, /** @type {number} */ ax, /** @type {number} */ az, /** @type {number} */ bx, /** @type {number} */ bz) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
/** Onde termina a linha da máquina: a esteira vai ao meio; o tubo da balsa, à margem mais próxima. @param {boolean} wet @param {number} x @param {number} z */
const lineEnd = (wet, x, z) => { if (!wet) return { x: 0, z }; const k = (RADIUS + 2) / (Math.hypot(x, z) || 1); return { x: x * k, z: z * k }; };
/** Até onde a esteira principal entra no areal agora. @param {Game} S @param {Unit} u */
const trunkTail = (S, u) => S.units.reduce((m, o) => (o !== u && !isWet(o) && o.px !== undefined && Math.hypot(o.px, o.pz || 0) < RADIUS ? Math.min(m, (o.pz || 0) - 3) : m), RADIUS);
/**
 * O lugar está livre? Conta o espaço de cada máquina, onde ela está e para onde vai,
 * e as esteiras e tubos: ninguém trabalha em cima da linha do outro.
 * @param {Game} S @param {Unit} u @param {number} x @param {number} z
 */
function vacant(S, u, x, z) {
  const R = BODY[u.k].room, wet = isWet(u), e = lineEnd(wet, x, z);
  if (wet && Math.abs(x) < R + 2 && z + R > trunkTail(S, u)) return false;
  for (const o of S.units) {
    if (o === u) continue;
    const Q = BODY[o.k].room, gap = R + Q + 1;
    if (Math.hypot(o.x - x, o.z - z) < gap) return false;
    if (o.px === undefined || o.pz === undefined) continue;
    if (Math.hypot(o.px - x, o.pz - z) < gap) return false;
    if (Math.hypot(o.px, o.pz) > RADIUS) continue; // estacionada: sem linha
    const f = lineEnd(isWet(o), o.px, o.pz);
    if (toLine(x, z, o.px, o.pz, f.x, f.z) < R + 1 || toLine(o.px, o.pz, x, z, e.x, e.z) < Q + 1) return false;
    if (isWet(o) !== wet) for (let i = 1; i < 8; i++) if (toLine(x + (e.x - x) * i / 8, z + (e.z - z) * i / 8, o.px, o.pz, f.x, f.z) < 2) return false;
  }
  return true;
}
/** Dá para andar para cá sem bater em ninguém? @param {Game} S @param {Unit} u @param {number} x @param {number} z */
function open(S, u, x, z) {
  for (const o of S.units) {
    if (o === u) continue;
    const d = Math.hypot(o.x - x, o.z - z);
    if (d < BODY[u.k].room + BODY[o.k].room && d < Math.hypot(o.x - u.x, o.z - u.z)) return false;
  }
  return true;
}
/** Vaga fora do areal, dos dois lados. @param {number} i */
export function parking(i) {
  const a = (i % 2 ? 0 : Math.PI) + (Math.floor(i / 2) - 4) * 0.17 * (i % 2 ? 1 : -1);
  return { x: Math.cos(a) * (RADIUS + 11), z: Math.sin(a) * (RADIUS + 11) };
}
/** Lugar bom para a balsa: livre, perto de onde ela já está. @param {Game} S @param {Unit} u */
function berth(S, u) {
  let best = null, top = -Infinity;
  const T = S.T, pool = S.water >= 60;
  for (let n = 0; n < 120; n++) {
    const k = T.inside[Math.floor(S.rand() * T.inside.length)], free = T.h[k] - T.floor[k];
    if (free < 0.15 || (pool && T.h[k] > T.level - 0.7)) continue;
    const x = pos(k % N), z = pos(Math.floor(k / N));
    // sem lagoa ainda: abre onde a cava é funda e tem pouca areia por cima
    const v = (pool ? Math.min(8, free) * 2 : -T.floor[k] - Math.max(0, T.h[k]) * 1.4) - Math.hypot(x - u.x, z - u.z) * 0.12 - Math.max(0, z - 10) * 0.25;
    if (v > top && vacant(S, u, x, z)) { top = v; best = { x, z }; }
  }
  return best;
}
/**
 * Posto da máquina de terra: chão firme e mais baixo, com o barranco na frente, perto de onde
 * ela já está. Assim a frente de trabalho avança aos poucos, em vez de rodar pelo areal.
 * @param {Game} S @param {Unit} u @param {number} low
 */
function post(S, u, low) {
  const T = S.T, B = BODY[u.k], hand = u.k === 'ajudante', out = B.reach * 0.7;
  let best = null, top = -Infinity;
  for (let n = 0; n < 150; n++) {
    let k;
    if (n < 90) { const a = S.rand() * 6.283, r = 3 + S.rand() * (n < 50 ? 22 : 48); const x = u.x + Math.cos(a) * r, z = u.z + Math.sin(a) * r; if (Math.hypot(x, z) > RADIUS) continue; k = cell(z) * N + cell(x); } else k = T.inside[Math.floor(S.rand() * T.inside.length)];
    const free = T.h[k] - Math.max(T.floor[k], low);
    if (free < 0.12) continue;
    const x = pos(k % N), z = pos(Math.floor(k / N));
    for (let d = 0; d < 8; d++) {
      const px = x + Math.cos(d * 0.785) * out, pz = z + Math.sin(d * 0.785) * out;
      if (Math.abs(px) < B.room + 1.4 || Math.hypot(px, pz) > RADIUS + 1 || T.h[cell(pz) * N + cell(px)] < T.level + 0.1) continue; // o meio é da esteira
      const face = T.h[k] - T.h[cell(pz) * N + cell(px)];
      let v = Math.min(5, face) * 1.3 + Math.min(5, free) - Math.hypot(px - u.x, pz - u.z) * 0.16 - Math.abs(px) * (hand ? 0.5 : 0.06) + (pz > z ? 0.8 : 0);
      if (face < -0.6) v -= 7; // nunca em cima do monte, se houver outro jeito
      if (v <= top) continue;
      if (!vacant(S, u, px, pz)) continue;
      top = v; best = { px, pz, x, z };
    }
  }
  return best;
}
/** Próximo balde: o ponto mais alto da frente que o braço alcança. @param {Game} S @param {Unit} u @param {number} low */
function face(S, u, low) {
  const T = S.T, B = BODY[u.k], r = Math.ceil(B.reach / CELL), ci = cell(u.x), cj = cell(u.z), hx = u.tx - u.x, hz = u.tz - u.z, hl = Math.hypot(hx, hz) || 1;
  let best = -1, top = -Infinity;
  for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(N - 1, ci + r); i++) {
    const k = j * N + i, dx = pos(i) - u.x, dz = pos(j) - u.z, d = Math.hypot(dx, dz);
    if (d > B.reach || d < B.size * 0.7 || (dx * hx + dz * hz) / (d * hl || 1) < 0.2) continue;
    const free = T.h[k] - Math.max(T.floor[k], low);
    if (free < 0.1) continue;
    const v = T.h[k] + Math.min(1, free) - Math.hypot(pos(i) - u.tx, pos(j) - u.tz) * 0.12;
    if (v > top) { top = v; best = k; }
  }
  if (best < 0) return false;
  u.tx = pos(best % N); u.tz = pos(Math.floor(best / N));
  return true;
}

/** Uma máquina: vai ao posto (com inércia, sem atravessar água nem subir barranco) e tira areia. @param {Game} S @param {Unit} u @param {number} dt */
function work(S, u, dt) {
  const m = /** @type {import('./items.js').Machine} */ (MACHINES.find((x) => x.id === u.k)), B = BODY[u.k], T = S.T;
  const wet = m.kind === 'wet', licensed = !!lvl(S, 'licenca');
  let low = wet ? -99 : dryLow(S);
  u.busy = false;
  const led = u.drive > 0, held = led && u.hold;
  if (led) { u.wait = 0; u.px = u.pz = undefined; } // com motorista, quem escolhe o lugar é ele
  else if (wet) {
    if ((u.wait -= dt) <= 0) { const spot = berth(S, u); if (spot) { u.px = u.tx = spot.x; u.pz = u.tz = spot.z; } else if (u.px === undefined) { u.px = u.tx = u.x; u.pz = u.tz = u.z; } u.wait = spot ? 60 + S.rand() * 30 : 6; }
  } else {
    u.wait -= dt;
    const y = T.h[cell(u.z) * N + cell(u.x)];
    if (u.px !== undefined && y < T.level - 0.8 && Math.hypot(u.px - u.x, (u.pz ?? u.z) - u.z) < 2 && Math.hypot(u.x, u.z) < RADIUS) { u.px = undefined; u.wait = Math.min(u.wait, 0); } // a água chegou: sai
    if (u.px !== undefined && Math.hypot(u.px, u.pz ?? 0) > RADIUS + 5 && u.wait <= 0) u.px = undefined; // estacionada: procura serviço de novo
    if (u.px === undefined && u.wait <= 0) {
      // acabou o seco: as máquinas de terra passam a puxar da margem
      const p = post(S, u, low) || (licensed ? post(S, u, T.level - 3) : null);
      if (p) { u.px = p.px; u.pz = p.pz; u.tx = p.x; u.tz = p.z; u.wait = 0; } else { const v = parking(S.units.indexOf(u)); u.px = v.x; u.pz = v.z; u.wait = 12; } // sem serviço: estaciona
    }
  }
  const here = cell(u.z) * N + cell(u.x), gx = !wet && !led ? u.px ?? u.x : u.tx, gz = !wet && !led ? u.pz ?? u.z : u.tz;
  // balsa encalhada na beira suga a areia de baixo dela até flutuar; no alto da duna, só de guincho
  const dryBoat = wet && S.water >= 60 && !fits(S, true, u.x, u.z);
  if (dryBoat && T.h[here] > T.level + 2) u.tow = Math.max(u.tow, 0.5);
  const aground = dryBoat && T.h[here] <= T.level + 2 && T.h[here] - T.floor[here] > 0.1;
  const dx = gx - u.x, dz = gz - u.z, d = Math.hypot(dx, dz), near = aground || d <= (wet || led ? B.reach : 0.9);
  // anda: a velocidade muda aos poucos (balsa desliza, trator responde mais rápido)
  const goal = near ? 0 : Math.min(B.speed * (held ? 1.8 : 1), d), grip = Math.min(1, dt * (wet ? 1.1 : 3));
  u.vx += ((dx / (d || 1)) * goal - u.vx) * grip; u.vz += ((dz / (d || 1)) * goal - u.vz) * grip;
  const free = u.tow > 0 || (wet && S.water < 60);
  let moved = near;
  if (!near) for (const steep of !wet && !led ? [true, false] : [false]) { // primeiro procura caminho sem barranco
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
      if (turn && led && wet && open(S, u, u.x + u.vx * dt, u.z + u.vz * dt)) break; // no barranco ela não desvia: come o caminho // contorna o obstáculo
      const c = Math.cos(turn), s = Math.sin(turn), ax = u.vx * c - u.vz * s, az = u.vx * s + u.vz * c, x = u.x + ax * dt, z = u.z + az * dt;
      if (!open(S, u, x, z) || (!free && !fits(S, wet, x, z) && !(!wet && T.h[cell(z) * N + cell(x)] > T.h[here]))) continue;
      if (steep && u.tow <= 0) { const l = Math.hypot(ax, az) || 1, a = T.h[cell(u.z + (az / l) * 4) * N + cell(u.x + (ax / l) * 4)] - T.h[here]; if (a > 2.2) continue; }
      u.x = x; u.z = z; moved = true;
      if (turn) u.stall += dt * 0.5; // dando a volta: se não chegar, vem o guincho
      break;
    }
    if (moved) break;
  }
  if (!moved || near) { u.vx *= 0.5; u.vz *= 0.5; }
  u.tow = Math.max(0, u.tow - dt);
  u.stall = near ? 0 : moved ? u.stall : u.stall + dt;
  if (led) u.stall = 0;
  if (u.stall > 6) { u.stall = 0; u.px = undefined; u.wait = 0; u.tow = 12; }
  if (near) u.tow = 0;

  // tira areia: o chupão suga embaixo de si, sem parar; o balde sai cheio a cada ciclo
  const rate = machineRate(S, m) * (held ? DRIVE_BOOST : 1);
  if (wet) {
    // com motorista, o chupão come o barranco que está na frente e abre caminho
    const nose = held && !moved ? m.radius * 0.7 / (d || 1) : 0;
    if (!near && moved && !fits(S, true, u.x, u.z) && S.water >= 60) return; // no guincho não suga
    const got = take(T, u.x + dx * nose, u.z + dz * nose, m.radius, Math.min(room(S), rate * dt), -99, 'suga');
    drop(S, got, u.x, u.z);
    u.busy = got > rate * dt * 0.2;
    if (got < rate * dt * 0.3 && room(S) > 0 && near) u.wait = Math.min(u.wait, 0.4);
    load(S, got, u.x, u.z);
    return;
  }
  if (!near || room(S) <= 0 || Math.hypot(u.x, u.z) > RADIUS + 5.5) return;
  if (!led && u.wait <= 0 && u.cycle < dt / B.cycle * 1.5 && !face(S, u, low)) {
    low = licensed ? T.level - 3 : low;
    if (!face(S, u, low)) { u.px = undefined; return; } // acabou a areia deste posto: avança
  }
  u.busy = true;
  u.cycle += dt / B.cycle;
  if (u.cycle < 1) return;
  const buckets = Math.floor(u.cycle), want = Math.min(room(S), rate * B.cycle * buckets);
  u.cycle -= buckets;
  let got = take(T, u.tx, u.tz, m.radius, want, low);
  if (got < want * 0.5 && licensed) got += take(T, u.tx, u.tz, m.radius, (want - got) * 0.6, T.level - 3);
  if (got < want * 0.25 && !led && !face(S, u, licensed ? T.level - 3 : low)) u.px = undefined;
  load(S, got, u.x, u.z);
}

/** Rede de segurança: se duas máquinas nascerem juntas, a que não é dirigida se afasta. @param {Game} S @param {number} dt */
function spread(S, dt) {
  for (let i = 0; i < S.units.length; i++) for (let j = 0; j < i; j++) {
    const a = S.units[i], b = S.units[j], gap = BODY[a.k].room + BODY[b.k].room, dx = a.x - b.x || 0.1, dz = a.z - b.z, d = Math.hypot(dx, dz);
    if (d >= gap - 0.05) continue;
    const step = Math.min(gap - d, dt * 5) / d;
    for (const [u, k] of /** @type {[Unit, number][]} */ ([[a, 1], [b, -1]])) {
      if (u.drive && !(a.drive && b.drive)) continue;
      const x = u.x + dx * k * step, z = u.z + dz * k * step;
      if (Math.hypot(x, z) < RADIUS + (isWet(u) ? -2 : 16)) { u.x = x; u.z = z; if (u.px !== undefined && isWet(u)) { u.px = u.tx = x; u.pz = u.tz = z; } }
    }
  }
}

// ---------- dirigir ----------
/** Assume o volante de uma máquina (ou larga, com null). Uma pessoa por máquina. @param {Game} S @param {number} who @param {Unit | null} unit */
export function drive(S, who, unit) {
  if (unit?.drive && unit.drive !== who) return false;
  for (const u of S.units) if (u.drive === who && u !== unit) { u.drive = 0; u.hold = false; u.wait = 0; u.px = u.pz = undefined; }
  if (unit) unit.drive = who;
  return true;
}
/** O dedo mandando: a máquina vai até o ponto e trabalha ali. @param {Game} S @param {number} who @param {{ x: number, z: number } | null} p */
export function steer(S, who, p) {
  const u = S.units.find((x) => x.drive === who);
  if (!u) return;
  u.hold = !!p;
  if (p) { u.tx = p.x; u.tz = p.z; }
}

/** Cartões que aparecem de vez em quando. @param {Game} S @param {number} dt */
function events(S, dt) {
  if (S.card) {
    S.card.left -= dt;
    if (S.card.left <= 0) { if (S.card.type === 'obra' && S.card.on) S.events.push({ e: 'perdeu' }); S.card = null; }
    return;
  }
  if ((S.nextCard -= dt) > 0) return;
  S.nextCard = 45 + S.rand() * 40;
  const r = S.rand(), going = S.hauls.filter((h) => h.st === 'go' && !h.stuck);
  if (r < 0.45) {
    const need = Math.max(2, Math.ceil(S.rate.sell * 40));
    S.card = { type: 'obra', left: 20, need, got: 0, bonus: Math.round(need * prices(S).clean * priceMult(S) * 0.6), on: false };
  } else if (r < 0.65) {
    let type = S.place.weather, got = 0;
    if (type === 'cheia') { got = S.floods < 5 && S.water > 200 ? silt(S.T, 0.25) : 0; if (got) S.floods++; else type = 'chuva'; }
    S.card = { type, left: 25, need: 0, got, bonus: 0, on: true }; S.rain = 25;
  } else if (r < 0.85 || !going.length) S.card = { type: 'capivara', left: 15, need: 0, got: 0, bonus: 0, on: false };
  else {
    going[Math.floor(S.rand() * going.length)].stuck = 20;
    S.card = { type: 'atolou', left: 20, need: 0, got: 0, bonus: 0, on: false };
  }
}
/** O jogador tocou no cartão. @param {Game} S */
export function acceptCard(S) {
  const c = S.card;
  if (!c || c.on) return;
  if (c.type === 'obra') { c.on = true; c.left = 60; } else if (c.type === 'capivara') { S.boost = 20; S.card = null; } else if (c.type === 'atolou') { for (const h of S.hauls) h.stuck = 0; S.card = null; }
}

// ---------- salvar ----------
/** @param {Game} S */
export const pack = (S) => ({
  v: 1, place: S.place.id, floods: S.floods, total: S.T.total, seed: S.seed, prestige: S.prestige, money: S.money, earned: S.earned, time: S.time, over: S.over, raw: S.raw + S.belt, clean: S.clean, tool: S.tool, sieve: S.sieve, yard: S.yard, sold: S.sold,
  own: S.own, got: S.finds.filter((f) => f.got).map((f) => f.id), h: S.T.inside.map((k) => Math.round(S.T.h[k] * 100)),
});
/** Refaz a partida salva; devolve null se o arquivo não presta. @param {any} d @returns {Game | null} */
export function unpack(d) {
  if (!d || d.v !== 1 || !Array.isArray(d.h)) return null;
  const n = (/** @type {any} */ x, /** @type {number} */ max) => (Number.isFinite(x) ? Math.max(0, Math.min(max, x)) : 0);
  const S = newGame(Math.floor(n(d.seed, 1e9)) || 1, Math.floor(n(d.prestige, 99)), placeOf(d.place).id);
  if (d.h.length !== S.T.inside.length) return null;
  S.T.inside.forEach((k, i) => { S.T.h[k] = Math.max(S.T.floor[k], n(d.h[i] + 5000, 10000) / 100 - 50); });
  S.money = n(d.money, 1e12); S.earned = n(d.earned, 1e12); S.time = n(d.time, 1e9); S.sold = n(d.sold, 1e9); S.over = !!d.over;
  S.tool = Math.floor(n(d.tool, TOOLS.length - 1)); S.sieve = Math.floor(n(d.sieve, SIEVES.length - 1)); S.yard = Math.floor(n(d.yard, YARDS.length - 1));
  S.raw = n(d.raw, capacity(S)); S.clean = n(d.clean, capacity(S) - S.raw);
  for (const m of [...machinesFor(S.place.id), ...TRUCKS, ...PERKS]) { const c = Math.floor(n(d.own?.[m.id], m.max)); if (c) S.own[m.id] = c; }
  for (const f of S.finds) f.got = Array.isArray(d.got) && d.got.includes(f.id);
  S.left = remaining(S.T); S.floods = Math.floor(n(d.floods, 5));
  S.T.total = Math.max(S.left, S.T.total, n(d.total, S.T.total * 1.5));
  if (S.over) S.T.level = Math.max(0, S.place.level);
  crew(S);
  return S;
}
/** Enquanto o jogo ficou fechado: as máquinas trabalharam na metade do tempo, até 20 minutos. @param {Game} S @param {number} seconds */
export function offline(S, seconds) {
  const before = S.earned, run = Math.min(1200, seconds * 0.5);
  S.nextCard = Infinity;
  for (let t = 0; t < run && !S.over; t += 0.5) step(S, 0.5);
  S.nextCard = 60; S.events.length = 0;
  return S.earned - before;
}
export { pos };
