// drag.js — modo Arrancada: 402 m em linha reta. A largada depende do giro do
// motor na hora em que as luzes apagam, e as marchas são trocadas na mão.
import { physics, resist, engineBrake } from './cars.js';
import { carById, glide, DT } from './sim.js';

export const QUARTER = 402.336; // um quarto de milha, em metros
/** faixa de giro boa para largar e para trocar de marcha (0 a 1) */
export const LAUNCH = [0.58, 0.8], SHIFT_ZONE = [0.9, 0.995];
const LAUNCH_TIME = 1.6; // segundos em que uma largada ruim atrapalha

/** Força do motor conforme o giro: aqui o motor é "bicudo", para a troca na hora certa valer. */
const band = (/** @type {number} */ r) => (r < 0.3 ? 0.45 : r < 0.8 ? 0.45 + (r - 0.3) * 1.1 : r <= 0.95 ? 1 : 1 - (r - 0.95) * 3);

/** @type {Record<string, { react: number, launch: number, jitter: number }>} */
export const BOTS = {
  facil: { react: 0.5, launch: 0.35, jitter: 0.16 },
  medio: { react: 0.32, launch: 0.7, jitter: 0.07 },
  dificil: { react: 0.2, launch: 0.95, jitter: 0.02 },
};

/** @typedef {'perfeita' | 'patinou' | 'afogou'} Launch */
/** @typedef {'perfeita' | 'cedo' | 'tarde'} ShiftQ */

/** @param {string} carId @param {string} name @param {boolean} human @param {import('./cars.js').Car} [car] */
function racer(carId, name, human, car = carById(carId)) {
  return {
    p: physics(car), name, human,
    remote: false, gaveUp: false, gasAmt: 1, brakeAmt: 1, brake: false,
    /** @type {import('./sim.js').Net | null} */ net: null,
    s: 0, v: 0, gear: 1, rpm: 0.14, gas: false, shift: false, cut: 0, limiter: 0,
    /** @type {Launch | null} */ launch: null,
    launchT: 0,
    /** @type {number | null} */ reaction: null,
    time: 0, done: false, top: 0, along: 0,
    /** @type {{ from: number, q: ShiftQ }[]} */ shifts: [],
    /** @type {{ react: number, good: boolean, targets: number[] } | null} */ ai: null,
  };
}
/** @typedef {ReturnType<typeof racer>} Racer */

/**
 * @param {string} carId carro do adversário (e o seu, se não vier `car`) @param {string} level @param {() => number} [rand]
 * @param {import('./cars.js').Car} [car] o seu carro, com melhorias (campanha)
 */
export function newDrag(carId, level, rand = Math.random, car = carById(carId)) {
  const me = racer(carId, 'Você', true, car), bot = racer(carId, 'Tião', false);
  const B = BOTS[level] || BOTS.facil;
  bot.ai = { react: B.react * (0.8 + rand() * 0.4), good: rand() < B.launch, targets: bot.p.tops.map(() => 0.96 - rand() * B.jitter) };
  return {
    me, bot, cars: [me, bot], lights: 3 + rand(), time: 0, over: false,
    /** @type {{ e: string, i: number, q?: string }[]} */ events: [],
  };
}
/** @typedef {ReturnType<typeof newDrag>} Drag */

/** @param {number} x @param {number} to @param {number} up @param {number} down */
const toward = (x, to, up, down) => (to > x ? Math.min(to, x + up) : Math.max(to, x - down));

/** Avança 1/60 s. @param {Drag} D */
export function stepDrag(D) {
  if (D.over) return;
  const before = D.lights;
  D.lights -= DT;
  const green = D.lights <= 0;
  if (green && before > 0) D.events.push({ e: 'go', i: -1 });
  if (green) D.time += DT;
  D.cars.forEach((d, i) => {
    if (d.remote) { glide(d); return; }
    if (d.ai && green && d.launch === null && D.time >= d.ai.react) { d.rpm = d.ai.good ? 0.7 : 0.92; d.gas = true; }
    if (d.ai && d.launch !== null) d.shift = d.rpm >= d.ai.targets[d.gear - 1];
    if (d.done) { d.v = Math.max(0, d.v - 5 * DT); d.s += d.v * DT; d.rpm = Math.max(0.14, d.rpm - DT); d.along = -5; return; }
    if (!green) { // parado, segurando o carro: o acelerador só sobe o giro
      d.rpm = toward(d.rpm, d.gas ? 1 : 0.14, DT * 0.9, DT * 1.2);
      if (d.rpm >= 1) d.rpm = 0.94; // corte de giro
      d.shift = false;
      return;
    }
    if (d.launch === null) {
      if (!d.gas) { d.rpm = toward(d.rpm, 0.14, 0, DT * 1.2); d.shift = false; return; }
      d.reaction = Math.max(0, D.time - DT);
      d.launch = d.rpm > LAUNCH[1] ? 'patinou' : d.rpm < LAUNCH[0] ? 'afogou' : 'perfeita';
      d.launchT = LAUNCH_TIME;
      D.events.push({ e: 'launch', i, q: d.launch });
    }
    const tops = d.p.tops;
    if (d.shift && d.gear < tops.length && d.cut <= 0) {
      /** @type {ShiftQ} */
      const q = d.limiter > 0.12 ? 'tarde' : d.v / tops[d.gear - 1] < SHIFT_ZONE[0] ? 'cedo' : 'perfeita';
      d.shifts.push({ from: d.gear, q });
      d.gear++;
      d.cut = d.p.car.race ? 0.08 : 0.2;
      d.limiter = 0;
      D.events.push({ e: 'shift', i, q });
    }
    d.shift = false;
    d.cut -= DT;
    d.launchT -= DT;
    const top = tops[d.gear - 1], r = Math.min(1, d.v / top);
    const onLimiter = d.v >= top * 0.999;
    let a = -resist(d.p, d.v);
    if (d.gas && d.cut <= 0 && !onLimiter) {
      const bad = d.launchT > 0 ? d.launch : null;
      // na saída a embreagem patina e segura o giro
      const power = d.p.power * band(d.gear === 1 ? Math.max(r, 0.6) : r) * (bad === 'afogou' ? 0.3 : 1);
      a += Math.min(d.p.traction * (bad === 'patinou' ? 0.55 : 1), power / (d.p.car.kg * Math.max(d.v, 2)));
    } else if (!d.gas) a -= engineBrake(d.gear);
    if (onLimiter && d.gas) d.limiter += DT;
    d.v = Math.min(top, Math.max(0, d.v + a * DT));
    d.s += d.v * DT;
    d.along = a;
    d.top = Math.max(d.top, d.v);
    d.rpm = Math.max(d.launchT > 0 && d.gear === 1 ? (d.launch === 'patinou' ? 0.95 : 0.45) : 0.14, d.v / top);
    if (d.s >= QUARTER) {
      d.done = true;
      d.time = D.time - (d.s - QUARTER) / Math.max(1, d.v);
      D.events.push({ e: 'finish', i });
    }
  });
  if (D.cars.every((d) => d.done)) D.over = true;
}
