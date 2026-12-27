// lots.js — o pátio de cada fábrica e comércio: vagas de carro à esquerda, doca de
// caminhão à direita. Medidas em células, a partir do centro do prédio (x para o
// leste, y para o sul); a rua de entrada fica em (0, 1).

/** Vagas de carro (centro de cada uma), de frente para o prédio. */
export const SPOTS = [-0.56, -0.84, -1.12, -1.4].map((x) => ({ x, y: 0.12 }));
/** Docas: o caminhão entra de ré e fica de frente para a rua. */
export const DOCKS = [{ x: 0.84, y: -0.04 }, { x: 1.24, y: -0.04 }];
/** Faixa de manobra. */
export const LANE = 0.44;

/** Carreta: o cavalo puxa o baú por um pino (`pin` atrás do meio do cavalo); `rear` = do pino até o fim do baú, `axle` = até as rodas. */
export const RIG = { pin: 0.04, rear: 0.76, axle: 0.6 };
const RIG_Y = -0.4 + RIG.pin + RIG.rear;

/** Tempo de um turno na fábrica e de uma compra, em segundos. */
export const SHIFT = 20;
export const SHOPPING = 4;
/** Segundos por caixa ao carregar ou descarregar. */
export const PER_CRATE = 0.3;
/** Cargas por segundo que cada trabalhador produz. */
export const WORK_RATE = 0.15;

const LOT_SPEED = 1.35;
const SOUTH = Math.PI / 2;

/**
 * Manobra no pátio: uma lista de pontos; `back` = de ré.
 * `dock` = a carreta dobra e entra de ré na doca.
 * @typedef {{ x: number, y: number, back?: boolean, dock?: boolean }} Move
 */
/** @param {{ x: number, y: number }} b @param {Move[]} pts @returns {Move[]} */
const place = (b, pts) => pts.map((p) => ({ ...p, x: b.x + 0.5 + p.x, y: b.y + 0.5 + p.y }));

/** @param {any} b @param {number} i */
export const parkIn = (b, i) => place(b, [{ x: 0, y: LANE }, { x: SPOTS[i].x, y: LANE }, SPOTS[i]]);
/** @param {any} b @param {number} i */
export const parkOut = (b, i) => place(b, [{ x: SPOTS[i].x, y: LANE, back: true }, { x: 0, y: LANE }, { x: 0, y: 1 }]);
/** @param {any} b @param {number} i @param {boolean} [rig] */
export const dockIn = (b, i, rig) => place(b, rig ? [{ x: 0, y: LANE }, { x: 1.3, y: LANE }, { x: DOCKS[i].x, y: RIG_Y, dock: true }]
  : [{ x: 0, y: LANE }, { x: DOCKS[i].x, y: LANE }, { ...DOCKS[i], back: true }]);
/** @param {any} b @param {number} i */
export const dockOut = (b, i) => place(b, [{ x: DOCKS[i].x, y: LANE }, { x: 0, y: LANE }, { x: 0, y: 1 }]);
/** Caminhão já parado na doca. @param {any} v @param {any} b @param {number} i */
export function setAtDock(v, b, i) {
  const [p] = place(b, [{ x: DOCKS[i].x, y: v.rig ? RIG_Y : DOCKS[i].y }]);
  Object.assign(v, { x: p.x, y: p.y, angle: SOUTH, tow: SOUTH, speed: 0 });
  v.wheel = wheelOf(v);
}

/** Onde estão as rodas do baú. @param {any} v */
const wheelOf = (v) => ({ x: v.x - Math.cos(v.angle) * RIG.pin - Math.cos(v.tow) * RIG.axle, y: v.y - Math.sin(v.angle) * RIG.pin - Math.sin(v.tow) * RIG.axle });
/** O baú segue o cavalo: as rodas de trás são arrastadas na direção do pino. @param {any} v */
export function pull(v) {
  const hx = v.x - Math.cos(v.angle) * RIG.pin, hy = v.y - Math.sin(v.angle) * RIG.pin;
  v.tow = Math.atan2(hy - v.wheel.y, hx - v.wheel.x);
  v.wheel = wheelOf(v);
}
/** Diferença entre dois ângulos, de -π a π. @param {number} a @param {number} b */
const turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Ré da carreta: a frente corre pela faixa de manobra enquanto o baú gira para dentro da doca. @param {any} v @param {Move} m @param {number} dt */
function backIn(v, m, dt) {
  if (!v.from) v.from = { u: 0, x: v.x, y: v.y, tow: v.tow, bend: turn(v.angle, v.tow) };
  const f = v.from; f.u = Math.min(1, f.u + dt / 1.7);
  const k = f.u * f.u * (3 - 2 * f.u);
  v.tow = f.tow + turn(SOUTH, f.tow) * k;
  v.angle = v.tow + f.bend * (1 - k);
  // com o baú já meio virado, o fundo fica alinhado com a doca até encostar
  v.x = m.x + Math.min(f.x - m.x, (RIG.pin + RIG.rear) * Math.cos(v.tow)); v.y = f.y + (m.y - f.y) * k;
  if (f.u >= 1) { v.x = m.x; v.y = m.y; v.angle = v.tow = SOUTH; v.from = null; }
  v.wheel = wheelOf(v);
  return !v.from;
}

/** Segue a manobra devagar. Devolve true quando terminou. @param {any} v @param {number} dt */
export function maneuver(v, dt) {
  if (v.moves[0]?.dock) { v.speed = LOT_SPEED; if (backIn(v, v.moves[0], dt)) v.moves.shift(); return !v.moves.length; }
  let left = LOT_SPEED * dt;
  while (v.moves.length && left > 0 && !v.moves[0].dock) {
    const m = v.moves[0], dx = m.x - v.x, dy = m.y - v.y, d = Math.hypot(dx, dy);
    if (d > 0.001) {
      const want = Math.atan2(dy, dx) + (m.back ? Math.PI : 0);
      let diff = (want - v.angle) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2; else if (diff < -Math.PI) diff += Math.PI * 2;
      v.angle += diff * Math.min(1, dt * 9);
    }
    if (d <= left) { v.x = m.x; v.y = m.y; left -= d; v.moves.shift(); } else { v.x += (dx / d) * left; v.y += (dy / d) * left; left = 0; }
  }
  if (v.rig) pull(v);
  v.speed = v.moves.length ? LOT_SPEED : 0;
  return !v.moves.length;
}

/** Primeira vaga livre, ou -1. @param {any[]} list veículos @param {any} b @param {number} n quantas existem */
export function freePlace(list, b, n) {
  const used = new Set();
  for (const v of list) if (v.lot === b) used.add(v.spot);
  for (let i = 0; i < n; i++) if (!used.has(i)) return i;
  return -1;
}
