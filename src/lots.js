// lots.js — o pátio de cada fábrica e comércio: vagas de carro à esquerda e, à direita,
// duas faixas de caminhão no estilo drive-thru: entra de frente, para e sai de frente. Medidas em células, a partir do centro do prédio (x para o
// leste, y para o sul); a rua de entrada fica em (0, 1).

/** Vagas de carro (centro de cada uma), de frente para o prédio. */
export const SPOTS = [-0.56, -0.84, -1.12, -1.4].map((x) => ({ x, y: 0.12 }));
/** Faixas de carga: onde o meio do caminhão para, virado para o leste. */
export const DOCKS = [{ x: 0.77, y: -0.14 }, { x: 0.95, y: 0.175 }];
/** Onde para o cavalo da carreta: o baú ocupa a faixa toda. */
const RIG_X = 1.3;
/** Faixa de manobra. */
export const LANE = 0.44;

/** Carreta: o cavalo puxa o baú por um pino (`pin` atrás do meio do cavalo); `rear` = do pino até o fim do baú, `axle` = até as rodas. */
export const RIG = { pin: 0.04, rear: 0.76, axle: 0.6 };

/** Tempo de um turno na fábrica e de uma compra, em segundos. */
export const SHIFT = 20;
export const SHOPPING = 4;
/** Segundos por caixa ao carregar ou descarregar. */
export const PER_CRATE = 0.3;
/** Cargas por segundo que cada trabalhador produz. */
export const WORK_RATE = 0.15;

const LOT_SPEED = 1.35;

/**
 * Manobra no pátio: uma lista de pontos; `back` = de ré.
 * @typedef {{ x: number, y: number, back?: boolean }} Move
 */
/** @param {{ x: number, y: number }} b @param {Move[]} pts @returns {Move[]} */
const place = (b, pts) => pts.map((p) => ({ ...p, x: b.x + 0.5 + p.x, y: b.y + 0.5 + p.y }));

/** @param {any} b @param {number} i */
export const parkIn = (b, i) => place(b, [{ x: 0, y: LANE }, { x: SPOTS[i].x, y: LANE }, SPOTS[i]]);
/** @param {any} b @param {number} i */
export const parkOut = (b, i) => place(b, [{ x: SPOTS[i].x, y: LANE, back: true }, { x: 0, y: LANE }, { x: 0, y: 1 }]);
/** Arredonda as esquinas do trajeto com raio `r`; o primeiro ponto é onde o veículo já está. @param {[number, number][]} pts @param {number} r @returns {Move[]} */
function round(pts, r) {
  /** @type {Move[]} */
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i], n = pts[i + 1];
    if (!n) { out.push({ x, y }); break; }
    const [px, py] = pts[i - 1], a = Math.hypot(x - px, y - py), c = Math.hypot(n[0] - x, n[1] - y), q = Math.min(r, a / 2 + (i === 1 ? a / 2 : 0), c / 2 + (i === pts.length - 2 ? c / 2 : 0));
    const ax = x - ((x - px) / a) * q, ay = y - ((y - py) / a) * q, cx = x + ((n[0] - x) / c) * q, cy = y + ((n[1] - y) / c) * q;
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push({ x: u * u * ax + 2 * u * t * x + t * t * cx, y: u * u * ay + 2 * u * t * y + t * t * cy }); }
  }
  return out;
}
const stopX = (/** @type {number} */ i, /** @type {boolean | undefined} */ rig) => (rig ? RIG_X : DOCKS[i].x);
/** Entra pela rua da frente e para ao lado da plataforma. @param {any} b @param {number} i @param {boolean} [rig] @param {{ x: number, y: number }} [at] onde ele está agora */
export const dockIn = (b, i, rig, at) => place(b, round([at ? [at.x - b.x - 0.5, at.y - b.y - 0.5] : [0.02, 1], [rig ? 0.3 : 0.12, 0.62], [rig ? 0.3 : 0.12, DOCKS[i].y], [stopX(i, rig), DOCKS[i].y]], 0.48));
/**
 * Sai sempre para a frente: `leste` = pela rua do lado, `sul` = pela rua da frente, uma célula adiante,
 * `volta` = sem outra rua por perto, contorna e sai por onde entrou.
 * @typedef {'leste' | 'sul' | 'volta'} Way
 */
/** @param {any} b @param {number} i @param {Way} way @param {boolean} [rig] */
export function dockOut(b, i, way, rig) {
  const x = stopX(i, rig), { y } = DOCKS[i], far = i ? 1.2 : 1.44;
  if (way === 'leste') return place(b, [{ x: 1.7, y }]);
  if (way === 'sul') return place(b, round([[x, y], [far, y], [far, 0.8]], 0.24));
  return place(b, round([[x, y], i ? [1.3, 0.28] : [1.42, y], [i ? 1.3 : 1.42, 0.5], [0, 0.5], [0, 1]], 0.3));
}
/** A rua de cada saída. @param {any} b @param {Way} way */
export const exitCell = (b, way) => (way === 'leste' ? { x: b.x + 2, y: b.y } : way === 'sul' ? { x: b.x + 1, y: b.y + 1 } : b.entrance);
/** Caminhão já parado na faixa. @param {any} v @param {any} b @param {number} i */
export function setAtDock(v, b, i) {
  const [p] = place(b, [{ x: stopX(i, v.rig), y: DOCKS[i].y }]);
  Object.assign(v, { x: p.x, y: p.y, angle: 0, tow: 0, speed: 0 });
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
/** Segue a manobra devagar. Devolve true quando terminou. @param {any} v @param {number} dt */
export function maneuver(v, dt) {
  let left = LOT_SPEED * dt;
  while (v.moves.length && left > 0) {
    const m = v.moves[0], dx = m.x - v.x, dy = m.y - v.y, d = Math.hypot(dx, dy);
    if (d > 0.001) {
      const want = Math.atan2(dy, dx) + (m.back ? Math.PI : 0);
      let diff = (want - v.angle) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2; else if (diff < -Math.PI) diff += Math.PI * 2;
      v.angle += diff * Math.min(1, dt * (v.kind === 'truck' ? 16 : 9));
    }
    if (d <= left) { v.x = m.x; v.y = m.y; left -= d; v.moves.shift(); } else { v.x += (dx / d) * left; v.y += (dy / d) * left; left = 0; }
  }
  if (v.rig) {
    pull(v);
    if (v.state === 'DOCKING') { v.tow += Math.atan2(Math.sin(v.angle - v.tow), Math.cos(v.angle - v.tow)) * Math.min(1, dt * 5); v.wheel = wheelOf(v); } // o baú alinha com a faixa
    if (!v.moves.length && v.state === 'DOCKING') { v.angle = v.tow = 0; v.wheel = wheelOf(v); }
  }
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
