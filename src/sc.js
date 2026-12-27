// sc.js — o mapa de Santa Catarina: contorno, rios, ilha e cidades, em longitude e
// latitude aproximadas, passados para a grade. É uma miniatura: a ilha, a baía e os
// rios estão maiores do que na escala, para dar para jogar.
import { COLS, ROWS } from './config.js';

const W = -54.05, E = -47.8, N = -25.75, S = -29.55;
/** Lugar do mapa (em células) de uma coordenada. @param {number} lon @param {number} lat */
export const place = (lon, lat) => ({ x: ((lon - W) / (E - W)) * COLS, y: ((N - lat) / (N - S)) * ROWS });

/** @typedef {[number, number]} P */
/** @type {P[]} divisa com a Argentina, o Rio Grande do Sul, o litoral e o Paraná */
const BORDER = [
  [-53.64, -26.26], [-53.72, -26.6], [-53.8, -27.0], [-53.83, -27.17], [-53.45, -27.12], [-53.2, -27.2], [-52.9, -27.2], [-52.6, -27.28], [-52.2, -27.3], [-51.9, -27.42], [-51.5, -27.5], [-51.2, -27.58], [-50.9, -27.78],
  [-50.6, -27.95], [-50.4, -28.1], [-50.1, -28.35], [-49.75, -28.55], [-49.95, -28.9], [-50.1, -29.2], [-49.72, -29.33], [-49.4, -29.05], [-49.0, -28.72], [-48.76, -28.5], [-48.65, -28.24], [-48.63, -28.03], [-48.72, -27.8], [-48.7, -27.55],
  [-48.6, -27.3], [-48.5, -27.13], [-48.6, -27.0], [-48.64, -26.9], [-48.6, -26.77], [-48.67, -26.63], [-48.52, -26.3], [-48.6, -26.0], [-48.9, -25.98], [-49.2, -26.0], [-49.5, -26.22], [-49.8, -26.12], [-50.4, -26.08], [-51.1, -26.23],
  [-51.3, -26.6], [-51.5, -26.6], [-52.0, -26.5], [-52.6, -26.42], [-53.1, -26.35], [-53.4, -26.25],
];
/** @type {P[]} */
const ISLAND = [[-48.48, -27.3], [-48.12, -27.3], [-48.0, -27.55], [-48.12, -27.92], [-48.42, -27.92], [-48.46, -27.6]];
/** @type {P[]} linha da costa: a leste dela é mar */
const COAST = [[-48.45, -25.7], [-48.6, -26.0], [-48.52, -26.3], [-48.67, -26.63], [-48.6, -26.77], [-48.64, -26.9], [-48.6, -27.0], [-48.5, -27.13], [-48.6, -27.3], [-48.7, -27.55], [-48.72, -27.8], [-48.63, -28.03], [-48.65, -28.24], [-48.76, -28.5], [-49.0, -28.72], [-49.4, -29.05], [-49.72, -29.33], [-49.95, -29.6]];
/** @type {P[][]} Itajaí-Açu, Rio do Peixe, Chapecó, Canoas, Tubarão e a baía da Babitonga */
const RIVERS = [
  [[-49.75, -27.2], [-49.4, -27.05], [-49.07, -26.88], [-48.85, -26.9], [-48.6, -26.9]],
  [[-51.15, -26.75], [-51.35, -27.15], [-51.6, -27.5]],
  [[-52.2, -26.62], [-52.5, -26.9], [-52.95, -27.2]],
  [[-49.6, -27.95], [-50.1, -27.65], [-50.6, -27.6], [-51.1, -27.6]],
  [[-49.25, -28.3], [-49.0, -28.48], [-48.75, -28.5]],
  [[-48.82, -26.28], [-48.6, -26.22], [-48.4, -26.2]],
];
/** @type {{ name: string, lon: number, lat: number, big?: boolean }[]} as cidades, na ordem em que a economia chega até elas */
export const CITIES = [
  { name: 'Blumenau', lon: -49.12, lat: -27.08, big: true }, { name: 'Itajaí', lon: -48.84, lat: -26.7, big: true }, { name: 'Joinville', lon: -48.98, lat: -26.32, big: true }, { name: 'Florianópolis', lon: -48.26, lat: -27.6, big: true },
  { name: 'Rio do Sul', lon: -49.66, lat: -27.38 }, { name: 'Lages', lon: -50.3, lat: -27.86, big: true }, { name: 'Criciúma', lon: -49.4, lat: -28.7, big: true }, { name: 'Tubarão', lon: -49.02, lat: -28.28 },
  { name: 'Mafra', lon: -49.85, lat: -26.4 }, { name: 'São Joaquim', lon: -49.92, lat: -28.2 }, { name: 'Caçador', lon: -50.9, lat: -26.75 }, { name: 'Joaçaba', lon: -51.7, lat: -27.12 }, { name: 'Chapecó', lon: -52.3, lat: -27.04, big: true }, { name: 'São Miguel do Oeste', lon: -53.45, lat: -26.75 },
];
/** Posição de cada cidade na grade. */
export const cities = () => CITIES.map((c) => ({ ...place(c.lon, c.lat), name: c.name, big: Boolean(c.big) }));

/** Serra catarinense: terra de araucária. @param {number} x @param {number} y */
export const highland = (x, y) => { const p = place(-50.1, -27.95); return ((x - p.x) / 10) ** 2 + ((y - p.y) / 6.5) ** 2 < 1; };

/** @param {P[]} poly */
const cells = (poly) => poly.map(([a, b]) => place(a, b));
/** @param {number} x @param {number} y @param {{ x: number, y: number }[]} q */
function inside(x, y, q) {
  let r = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i].y > y !== q[j].y > y && x < ((q[j].x - q[i].x) * (y - q[i].y)) / (q[j].y - q[i].y) + q[i].x) r = !r;
  return r;
}

/** Água e o que fica fora do estado. */
export function santaCatarina() {
  const border = cells(BORDER), island = cells(ISLAND), coast = cells(COAST);
  const grid = () => Array.from({ length: ROWS }, () => Array(COLS).fill(false)), water = grid(), outside = grid();
  const shore = (/** @type {number} */ y) => { for (let i = 1; i < coast.length; i++) if (y <= coast[i].y || i === coast.length - 1) { const a = coast[i - 1], b = coast[i], k = (y - a.y) / (b.y - a.y); return a.x + (b.x - a.x) * k; } return COLS; };
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const cx = x + 0.5, cy = y + 0.5;
    if (inside(cx, cy, border) || inside(cx, cy, island)) continue;
    if (cx > shore(cy)) water[y][x] = true; else outside[y][x] = true;
  }
  for (const r of RIVERS) {
    const p = cells(r);
    for (let i = 1; i < p.length; i++) {
      const n = Math.ceil(Math.max(Math.abs(p[i].x - p[i - 1].x), Math.abs(p[i].y - p[i - 1].y)) * 3);
      let lx = -1, ly = -1;
      for (let k = 0; k <= n; k++) {
        const x = Math.floor(p[i - 1].x + ((p[i].x - p[i - 1].x) * k) / n), y = Math.floor(p[i - 1].y + ((p[i].y - p[i - 1].y) * k) / n);
        if (!water[y] || x < 0 || x >= COLS) continue;
        if (lx >= 0 && lx !== x && ly !== y) water[ly][x] = true; // sem falha na diagonal: rio só se cruza por ponte
        water[y][x] = true; outside[y][x] = false; lx = x; ly = y;
      }
    }
  }
  return { water, outside };
}
