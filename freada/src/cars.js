// cars.js — carros populares brasileiros. Potência, peso, 0-100 km/h e máxima
// vêm de fichas e testes publicados (aproximados, variam por versão e ano).
// A distância de frenagem 100-0 só é publicada para o Sandero RS (37,4 m, dado
// da Renault); as dos outros são ESTIMATIVAS para o jogo.

/** @typedef {{ id: string, name: string, cv: number, kg: number, t100: number, vmax: number,
 *   brake100: number, latG: number, color: number, desc: string }} Car */

/** @type {Car[]} */
export const CARS = [
  { id: 'kwid', name: 'Kwid 1.0', cv: 71, kg: 820, t100: 13.2, vmax: 156, brake100: 44, latG: 0.8, color: 0x2563eb, desc: 'Levinho e fraco: perdoa a freada.' },
  { id: 'mobi', name: 'Mobi 1.0', cv: 74, kg: 965, t100: 13.8, vmax: 154, brake100: 44, latG: 0.82, color: 0x16a34a, desc: 'O mais calmo para aprender.' },
  { id: 'gol', name: 'Gol 1.0', cv: 84, kg: 960, t100: 12.3, vmax: 170, brake100: 43, latG: 0.84, color: 0xe5e7eb, desc: 'O clássico das ruas.' },
  { id: 'onix', name: 'Onix 1.0 Turbo', cv: 116, kg: 1115, t100: 10.1, vmax: 187, brake100: 40, latG: 0.86, color: 0xdc2626, desc: 'Turbo: sai bem das curvas.' },
  { id: 'polo', name: 'Polo 1.0 TSI', cv: 116, kg: 1147, t100: 10.1, vmax: 192, brake100: 39, latG: 0.89, color: 0x64748b, desc: 'Firme de curva.' },
  { id: 'sandero', name: 'Sandero RS 2.0', cv: 150, kg: 1161, t100: 8.0, vmax: 202, brake100: 37.4, latG: 0.98, color: 0xf8fafc, desc: 'O esportivo: freia tarde.' },
];

export const G = 9.81;
const CRR = 0.013;
const TRACTION = 0.55 * G; // limite de aderência na arrancada (tração dianteira)

/**
 * Ajusta o motor e o arrasto para o carro bater o 0-100 e a máxima da ficha.
 * @param {Car} car
 */
export function physics(car) {
  const P = car.cv * 735.5, vmax = car.vmax / 3.6;
  const build = (/** @type {number} */ eff) => {
    const power = P * eff;
    // na máxima, potência = arrasto do ar + rolagem
    const drag = Math.max(0.05, (power / vmax - CRR * car.kg * G) / (vmax * vmax));
    return { power, drag, car, brake: (100 / 3.6) ** 2 / (2 * car.brake100), lat: car.latG * G };
  };
  let lo = 0.3, hi = 1.3;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (zeroTo100(build(mid)) > car.t100) lo = mid; else hi = mid;
  }
  return build((lo + hi) / 2);
}
/** @typedef {ReturnType<typeof physics>} Phys */

/** Aceleração com o pé no fundo, na velocidade v (m/s). @param {Phys} p @param {number} v */
export const accel = (p, v) => Math.min(TRACTION, p.power / (p.car.kg * Math.max(v, 1))) - resist(p, v);

/** Perda por ar e rolagem. @param {Phys} p @param {number} v */
export const resist = (p, v) => (p.drag * v * v) / p.car.kg + (v > 0 ? CRR * G : 0);

/** @param {Phys} p */
export function zeroTo100(p) {
  let v = 0, t = 0;
  while (v < 100 / 3.6 && t < 60) { v += accel(p, v) * 0.02; t += 0.02; }
  return t;
}
