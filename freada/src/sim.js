// sim.js — a corrida: cada carro só tem dois pedais. A curva é automática, mas
// quem chega rápido demais (freou tarde ou acelerou cedo) escapa da pista.
import { accel, drive, resist, physics, gearFor, revs, engineBrake, SHIFT, CARS } from './cars.js';
import { STEP } from './track.js';

export const DT = 1 / 60;
export const WIDE_MAX = 4.5; // metros que o carro pode abrir antes de cair na grama
const OFF_TIME = 1.6;

/**
 * Aderência que sobra para frear ou acelerar quando o pneu já está ocupado
 * fazendo a curva (círculo de aderência). @param {number} v @param {number} lim @param {number} floor
 */
export function gripLeft(v, lim, floor) {
  if (lim === Infinity) return 1;
  const lat = Math.min(1, (v / lim) ** 2);
  return Math.max(floor, Math.sqrt(1 - lat * lat));
}
const BRAKE_FLOOR = 0.4, GAS_FLOOR = 0.75;

/** @typedef {import('./track.js').Circuit} Circuit */
/** @typedef {import('./cars.js').Phys} Phys */

/**
 * O percurso: volta inteira ou só as primeiras curvas.
 * @param {Circuit} T @param {'trecho' | 'volta'} len
 */
export function course(T, len) {
  // a largada fica antes da primeira curva, com espaço para pegar velocidade
  const corners = len === 'trecho' ? T.corners.slice(0, 3) : T.corners;
  const finish = len === 'trecho' ? Math.min(T.length, corners[corners.length - 1].end + 250) : T.length;
  return { T, len, finish, corners };
}
/** @typedef {ReturnType<typeof course>} Course */

/** Velocidade máxima (m/s) permitida pela curva na posição s. @param {Course} C @param {Phys} p @param {number} s */
export function limitAt(C, p, s) {
  for (const c of C.corners) {
    if (s < c.start) return Infinity;
    if (s > c.end) continue;
    const v = Math.sqrt(p.lat * c.radius);
    // depois da tangência a curva abre e dá para ir acelerando
    return s <= c.apex ? v : v * (1 + 0.45 * ((s - c.apex) / Math.max(1, c.end - c.apex)));
  }
  return Infinity;
}

/** Velocidade (m/s) certa para a curva que vem (ou para o ponto atual dela). @param {Course} C @param {Driver} d */
export function targetSpeed(C, d) {
  const c = C.corners[d.corner];
  if (!c) return 0;
  return Math.max(Math.sqrt(d.p.lat * c.radius), d.s > c.apex ? limitAt(C, d.p, d.s) * 0.98 : 0);
}

/**
 * Volta perfeita: tempo em cada ponto, velocidade e onde começar a frear.
 * @param {Course} C @param {Phys} p
 */
export function ideal(C, p) {
  const n = Math.ceil(C.finish / STEP) + 1;
  const cap = Array.from({ length: n }, (_, i) => limitAt(C, p, i * STEP));
  const back = cap.slice();
  for (let i = n - 2; i >= 0; i--) {
    back[i] = Math.min(cap[i], Math.sqrt(back[i + 1] ** 2 + 2 * (p.brake * gripLeft(back[i + 1], cap[i + 1], BRAKE_FLOOR) + resist(p, back[i + 1])) * STEP));
  }
  const v = [0], t = [0], brake = [false];
  for (let i = 1; i < n; i++) {
    const u = v[i - 1];
    const gas = Math.sqrt(u * u + 2 * Math.max(0, drive(p, u) * gripLeft(u, cap[i - 1], GAS_FLOOR) - resist(p, u)) * STEP);
    v[i] = Math.min(gas, back[i]);
    brake[i] = back[i] < gas - 0.3 && back[i] < u;
    t[i] = t[i - 1] + STEP / Math.max(1, (u + v[i]) / 2);
  }
  /** ponto de frenagem (m) de cada curva; -1 quando não precisa frear */
  const points = C.corners.map((c, k) => {
    const from = k ? C.corners[k - 1].end : 0;
    for (let i = Math.floor(from / STEP); i * STEP < c.apex; i++) if (brake[i]) return i * STEP;
    return -1;
  });
  // a mesma conta com uma folga, para orientar gente e não um robô perfeito
  const env = cap.map((x) => x * 0.985);
  for (let i = n - 2; i >= 0; i--) {
    env[i] = Math.min(env[i], Math.sqrt(env[i + 1] ** 2 + 2 * (p.brake * 0.94 * gripLeft(env[i + 1], cap[i + 1], BRAKE_FLOOR) + resist(p, env[i + 1])) * STEP));
  }
  return { v, t, points, env };
}
/** @typedef {ReturnType<typeof ideal>} Ideal */

/** Segundos que o freio perde até pegar de vez, e o que uma pessoa leva para reagir ao aviso. */
const PEDAL = 0.14, REACT = 0.3;
/** Maior velocidade (m/s) com que ainda dá para passar por s e fazer a curva que vem. @param {Ideal} I @param {number} s */
const envAt = (I, s) => {
  const f = Math.max(0, Math.min(I.env.length - 1.001, s / STEP)), i = Math.floor(f), a = I.env[i], b = I.env[i + 1];
  return a === Infinity || b === Infinity ? Math.min(a, b) : a + (b - a) * (f - i);
};

/**
 * Quantos metros faltam para o ponto de freada, na velocidade em que o carro
 * está AGORA (negativo: já passou). Infinity quando não precisa frear.
 * @param {Ideal} I @param {Phys} p @param {number} s @param {number} v @param {boolean} [gas] continua acelerando até lá?
 */
export function brakeIn(I, p, s, v, gas = true) {
  const late = (/** @type {number} */ at, /** @type {number} */ u) => u > envAt(I, at + u * PEDAL);
  if (late(s, v)) {
    let x = 0;
    while (x < 150 && late(s - x, v)) x++;
    return -x;
  }
  let u = v;
  for (let x = 1; x <= 500 && s + x < (I.env.length - 1) * STEP; x++) {
    if (gas) u = Math.sqrt(u * u + 2 * Math.max(0, drive(p, u) - resist(p, u)));
    if (late(s + x, u)) return x;
  }
  return Infinity;
}

/**
 * O que o jogador deve fazer agora. É a mesma conta que depois diz se ele freou cedo ou tarde.
 * @param {Course} C @param {Ideal} I @param {Driver} d
 * @returns {{ act: 'free' | 'soon' | 'brake' | 'release' | 'hold' | 'gas' | 'ease', left: number }} left: metros até o ponto de freada
 */
export function advice(C, I, d) {
  const c = C.corners[d.corner];
  if (!c) return { act: 'free', left: Infinity };
  if (d.wide > 0.5 && d.off <= 0) return { act: 'ease', left: Infinity }; // escorregando: primeiro alivia
  const left = brakeIn(I, d.p, d.s, d.v, !d.brake);
  // já saindo da curva: só manda frear se for por causa da próxima
  if (d.s >= c.apex) return { act: left <= d.v * REACT && envAt(I, d.s + d.v * (PEDAL + REACT)) < limitAt(C, d.p, d.s) * 0.95 ? 'brake' : 'gas', left };
  const over = d.v - targetSpeed(C, d);
  if (d.brk > 0.3 || d.brake) { if (over < d.p.brake * 0.15) return { act: 'release', left }; if (left < d.v * 0.8) return { act: 'brake', left }; }
  if (d.s >= c.start) return { act: over > 1 ? 'brake' : 'hold', left };
  if (left <= d.v * REACT) return { act: over > 0.6 ? 'brake' : 'hold', left };
  return { act: left <= d.v * 1.8 ? 'soon' : 'free', left };
}

/**
 * Cor da linha na pista num ponto à frente, para a velocidade atual do carro:
 * 'go' (verde) dá para acelerar, 'hold' (amarelo) está na velocidade certa,
 * 'brake' (vermelho) é para estar freando ali. Muda um pouco antes, para dar tempo de reagir.
 * @param {Ideal} I @param {number} s ponto da pista (m) @param {number} v velocidade do carro ao chegar ali (m/s)
 */
export function lineColor(I, s, v) {
  const e = envAt(I, s + v * (PEDAL + REACT * 0.7));
  return v > e * 1.035 ? 'brake' : v > e * 0.95 ? 'hold' : 'go';
}

/** @param {Ideal} I @param {number} s */
export const idealTime = (I, s) => {
  const i = Math.max(0, Math.min(I.t.length - 2, Math.floor(s / STEP)));
  return I.t[i] + (I.t[i + 1] - I.t[i]) * (s / STEP - i);
};

/** @param {string} carId */
export const carById = (carId) => CARS.find((c) => c.id === carId) || CARS[0];

/**
 * @param {string} carId @param {string} name @param {boolean} [human]
 * @param {import('./cars.js').Car} [car] carro com melhorias (campanha)
 * @param {{ early: number, lazy: number }} [skill] robô: freia `early` m antes e demora `lazy` m para acelerar
 */
export function driver(carId, name, human = false, skill, car = carById(carId)) {
  return {
    p: physics(car), name, human, skill: skill || { early: 20, lazy: 10 },
    s: 0, v: 0, gas: false, brake: false, time: 0, done: false,
    off: 0, // segundos ainda na grama
    penalty: 0, jumped: false, braking: false,
    gasAmt: 1, brakeAmt: 1, // até onde o pedal vai (meia força = 0,5)
    remote: false, gaveUp: false, // carro do outro jogador (online)
    /** @type {Net | null} */ net: null,
    thr: 0, brk: 0, // quanto cada pedal já está apertado (0 a 1)
    gear: 1, shift: 0, rpm: 0.14,
    wide: 0, wideSide: 1, slid: false, // quanto abriu na curva (m) e para que lado
    hot: false, // entrou na curva acima do limite (freou tarde)
    grip: 0, along: 0, // uso do pneu (1 = limite) e aceleração do momento (m/s²)
    corner: 0, mark: 0, entry: 0, // velocidade ao entrar na curva
    /** @type {{ left: number, call: 'early' | 'ok' | 'late' } | null} */ braked: null, // metros que faltavam quando pisou no freio
    /** @type {{ n: number, lost: number, brakeDiff: number | null, call: 'early' | 'ok' | 'late' | null, slow: number, out: boolean, slid: boolean }[]} */
    report: [],
    out: false,
  };
}
/** @typedef {ReturnType<typeof driver>} Driver */

/** @param {Course} C @param {Driver[]} drivers @param {number} lights segundos até apagar as luzes */
export function newRace(C, drivers, lights = 3) {
  return {
    C, drivers, lights, time: 0, over: false,
    ideals: drivers.map((d) => ideal(C, d.p)),
    /** @type {{ e: string, i: number, k?: number }[]} */
    events: [],
  };
}
/** @typedef {ReturnType<typeof newRace>} Race */

/** Pedais do robô. @param {Race} R @param {Driver} d */
export function botPedals(R, d) {
  const { C } = R;
  let brake = false, gas = true;
  for (let k = d.corner; k < C.corners.length && k < d.corner + 2; k++) {
    const c = C.corners[k];
    const lim = Math.sqrt(d.p.lat * c.radius) * 0.99;
    if (d.s <= c.apex) {
      const dist = Math.max(0, c.start - d.skill.early - d.s - d.v * 0.3);
      const need = (d.v * d.v - lim * lim) / (2 * (d.p.brake + resist(d.p, (d.v + lim) / 2)));
      if (d.v > lim && need >= dist - d.v * DT) brake = true;
      if (d.s >= c.start - d.skill.early && d.v > lim * 0.985) gas = false;
    }
  }
  const c = C.corners[d.corner];
  if (c && d.s > c.start && d.s < c.apex + d.skill.lazy && d.v > Math.sqrt(d.p.lat * c.radius) * 0.95) gas = false;
  d.brake = brake;
  d.gas = gas && !brake && d.v < limitAt(C, d.p, d.s) * 0.985;
}

/** @param {number} x @param {number} to @param {number} up @param {number} down */
const toward = (x, to, up, down) => (to > x ? Math.min(to, x + up) : Math.max(to, x - down));

/** @param {Race} R @param {Driver} d @param {number} i */
function move(R, d, i) {
  const { C } = R;
  if (d.done) { d.v = Math.max(0, d.v - 6 * DT); d.s += d.v * DT; d.thr = 0; d.along = -6; d.wide = Math.max(0, d.wide - 2 * DT); return; }
  if (R.lights > 0) {
    if (d.gas && !d.jumped) { d.jumped = true; d.penalty += 1; R.events.push({ e: 'jump', i }); }
    d.rpm = toward(d.rpm, d.gas ? 0.8 : 0.14, DT * 3, DT * 2);
    return;
  }
  d.time += DT;
  // pedais: a força sobe aos poucos, como num pé de verdade
  d.thr = toward(d.thr, d.gas && !d.brake ? d.gasAmt : 0, DT / 0.2, DT / 0.1);
  d.brk = toward(d.brk, d.brake ? d.brakeAmt : 0, DT / 0.25, DT / 0.12);
  const gear = gearFor(d.p, d.v, d.gear);
  if (gear > d.gear) d.shift = SHIFT;
  d.gear = gear;
  d.shift -= DT;
  d.rpm = revs(d.p, d.v, gear);

  const lim = limitAt(C, d.p, d.s), v0 = d.v;
  const c = C.corners[d.corner];
  if (lim !== Infinity && c) {
    d.wideSide = -c.side;
    if (d.s < c.start + 6 && d.v > lim * 1.03) d.hot = true;
  }
  let over = 0, push = 0;
  if (d.off > 0) { // na grama: freia sozinho e volta
    d.off -= DT;
    d.v = Math.max(9, d.v - 5 * DT);
    d.grip = 1.3;
    if (d.off <= 0) d.wide = WIDE_MAX * 0.8;
  } else {
    let a = -resist(d.p, d.v) - (d.v > 3 ? engineBrake(gear) * (1 - d.thr) : 0);
    let long = 0;
    if (d.brk > 0) { // segurando o freio, o carro vai até parar
      const f = d.p.brake * d.brk * gripLeft(d.v, lim, BRAKE_FLOOR);
      a -= f; long = f / d.p.brake;
    }
    if (d.thr > 0 && d.shift <= 0) {
      const want = drive(d.p, d.v) * d.thr;
      a += want * gripLeft(d.v, lim, GAS_FLOOR);
      long = want / d.p.lat;
      if (lim !== Infinity) push = Math.max(0, Math.hypot((d.v / lim) ** 2, long) - 1);
    }
    if (lim !== Infinity) {
      // pneu que já está escorregando segura menos: só volta depois de perder velocidade
      over = Math.max(0, d.v / (lim * (1 - Math.min(0.12, d.wide * 0.04))) - 1);
      a -= over * 10 + d.wide * 0.9; // pneu arrastando de lado também freia
      d.grip = Math.hypot((d.v / lim) ** 2, long);
    } else d.grip = Math.abs(long) * 0.8;
    d.v = Math.max(0, d.v + a * DT);
    // passou do limite: o carro abre para fora; dentro do limite, volta
    const rate = (over * 1.3 + push * 0.6) * d.v;
    d.wide = Math.max(0, d.wide + (rate > 0.05 ? rate : -2.2) * DT);
    if (d.wide > 1.2 && !d.slid) { d.slid = true; R.events.push({ e: 'slide', i, k: d.corner }); }
    if (d.wide >= WIDE_MAX) {
      d.wide = WIDE_MAX;
      d.off = OFF_TIME;
      d.out = true;
      R.events.push({ e: 'off', i, k: d.corner });
    }
  }
  d.along = (d.v - v0) / DT;
  d.braking = d.brk > 0.15 && d.along < -0.8;
  if (d.human && c && d.s < c.start) {
    const aim = Math.sqrt(d.p.lat * c.radius);
    if (d.brake && !d.braked && d.v > aim) {
      const left = brakeIn(R.ideals[i], d.p, d.s, d.v);
      // vale o que dá para sentir: até meio segundo antes ainda é "no ponto"
      if (left !== Infinity) d.braked = { left, call: left > Math.max(12, d.v * (REACT + 0.35)) ? 'early' : left < -Math.max(6, d.v * 0.28) ? 'late' : 'ok' };
    } else if (d.gas && !d.brake && d.braked && d.v > aim * 1.05 && brakeIn(R.ideals[i], d.p, d.s, d.v) > d.v * 0.5) d.braked = null; // foi só um toque: a freada de verdade ainda vem
    d.entry = d.v;
  }
  d.s += d.v * DT;

  // fechou uma curva: quanto perdeu nela (da saída da anterior até aqui)
  if (c && d.s >= c.end) {
    const I = R.ideals[i];
    const lost = d.time - d.mark - (idealTime(I, c.end) - idealTime(I, d.corner ? C.corners[d.corner - 1].end : 0));
    d.report.push({ n: d.corner + 1, lost, brakeDiff: d.braked ? d.braked.left : null, call: d.braked ? d.braked.call : null, slow: Math.round((Math.min(Math.sqrt(d.p.lat * c.radius), I.v[Math.min(I.v.length - 1, Math.round(c.start / STEP))]) - d.entry) * 3.6), out: d.out, slid: d.slid });
    R.events.push({ e: 'corner', i, k: d.corner });
    d.mark = d.time;
    d.corner++;
    d.braked = null;
    d.out = false;
    d.slid = false;
    d.hot = false;
  }
  if (d.s >= C.finish) {
    d.done = true;
    d.time -= (d.s - C.finish) / Math.max(1, d.v);
    R.events.push({ e: 'finish', i });
  }
}

/**
 * Traçado de corrida (só visual): abre antes da curva, fecha na tangência e
 * abre de novo na saída. Devolve o afastamento em metros (+ = lado de dentro
 * de uma curva para a direita). @param {Course} C @param {number} k curva atual @param {number} s
 */
export function lineAt(C, k, s) {
  const ease = (/** @type {number} */ t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)));
  let o = 0;
  for (const c of [C.corners[k - 1], C.corners[k]]) {
    if (!c || s < c.start - 90 || s > c.end + 70) continue;
    let x;
    if (s < c.start) x = -ease((s - (c.start - 90)) / 90);
    else if (s < c.apex) x = -1 + 2 * ease((s - c.start) / Math.max(1, c.apex - c.start));
    else if (s < c.end) x = 1 - 2 * ease((s - c.apex) / Math.max(1, c.end - c.apex));
    else x = -1 + ease((s - c.end) / 70);
    o += x * c.side * 1.6;
  }
  return Math.max(-2.2, Math.min(2.2, o));
}

/** @typedef {{ s: number, v: number, wide: number, off: number, along: number, braking: boolean, age: number }} Net */

/**
 * Carro do outro jogador: anda com a última velocidade recebida e corrige a
 * posição aos poucos, para não dar trancos quando a internet oscila.
 * @param {{ s: number, v: number, along: number, net: Net | null, corner?: number, wide?: number, wideSide?: number, off?: number, braking?: boolean }} d
 * @param {{ end: number, side: number }[]} [corners]
 */
export function glide(d, corners = []) {
  const n = d.net;
  if (!n) return;
  n.age += DT;
  const v = n.age < 1.5 ? n.v : 0; // sem notícias: espera parado
  n.s += v * DT;
  const err = n.s - d.s;
  d.s = Math.abs(err) > 40 ? n.s : Math.max(d.s, d.s + v * DT + err * 0.12);
  d.v = v;
  d.along = n.along;
  if (d.corner === undefined) return;
  d.wide = n.wide; d.off = n.off; d.braking = n.braking;
  while (d.corner < corners.length && corners[d.corner].end <= d.s) d.corner++;
  const c = corners[d.corner];
  if (c) d.wideSide = -c.side;
}

/** Avança um quadro de 1/60 s. @param {Race} R */
export function step(R) {
  if (R.over) return;
  R.lights -= DT;
  if (R.lights <= 0 && R.lights + DT > 0) R.events.push({ e: 'go', i: -1 });
  if (R.lights <= 0) R.time += DT;
  R.drivers.forEach((d, i) => {
    if (d.remote) { glide(d, R.C.corners); return; }
    if (!d.human) {
      if (R.lights > 0) { d.gas = false; d.brake = false; } else botPedals(R, d);
    }
    move(R, d, i);
  });
  if (R.drivers.every((d) => d.done)) R.over = true;
}

/** Tempo final, com punição. @param {Driver} d */
export const total = (d) => d.time + d.penalty;

/** Ordem de chegada (ou posição atual). @param {Race} R */
export const ranking = (R) => [...R.drivers].sort((a, b) =>
  a.gaveUp !== b.gaveUp ? (a.gaveUp ? 1 : -1) : a.done && b.done ? total(a) - total(b) : a.done ? -1 : b.done ? 1 : b.s - a.s);

/** @param {number} t segundos → "1:05.32" */
export function fmt(t) {
  const c = Math.round(t * 100);
  const m = Math.floor(c / 6000), s = (c % 6000) / 100;
  return (m ? `${m}:${s.toFixed(2).padStart(5, '0')}` : s.toFixed(2)).replace('.', ',');
}
