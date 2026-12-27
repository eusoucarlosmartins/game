// campaign.js — campanha: fases, moedas, garagem e oficina (sem tela nenhuma).
import { CARS } from './cars.js';

/**
 * @typedef {{ id: string, chapter: number, n: number, mode: 'circuito' | 'arrancada', track: string, part: number,
 *   len: 'trecho' | 'volta', name: string, rival: string, prize: number, hard: number }} Stage
 * @typedef {'motor' | 'freio' | 'pneu'} Part
 * @typedef {{ coins: number, cars: string[], car: string, up: Record<string, Record<Part, number>>, stars: Record<string, number> }} Save
 */

/** allowed: carros aceitos. prize: moedas por vencer uma fase pela primeira vez. */
export const CHAPTERS = [
  { name: 'Rua de casa', emoji: '🏘️', rival: 'kwid', allowed: ['kwid', 'mobi'], prize: 200 },
  { name: 'Copa do Bairro', emoji: '🥅', rival: 'gol', allowed: ['kwid', 'mobi', 'gol'], prize: 340 },
  { name: 'Liga Turbo', emoji: '💨', rival: 'onix', allowed: ['gol', 'onix', 'polo'], prize: 620 },
  { name: 'Track Day', emoji: '⏱️', rival: 'sandero', allowed: ['onix', 'polo', 'sandero'], prize: 1300 },
  { name: 'Rali na Noite', emoji: '🌲', rival: 'rally2', allowed: ['sandero', 'rally2'], prize: 2300 },
  { name: 'Profissionais', emoji: '🏆', rival: 'cup', allowed: ['rally2', 'stock', 'cup'], prize: 2600 },
];
export const PRICE = /** @type {Record<string, number>} */ ({ kwid: 0, mobi: 250, gol: 600, onix: 1200, polo: 1400, sandero: 2200, rally2: 4500, stock: 8000, cup: 8500 });

/** pista e reta de largada das fases 1, 2, 4 de cada capítulo; a 3 é arrancada e a 5 é a volta inteira */
const PLACES = [
  [['interlagos', 0], ['spielberg', 1], ['monza', 2], 'spielberg'],
  [['spielberg', 0], ['interlagos', 2], ['silverstone', 1], 'interlagos'],
  [['monza', 0], ['suzuka', 2], ['interlagos', 3], 'monza'],
  [['interlagos', 1], ['silverstone', 2], ['suzuka', 3], 'interlagos'],
  [['spielberg', 2], ['suzuka', 1], ['spielberg', 3], 'suzuka'],
  [['silverstone', 0], ['monza', 1], ['suzuka', 0], 'interlagos'],
];

/** @type {Stage[]} */
export const STAGES = CHAPTERS.flatMap((c, chapter) => [0, 1, 2, 3, 4].map((n) => {
  const P = PLACES[chapter];
  const drag = n === 2, final = n === 4;
  const [track, part] = final || drag ? [/** @type {string} */ (P[3]), 0] : /** @type {[string, number]} */ (P[n === 3 ? 2 : n]);
  return {
    id: `c${chapter + 1}f${n + 1}`, chapter, n, mode: drag ? 'arrancada' : 'circuito', track, part,
    len: final ? 'volta' : 'trecho', name: drag ? 'Arrancada 402 m' : final ? 'Final: volta inteira' : 'Três curvas',
    rival: c.rival, prize: Math.round((c.prize * (final ? 1.5 : 1)) / 10) * 10,
    hard: (chapter + n / 5) / CHAPTERS.length, // 0 (fácil) a quase 1
  };
}));

/** Metros que os três adversários freiam antes (e demoram a acelerar): cada vez menos. @param {Stage} st */
export function rivalSkills(st) {
  const k = st.hard;
  return [[120, 40], [96, 28], [76, 18]].map(([a, b]) => { const early = a + (b - a) * k; return { early, lazy: early * 0.58 }; });
}
/** Carro dos adversários: no começo da campanha andam com um carro um pouco amarrado. @param {Stage} st */
export function rivalCar(st) {
  const car = CARS.find((c) => c.id === st.rival) || CARS[0], slow = Math.max(0, 0.16 - 0.26 * st.hard);
  return { ...car, t100: car.t100 * (1 + slow), vmax: car.vmax * (1 - slow * 0.4), latG: car.latG * (1 - slow * 0.5) };
}
/** @param {Stage} st */
export const dragLevel = (st) => (st.hard < 0.4 ? 'facil' : st.hard < 0.75 ? 'medio' : 'dificil');

// ---------- oficina ----------
export const MAX_LEVEL = 3;
/** @type {{ id: Part, name: string, emoji: string, desc: string }[]} */
export const PARTS = [
  { id: 'motor', name: 'Motor', emoji: '🔧', desc: 'acelera mais' },
  { id: 'freio', name: 'Freio', emoji: '🛑', desc: 'freia em menos metros' },
  { id: 'pneu', name: 'Pneu', emoji: '🛞', desc: 'faz curva mais rápido' },
];

/** Preço do próximo nível. @param {string} carId @param {number} level nível atual */
export const upgradeCost = (carId, level) => Math.round((Math.max(500, PRICE[carId]) * 0.12 * (level + 1)) / 10) * 10;

/** Carro com as melhorias aplicadas. @param {Save} S @param {string} carId */
export function tunedCar(S, carId) {
  const car = CARS.find((c) => c.id === carId) || CARS[0], u = S.up[car.id] || { motor: 0, freio: 0, pneu: 0 };
  return {
    ...car,
    cv: Math.round(car.cv * (1 + 0.04 * u.motor)), t100: car.t100 * (1 - 0.035 * u.motor), vmax: car.vmax * (1 + 0.012 * u.motor),
    brake100: car.brake100 * (1 - 0.035 * u.freio),
    latG: car.latG * (1 + 0.025 * u.pneu), traction: (car.traction || 0.55) * (1 + 0.03 * Math.max(u.pneu, u.motor)),
  };
}

// ---------- progresso ----------
/** @returns {Save} */
export const freshSave = () => ({ coins: 0, cars: ['kwid'], car: 'kwid', up: {}, stars: {} });

/** Confere um progresso vindo do aparelho ou de um arquivo; o que for estranho é ignorado. @param {any} d @returns {Save} */
export function cleanSave(d) {
  const S = freshSave();
  if (!d || typeof d !== 'object') return S;
  const int = (/** @type {any} */ x, /** @type {number} */ max) => (Number.isFinite(x) ? Math.max(0, Math.min(max, Math.floor(x))) : 0);
  S.coins = int(d.coins, 9999999);
  for (const c of CARS) {
    if (Array.isArray(d.cars) && d.cars.includes(c.id) && !S.cars.includes(c.id)) S.cars.push(c.id);
    const u = d.up?.[c.id];
    if (u) S.up[c.id] = { motor: int(u.motor, MAX_LEVEL), freio: int(u.freio, MAX_LEVEL), pneu: int(u.pneu, MAX_LEVEL) };
  }
  if (S.cars.includes(d.car)) S.car = d.car;
  for (const st of STAGES) { const n = int(d.stars?.[st.id], 3); if (n) S.stars[st.id] = n; }
  return S;
}

/** O capítulo abre com pelo menos 4 das 5 fases do anterior passadas. @param {Save} S @param {number} chapter */
export const chapterOpen = (S, chapter) => chapter === 0 || STAGES.filter((s) => s.chapter === chapter - 1 && S.stars[s.id]).length >= 4;

/** Por que não dá para correr (ou '' se dá). @param {Save} S @param {Stage} st */
export function blocked(S, st) {
  if (!chapterOpen(S, st.chapter)) return 'Passe 4 fases do capítulo anterior.';
  const ok = CHAPTERS[st.chapter].allowed;
  if (ok.includes(S.car)) return '';
  const names = ok.map((id) => CARS.find((c) => c.id === id)?.name).join(', ');
  return `Carros aceitos: ${names}.`;
}

/** Carro da garagem para correr a fase: o escolhido, se for aceito, ou o mais forte que for. '' se não tem nenhum. @param {Save} S @param {Stage} st */
export function carFor(S, st) {
  const ok = CHAPTERS[st.chapter].allowed;
  if (ok.includes(S.car)) return S.car;
  return S.cars.filter((id) => ok.includes(id)).sort((a, b) => tunedCar(S, b).cv - tunedCar(S, a).cv)[0] || '';
}

/**
 * De onde continuar a campanha: a primeira fase aberta ainda não passada; com
 * todas passadas, a primeira sem 3 estrelas. Se falta carro para ela, diz quais
 * servem (need) e oferece a fase que mais rende moedas com os carros de agora.
 * @param {Save} S @returns {{ stage: Stage, car: string, kind: 'start' | 'continue' | 'stars' | 'again' | 'earn', need: string[], wanted: Stage }}
 */
export function resume(S) {
  const open = STAGES.filter((s) => chapterOpen(S, s.chapter)), any = open.some((s) => S.stars[s.id]);
  const left = open.find((s) => !S.stars[s.id]), better = open.find((s) => S.stars[s.id] < 3);
  const wanted = left || better || open[open.length - 1], car = carFor(S, wanted);
  if (car) return { stage: wanted, car, kind: left ? (any ? 'continue' : 'start') : better ? 'stars' : 'again', need: [], wanted };
  const stage = open.filter((s) => carFor(S, s)).sort((a, b) => b.prize - a.prize)[0];
  return { stage, car: carFor(S, stage), kind: 'earn', need: CHAPTERS[wanted.chapter].allowed, wanted };
}

/** Próxima fase a jogar: a primeira aberta depois desta. @param {Save} S @param {Stage} st */
export const nextStage = (S, st) => STAGES.slice(STAGES.indexOf(st) + 1).find((s) => chapterOpen(S, s.chapter)) || null;

/**
 * Estrelas: no circuito, pódio (1º 3, 2º 2, 3º 1). Na arrancada, vencer dá 3 e
 * perder por até 0,8 s dá 1. @param {Stage} st @param {number} place @param {number} [behind] segundos atrás do vencedor
 */
export const starsFor = (st, place, behind = 0) => (st.mode === 'arrancada' ? (place === 1 ? 3 : behind <= 0.8 ? 1 : 0) : Math.max(0, 4 - place));

/** Paga a fase: estrela nova vale a diferença do prêmio; repetir sempre rende um pouco. @param {Save} S @param {Stage} st @param {number} stars */
export function award(S, st, stars) {
  const SHARE = [0, 0.4, 0.7, 1];
  const had = S.stars[st.id] || 0;
  const fresh = Math.max(0, SHARE[stars] - SHARE[had]) * st.prize;
  const coins = Math.round(Math.max(fresh, st.prize * (0.05 + 0.05 * stars)) / 5) * 5;
  S.coins += coins;
  if (stars > had) S.stars[st.id] = stars;
  return coins;
}

/** @param {Save} S @param {string} carId */
export function buyCar(S, carId) {
  if (S.cars.includes(carId) || !(carId in PRICE) || S.coins < PRICE[carId]) return false;
  S.coins -= PRICE[carId]; S.cars.push(carId); S.car = carId;
  return true;
}
/** @param {Save} S @param {Part} part melhora o carro escolhido */
export function buyUpgrade(S, part) {
  const u = S.up[S.car] || { motor: 0, freio: 0, pneu: 0 };
  const cost = upgradeCost(S.car, u[part]);
  if (u[part] >= MAX_LEVEL || S.coins < cost) return false;
  S.coins -= cost; u[part]++; S.up[S.car] = u;
  return true;
}
