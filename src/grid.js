// grid.js — grade, terreno e ocupação das células.
import { COLS, ROWS } from './config.js';
import { game } from './state.js';

/** @param {number} x @param {number} y */
export const cellKey = (x, y) => `${x},${y}`;

/** Chave da aresta sem direção. @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 */
export function edgeKey(x1, y1, x2, y2) {
  return x1 < x2 || (x1 === x2 && y1 < y2) ? `${x1},${y1}|${x2},${y2}` : `${x2},${y2}|${x1},${y1}`;
}

/** Área construível (a borda fica livre). @param {number} x @param {number} y */
export const isInside = (x, y) => x >= 1 && x < COLS - 1 && y >= 2 && y < ROWS - 2;

/** @param {number} x @param {number} y */
export const isWater = (x, y) => Boolean(game.water[y] && game.water[y][x]);

/** Centro da célula em coordenadas de mundo (unidade = 1 célula). @param {number} x @param {number} y */
export const center = (x, y) => ({ x: x + 0.5, y: y + 0.5 });

/** Célula sob um ponto do mundo. @param {number} wx @param {number} wy */
export const cellAt = (wx, wy) => ({ x: Math.floor(wx), y: Math.floor(wy) });

/** @param {string} mapType */
export function generateTerrain(mapType) {
  const water = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  if (mapType === 'valley') {
    for (let y = 0; y < ROWS; y++) {
      const c = Math.floor(COLS * 0.5 + Math.sin(y * 0.32) * 2.4);
      for (let dx = -1; dx <= 1; dx++) if (c + dx >= 0 && c + dx < COLS) water[y][c + dx] = true;
    }
  } else if (mapType === 'bay') {
    for (let y = 0; y < ROWS; y++) {
      const c1 = Math.floor(COLS * 0.33 + Math.cos(y * 0.28) * 1.4);
      const c2 = Math.floor(COLS * 0.67 + Math.sin(y * 0.26) * 1.4);
      for (let dx = 0; dx <= 1; dx++) {
        if (c1 + dx < COLS) water[y][c1 + dx] = true;
        if (c2 + dx < COLS) water[y][c2 + dx] = true;
      }
    }
  } else if (mapType === 'integrated') {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (x + y > COLS + ROWS - 14 && x + y < COLS + ROWS - 10) water[y][x] = true;
      }
    }
  }
  return water;
}

/** Células cobertas pelo prédio de uma fábrica ou comércio (a fileira do meio). @param {{x:number,y:number}} b */
export const footprint = (b) => [{ x: b.x - 1, y: b.y }, { x: b.x, y: b.y }, { x: b.x + 1, y: b.y }];

/** Estrada não pode passar por cima de fábrica nem de comércio. @param {number} x @param {number} y */
export function blocksRoad(x, y) {
  for (const b of [...game.factories, ...game.shops]) {
    if (b.y === y && Math.abs(b.x - x) <= 1) return true;
  }
  return false;
}

/** Célula ocupada por qualquer prédio (para não nascer prédio em cima de prédio). @param {number} x @param {number} y */
export function isOccupied(x, y) {
  for (const r of game.homes) if (r.x === x && r.y === y) return true;
  for (const b of [...game.factories, ...game.shops]) {
    if (Math.abs(b.x - x) <= 1 && Math.abs(b.y - y) <= 1) return true;
  }
  return false;
}
