// lots.js — o pátio de cada fábrica e comércio: vagas de carro à esquerda, doca de
// caminhão à direita. Medidas em células, a partir do centro do prédio (x para o
// leste, y para o sul); a rua de entrada fica em (0, 1).

/** Vagas de carro (centro de cada uma), de frente para o prédio. */
export const SPOTS = [-0.56, -0.84, -1.12, -1.4].map((x) => ({ x, y: 0.27 }));
/** Docas: o caminhão entra de ré e fica de frente para a rua. */
export const DOCKS = [{ x: 0.84, y: 0.06 }, { x: 1.24, y: 0.06 }];
/** Faixa de manobra. */
export const LANE = 0.6;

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
 * @typedef {{ x: number, y: number, back?: boolean }} Move
 */
/** @param {{ x: number, y: number }} b @param {Move[]} pts @returns {Move[]} */
const place = (b, pts) => pts.map((p) => ({ ...p, x: b.x + 0.5 + p.x, y: b.y + 0.5 + p.y }));

/** @param {any} b @param {number} i */
export const parkIn = (b, i) => place(b, [{ x: 0, y: LANE }, { x: SPOTS[i].x, y: LANE }, SPOTS[i]]);
/** @param {any} b @param {number} i */
export const parkOut = (b, i) => place(b, [{ x: SPOTS[i].x, y: LANE, back: true }, { x: 0, y: LANE }, { x: 0, y: 1 }]);
/** @param {any} b @param {number} i */
export const dockIn = (b, i) => place(b, [{ x: 0, y: LANE }, { x: DOCKS[i].x, y: LANE }, { ...DOCKS[i], back: true }]);
/** @param {any} b @param {number} i */
export const dockOut = (b, i) => place(b, [{ x: DOCKS[i].x, y: LANE }, { x: 0, y: LANE }, { x: 0, y: 1 }]);
/** Caminhão já parado na doca. @param {any} v @param {any} b @param {number} i */
export function setAtDock(v, b, i) { const [p] = place(b, [DOCKS[i]]); Object.assign(v, { x: p.x, y: p.y, angle: SOUTH, speed: 0 }); }

/** Segue a manobra devagar. Devolve true quando terminou. @param {any} v @param {number} dt */
export function maneuver(v, dt) {
  let left = LOT_SPEED * dt;
  while (v.moves.length && left > 0) {
    const m = v.moves[0], dx = m.x - v.x, dy = m.y - v.y, d = Math.hypot(dx, dy);
    if (d > 0.001) {
      const want = Math.atan2(dy, dx) + (m.back ? Math.PI : 0);
      let diff = (want - v.angle) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2; else if (diff < -Math.PI) diff += Math.PI * 2;
      v.angle += diff * Math.min(1, dt * 9);
    }
    if (d <= left) { v.x = m.x; v.y = m.y; left -= d; v.moves.shift(); } else { v.x += (dx / d) * left; v.y += (dy / d) * left; left = 0; }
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
