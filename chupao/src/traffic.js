// traffic.js — caminhões e trens com física própria: cada um acelera, freia atrás do da frente,
// entra numa faixa livre do terminal, enche embaixo da esteira e só sai com a pista livre.
// Todos andam para -x. O dinheiro é conta do sim.js; aqui é só o movimento.
import { RADIUS } from './terrain.js';

export const YARD = RADIUS + 11, ROAD = YARD + 35, RAIL = YARD + 45, LANE = ROAD - 1.9;
export const BAYS = [YARD + 13.5, YARD + 19.5, YARD + 25.5]; // faixas de carga
export const GATE = 17; // x da esteira que enche todo mundo
const CHOOSE = GATE + 84, IN = GATE + 27, OUT = GATE - 13, FAR = 300;
/** metros da origem até a frente, até a traseira e até o meio da caçamba @type {Record<string, [number, number, number]>} */
export const LENGTH = { kombi: [3.1, 3.1, 1.4], toco: [4, 7.2, 2.9], truck: [4, 9.8, 4.1], carreta: [4, 16, 7.3], trem: [23, 33, 0] };
const smooth = (/** @type {number} */ t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/** @typedef {{ k: string, x: number, v: number, bay: number, gone: boolean, fill: number, filling: boolean, stuck: boolean }} Car
 * bay: faixa de carga (-1 = ainda na estrada); gone: já carregou e está saindo */

/** z do trajeto de quem usa uma faixa. @param {number} bay @param {number} x */
export const lane = (bay, x) => (bay < 0 ? LANE : LANE + (BAYS[bay] - LANE) * smooth((GATE + 79 - x) / 52) * (1 - smooth((OUT - x) / 52)));
/** Posição e direção do veículo no trajeto. @param {Car} c */
export function pose(c) {
  if (c.k === 'trem') return { x: c.x, z: RAIL, yaw: Math.PI };
  const back = LENGTH[c.k][1] * 0.75, z = lane(c.bay, c.x);
  return { x: c.x, z, yaw: Math.atan2(lane(c.bay, c.x + back) - z, -back) };
}

export function newTraffic() {
  /** @type {Map<any, Car>} */
  const cars = new Map();
  const behind = (/** @type {boolean} */ train, /** @type {Car} */ me) => { let x = FAR; for (const c of cars.values()) if (c !== me && (c.k === 'trem') === train) x = Math.max(x, c.x + LENGTH[c.k][1] + LENGTH[me.k][0] + 8); return x; };
  return {
    cars,
    /** @param {number} dt @param {{ k: string, stuck: number }[]} hauls @param {boolean} stock há areia para carregar */
    step(dt, hauls, stock) {
      for (const h of cars.keys()) if (!hauls.includes(/** @type {any} */ (h))) cars.delete(h);
      for (const h of hauls) if (!cars.has(h)) { /** @type {Car} */ const c = { k: h.k, x: 0, v: 20, bay: -1, gone: false, fill: 0, filling: false, stuck: false }; c.x = behind(h.k === 'trem', c); cars.set(h, c); }
      for (let left = Math.min(dt, 0.5); left > 1e-6; left -= 0.05) this.move(Math.min(0.05, left), stock);
      for (const h of hauls) { const c = /** @type {Car} */ (cars.get(h)); c.stuck = h.stuck > 0 && c.bay >= 0 && !c.gone; }
    },
    /** @param {number} dt @param {boolean} stock */
    move(dt, stock) {
      const all = [...cars.values()].sort((a, b) => a.x - b.x);
      for (const c of all) {
        const [front, rear, bed] = LENGTH[c.k], train = c.k === 'trem';
        let stop = -1e9, top = 24;
        for (const a of all) { // quem está à frente no mesmo caminho
          if (a === c || a.x > c.x || (a.k === 'trem') !== train) continue;
          const tail = a.x + LENGTH[a.k][1];
          if (train || a.bay === c.bay || tail > IN || (a.gone && c.gone)) stop = Math.max(stop, tail + front + (train ? 8 : 2.5));
        }
        c.filling = false;
        if (train) {
          if (c.x - front < GATE + 12 && c.x + rear > GATE) { top = stock || c.fill >= 1 ? 9 : 0; c.filling = top > 0 && c.x < GATE + 6; } // enche andando devagar
          c.fill = Math.max(c.fill, Math.min(1, (GATE - c.x + 2) / 27));
        } else {
          if (c.bay < 0 && c.x < CHOOSE + 45) { const free = BAYS.findIndex((_, i) => !all.some((a) => a.bay === i && !a.gone)); if (free >= 0) c.bay = free; }
          if (c.bay >= 0 && c.x < GATE + 85 && c.x > OUT - 52) top = 13; // devagar nas curvas do terminal
          if (c.bay < 0) stop = Math.max(stop, CHOOSE + front);
          else if (!c.gone) {
            const at = GATE - bed; stop = Math.max(stop, at);
            if (c.x - at < 0.4 && !c.stuck) {
              if (c.fill < 1) { c.filling = stock; if (stock) c.fill = Math.min(1, c.fill + dt / 2); }
              else if (!all.some((a) => a !== c && a.gone && a.x + LENGTH[a.k][1] > OUT)) c.gone = true;
            }
          }
        }
        const room = Math.max(0, c.x - stop - 0.05), want = Math.min(top, Math.sqrt(16 * room));
        c.v += Math.max(-30 * dt, Math.min(7 * dt, want - c.v));
        const go = Math.min(room, Math.max(0, c.v) * dt);
        c.x -= go; if (go >= room) c.v = Math.min(c.v, 1);
        if (c.x < -FAR) { c.x = behind(train, c); c.v = 24; c.bay = -1; c.gone = false; c.fill = 0; } // entregou: volta vazio pelo outro lado
      }
    },
  };
}
