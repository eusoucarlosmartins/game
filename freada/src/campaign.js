// campaign.js — campanha: fases, moedas, garagem e oficina (sem tela nenhuma).
import { CARS } from './cars.js';

/**
 * @typedef {{ id: string, chapter: number, n: number, mode: 'circuito' | 'arrancada', track: string, part: number,
 *   len: 'trecho' | 'volta', name: string, rival: string, min: number, prize: number, hard: number }} Stage
 * @typedef {'filtro' | 'escape' | 'chip' | 'comando' | 'turbo' | 'freio' | 'pneu'} Part
 * @typedef {{ coins: number, cars: string[], car: string, up: Record<string, Record<Part, number>>, stars: Record<string, number> }} Save
 */

/** min: potência mínima (cv) de cada uma das 5 fases; qualquer carro que chegue lá vale.
 * Do capítulo 4 em diante, os populares não chegam nem com todas as peças; do 5 em
 * diante, só carro de corrida; no 6, só Stock Car e Porsche Cup. prize: moedas por vencer uma fase pela primeira vez. */
export const CHAPTERS = [
  { name: 'Rua de casa', emoji: '🏘️', rival: 'kwid', min: [70, 70, 70, 73, 78], prize: 200 },
  { name: 'Copa do Bairro', emoji: '🥅', rival: 'gol', min: [78, 80, 82, 84, 85], prize: 340 },
  { name: 'Liga Turbo', emoji: '💨', rival: 'onix', min: [95, 100, 105, 110, 115], prize: 620 },
  { name: 'Track Day', emoji: '⏱️', rival: 'sandero', min: [145, 146, 147, 148, 150], prize: 1300 },
  { name: 'Rali na Noite', emoji: '🌲', rival: 'rally2', min: [265, 270, 275, 285, 300], prize: 2300 },
  { name: 'Profissionais', emoji: '🏆', rival: 'cup', min: [400, 450, 490, 505, 520], prize: 2600 },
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
    rival: c.rival, min: c.min[n], prize: Math.round((c.prize * (final ? 1.5 : 1)) / 10) * 10,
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
/**
 * Peças. gain: potência que cada nível soma (carro de corrida ganha menos: já
 * vem no limite). cost: preço de cada nível, em fração do preço do carro. As
 * simples são baratas por cv; comando e turbo custam mais e levam mais longe.
 * @type {{ id: Part, name: string, emoji: string, desc: string, gain: number, cost: number[] }[]}
 */
export const PARTS = [
  { id: 'filtro', name: 'Filtro', emoji: '🌬️', desc: 'motor respira melhor', gain: 0.03, cost: [0.05, 0.07] },
  { id: 'escape', name: 'Escape', emoji: '💨', desc: 'solta os gases', gain: 0.04, cost: [0.08, 0.11] },
  { id: 'chip', name: 'Remap', emoji: '💻', desc: 'reprograma a injeção', gain: 0.06, cost: [0.13, 0.18] },
  { id: 'comando', name: 'Comando', emoji: '⚙️', desc: 'válvulas e cabeçote', gain: 0.07, cost: [0.2, 0.27] },
  { id: 'turbo', name: 'Turbo', emoji: '🌀', desc: 'o maior ganho', gain: 0.1, cost: [0.36, 0.5, 0.66] },
  { id: 'freio', name: 'Freio', emoji: '🛑', desc: 'freia em menos metros', gain: 0, cost: [0.12, 0.24, 0.36] },
  { id: 'pneu', name: 'Pneu', emoji: '🛞', desc: 'faz curva mais rápido', gain: 0, cost: [0.12, 0.24, 0.36] },
];
const POWER = PARTS.filter((p) => p.gain);
/** @typedef {Record<Part, number>} Levels */
const stock = () => /** @type {Levels} */ (Object.fromEntries(PARTS.map((p) => [p.id, 0])));
/** @param {Part} part */
export const maxLevel = (part) => PARTS.find((p) => p.id === part)?.cost.length || 0;
/** Peças de um carro. @param {Save} S @param {string} carId */
export const levels = (S, carId) => S.up[carId] || stock();
/** Quanto a potência multiplica. @param {{ race?: boolean }} car @param {Levels} u */
const powerUp = (car, u) => 1 + POWER.reduce((n, p) => n + p.gain * u[p.id], 0) * (car.race ? 0.4 : 1);

/** Preço do próximo nível. @param {string} carId @param {Part} part @param {number} level nível atual */
export const upgradeCost = (carId, part, level) => Math.round((Math.max(500, PRICE[carId]) * (PARTS.find((p) => p.id === part)?.cost[level] ?? 0)) / 5) * 5;

/** Carro com as melhorias aplicadas. @param {Save} S @param {string} carId */
export function tunedCar(S, carId) {
  const car = CARS.find((c) => c.id === carId) || CARS[0], u = levels(S, car.id), k = powerUp(car, u);
  return {
    ...car,
    cv: Math.round(car.cv * k), t100: car.t100 * k ** -0.9, vmax: car.vmax * k ** 0.31,
    brake100: car.brake100 * (1 - 0.035 * u.freio),
    latG: car.latG * (1 + 0.025 * u.pneu), traction: (car.traction || 0.55) * (1 + 0.03 * Math.min(3, Math.max(u.pneu, (k - 1) * 10))),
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
    if (!u) continue;
    const L = S.up[c.id] = stock();
    for (const p of PARTS) L[p.id] = int(u[p.id], p.cost.length);
    // progresso antigo tinha só "motor", de 1 a 3: vira filtro, escape e remap completos
    ['filtro', 'escape', 'chip'].slice(0, int(u.motor, 3)).forEach((id) => { L[/** @type {Part} */ (id)] = 2; });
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
  const car = tunedCar(S, S.car);
  return car.cv >= st.min ? '' : `Esta fase pede no mínimo ${st.min} cv e o ${car.name} tem ${car.cv}. Prepare o motor ou use um carro mais potente.`;
}

/** Carro da garagem para correr a fase: o escolhido, se tiver potência, ou o mais forte que tiver. '' se nenhum. @param {Save} S @param {Stage} st */
export function carFor(S, st) {
  const cv = (/** @type {string} */ id) => tunedCar(S, id).cv;
  if (cv(S.car) >= st.min) return S.car;
  const best = [...S.cars].sort((a, b) => cv(b) - cv(a))[0];
  return cv(best) >= st.min ? best : '';
}

/**
 * Jeitos de chegar à potência da fase, do mais barato ao mais caro: preparar um
 * carro da garagem, ou comprar outro (e preparar, se preciso). Para cada carro,
 * a combinação de peças mais barata.
 * @typedef {{ car: string, buy: boolean, parts: Partial<Levels>, cv: number, cost: number }} Way
 * @param {Save} S @param {Stage} st @returns {Way[]}
 */
export function ways(S, st) {
  /** @type {Way[]} */
  const all = [];
  for (const c of CARS) {
    const buy = !S.cars.includes(c.id), now = levels(S, c.id);
    /** @type {Way | null} */
    let best = null;
    /** @param {number} n peça da vez @param {Levels} u @param {number} cost @param {Partial<Levels>} parts */
    const tryPart = (n, u, cost, parts) => {
      if (best && cost > best.cost) return;
      const cv = Math.round(c.cv * powerUp(c, u));
      if (cv >= st.min) { if (!best || cost < best.cost || cv > best.cv) best = { car: c.id, buy, parts, cv, cost }; return; }
      const p = POWER[n];
      if (!p) return;
      let sum = cost;
      tryPart(n + 1, u, sum, parts);
      for (let lv = now[p.id]; lv < p.cost.length; lv++) {
        sum += upgradeCost(c.id, p.id, lv);
        tryPart(n + 1, { ...u, [p.id]: lv + 1 }, sum, { ...parts, [p.id]: lv + 1 });
      }
    };
    tryPart(0, now, buy ? PRICE[c.id] : 0, {});
    if (best) all.push(best);
  }
  return all.sort((a, b) => a.cost - b.cost);
}
/** Paga um dos jeitos e escolhe o carro. @param {Save} S @param {Way} w */
export function take(S, w) {
  if (S.coins < w.cost || (w.buy && !buyCar(S, w.car))) return false;
  S.car = w.car;
  for (const p of POWER) while (levels(S, w.car)[p.id] < (w.parts[p.id] || 0)) if (!buyUpgrade(S, p.id)) return false;
  return true;
}

/**
 * De onde continuar a campanha: a primeira fase aberta ainda não passada; com
 * todas passadas, a primeira sem 3 estrelas. Se falta potência para ela (power),
 * a tela mostra os jeitos de chegar lá, e a fase oferecida é a que mais rende
 * moedas com os carros de agora, sem repetir a última corrida.
 * @param {Save} S @param {string} [last] id da última fase corrida
 * @returns {{ stage: Stage, car: string, kind: 'start' | 'continue' | 'stars' | 'again' | 'power', wanted: Stage }}
 */
export function resume(S, last = '') {
  const open = STAGES.filter((s) => chapterOpen(S, s.chapter)), any = open.some((s) => S.stars[s.id]);
  const left = open.find((s) => !S.stars[s.id]), better = open.find((s) => S.stars[s.id] < 3);
  const wanted = left || better || open[open.length - 1], car = carFor(S, wanted);
  if (car) return { stage: wanted, car, kind: left ? (any ? 'continue' : 'start') : better ? 'stars' : 'again', wanted };
  const pays = (/** @type {Stage} */ s) => award({ ...S, stars: { ...S.stars } }, s, 3);
  const can = open.filter((s) => carFor(S, s)), other = can.filter((s) => s.id !== last);
  const stage = (other.length ? other : can).sort((a, b) => pays(b) - pays(a))[0];
  return { stage, car: carFor(S, stage), kind: 'power', wanted };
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
  const u = levels(S, S.car), cost = upgradeCost(S.car, part, u[part]);
  if (u[part] >= maxLevel(part) || S.coins < cost) return false;
  S.coins -= cost;
  S.up[S.car] = { ...u, [part]: u[part] + 1 };
  return true;
}
