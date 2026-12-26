// cars.js — carros populares brasileiros. Potência, peso, 0-100 km/h e máxima
// vêm de fichas e testes publicados (aproximados, variam por versão e ano).
// A distância de frenagem 100-0 só é publicada para o Sandero RS (37,4 m, dado
// da Renault); as dos outros são ESTIMATIVAS para o jogo. Nos carros de corrida,
// potência e peso são dos fabricantes/categorias; 0-100, máxima, frenagem e
// aderência são estimativas.

/** @typedef {{ id: string, name: string, cv: number, kg: number, t100: number, vmax: number,
 *   brake100: number, latG: number, color: number, desc: string,
 *   race?: boolean, traction?: number, gears?: number }} Car
 * traction: aderência na arrancada, em g (padrão 0,55: tração dianteira, pneu de rua). */

/** @type {Car[]} */
export const CARS = [
  { id: 'kwid', name: 'Kwid 1.0', cv: 71, kg: 820, t100: 13.2, vmax: 156, brake100: 44, latG: 0.8, color: 0x2563eb, desc: 'Levinho e fraco: perdoa a freada.' },
  { id: 'mobi', name: 'Mobi 1.0', cv: 74, kg: 965, t100: 13.8, vmax: 154, brake100: 44, latG: 0.82, color: 0x16a34a, desc: 'O mais calmo para aprender.' },
  { id: 'gol', name: 'Gol 1.0', cv: 84, kg: 960, t100: 12.3, vmax: 170, brake100: 43, latG: 0.84, color: 0xe5e7eb, desc: 'O clássico das ruas.' },
  { id: 'onix', name: 'Onix 1.0 Turbo', cv: 116, kg: 1115, t100: 10.1, vmax: 187, brake100: 40, latG: 0.86, color: 0xdc2626, desc: 'Turbo: sai bem das curvas.' },
  { id: 'polo', name: 'Polo 1.0 TSI', cv: 116, kg: 1147, t100: 10.1, vmax: 192, brake100: 39, latG: 0.89, color: 0x64748b, desc: 'Firme de curva.' },
  { id: 'sandero', name: 'Sandero RS 2.0', cv: 150, kg: 1161, t100: 8.0, vmax: 202, brake100: 37.4, latG: 0.98, color: 0xf8fafc, desc: 'O esportivo: freia tarde.' },
  { id: 'rally2', name: 'Rally2 4x4', cv: 289, kg: 1230, t100: 3.9, vmax: 200, brake100: 31, latG: 1.3, color: 0x0ea5e9, race: true, traction: 1.1, gears: 5, desc: 'Carro de rali (tipo Fabia RS Rally2): tração nas quatro, arranca como um foguete.' },
  { id: 'stock', name: 'Stock Car', cv: 500, kg: 1100, t100: 3.4, vmax: 285, brake100: 27, latG: 1.6, color: 0xfacc15, race: true, traction: 0.95, gears: 6, desc: 'Stock Car Pro Series (2025): 500 cv, tração traseira e pneu slick.' },
  { id: 'cup', name: 'Porsche Cup', cv: 510, kg: 1260, t100: 3.5, vmax: 290, brake100: 28, latG: 1.55, color: 0xf97316, race: true, traction: 1.0, gears: 6, desc: 'Porsche 911 GT3 Cup (992): 510 cv, motor atrás, freia muito tarde.' },
];

export const G = 9.81;
const CRR = 0.013;

export const SHIFT = 0.22; // segundos sem força a cada troca de marcha
// velocidade no fim de cada marcha (fração da máxima)
const RATIOS = { 5: [0.3, 0.5, 0.72, 0.94, 1.12], 6: [0.27, 0.41, 0.56, 0.72, 0.89, 1.08] };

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
    return { power, drag, car, brake: (100 / 3.6) ** 2 / (2 * car.brake100), lat: car.latG * G,
      traction: (car.traction || 0.55) * G, tops: RATIOS[car.gears === 6 ? 6 : 5].map((r) => r * vmax) };
  };
  let lo = 0.3, hi = 2.2;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (zeroTo100(build(mid)) > car.t100) lo = mid; else hi = mid;
  }
  return build((lo + hi) / 2);
}
/** @typedef {ReturnType<typeof physics>} Phys */

/**
 * Marcha (1 a 5): sobe perto do corte de giro e só reduz bem abaixo dele, para
 * não ficar trocando sem parar. @param {Phys} p @param {number} v @param {number} [cur] marcha atual
 */
export function gearFor(p, v, cur = 1) {
  let g = cur;
  while (g < p.tops.length && v > p.tops[g - 1] * 0.97) g++;
  while (g > 1 && v < p.tops[g - 2] * 0.82) g--;
  return g;
}

/** Giro do motor, de 0 a 1 (1 = corte). @param {Phys} p @param {number} v @param {number} [gear] */
export const revs = (p, v, gear = gearFor(p, v)) => Math.max(0.14, Math.min(1, v / p.tops[gear - 1]));

/** Força do motor conforme o giro: fraco em baixa, cheio no meio, cai um pouco no corte. */
const band = (/** @type {number} */ r) => (r < 0.55 ? 0.55 + 0.82 * r : r > 0.9 ? 1 - (r - 0.9) * 1.2 : 1);

/** Empurrão do motor com o pé no fundo (m/s²), sem descontar o ar. @param {Phys} p @param {number} v */
export const drive = (p, v) => Math.min(p.traction, (p.power * band(revs(p, v))) / (p.car.kg * Math.max(v, 1)));

/** Aceleração com o pé no fundo, na velocidade v (m/s). @param {Phys} p @param {number} v */
export const accel = (p, v) => drive(p, v) - resist(p, v);

/** Perda por ar e rolagem. @param {Phys} p @param {number} v */
export const resist = (p, v) => (p.drag * v * v) / p.car.kg + (v > 0 ? CRR * G : 0);

/** Freio-motor ao tirar o pé (mais forte nas marchas baixas). @param {number} gear */
export const engineBrake = (gear) => Math.max(0.2, 0.95 - 0.13 * gear);

/** @param {Phys} p */
export function zeroTo100(p) {
  let v = 0, t = 0, gear = 1, cut = 0;
  while (v < 100 / 3.6 && t < 60) {
    const g = gearFor(p, v, gear);
    if (g > gear) cut = SHIFT;
    gear = g;
    v += (cut > 0 ? -resist(p, v) : accel(p, v)) * 0.01;
    cut -= 0.01; t += 0.01;
  }
  return t;
}
