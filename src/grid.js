// grid.js — grade, terreno e ocupação das células.
import { curveOf, nearest } from './express.js';
import { COLS, ROWS } from './config.js';
import { game, mulberry32, works } from './state.js';
import { santaCatarina, isSC } from './sc.js';

/** @param {number} x @param {number} y */
export const cellKey = (x, y) => `${x},${y}`;

/** Chave da aresta sem direção. @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 */
export function edgeKey(x1, y1, x2, y2) {
  return x1 < x2 || (x1 === x2 && y1 < y2) ? `${x1},${y1}|${x2},${y2}` : `${x2},${y2}|${x1},${y1}`;
}

/** Área construível (a borda fica livre). @param {number} x @param {number} y */
export const isInside = (x, y) => x >= 1 && x < COLS - 1 && y >= 2 && y < ROWS - 2 && !(game.outside && game.outside[y] && game.outside[y][x]);

/** @param {number} x @param {number} y */
export const isWater = (x, y) => Boolean(game.water[y] && game.water[y][x]);

/** Centro da célula em coordenadas de mundo (unidade = 1 célula). @param {number} x @param {number} y */
export const center = (x, y) => ({ x: x + 0.5, y: y + 0.5 });

/** Célula sob um ponto do mundo. @param {number} wx @param {number} wy */
export const cellAt = (wx, wy) => ({ x: Math.floor(wx), y: Math.floor(wy) });

/** Terreno da partida: água e, no mapa de Santa Catarina, o que fica fora do estado. @param {any} g @param {string} map @param {number} seed */
export function setTerrain(g, map, seed) {
  if (isSC(map)) Object.assign(g, santaCatarina(map));
  else { g.water = generateTerrain(map, seed); g.outside = null; }
}

/** @param {string} mapType @param {number} [seed] código do mapa sorteado */
export function generateTerrain(mapType, seed = 1) {
  if (mapType === 'random') return randomTerrain(seed);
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
  } else if (mapType === 'lake') {
    // lago grande no meio (missão Volta ao Lago)
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (((x + 0.5 - COLS / 2) / 7) ** 2 + ((y + 0.5 - ROWS / 2) / 6.5) ** 2 < 1) water[y][x] = true;
      }
    }
  } else if (mapType === 'coast') {
    // litoral: o mar entra pela direita, com um rio desaguando nele
    const s = seed * 1.7, mouth = Math.floor(ROWS * (0.3 + 0.4 * Math.abs(Math.sin(s))));
    for (let y = 0; y < ROWS; y++) {
      const shore = Math.floor(COLS * 0.8 + Math.sin(y * 0.35 + s) * 1.8 + Math.sin(y * 0.13 + s * 2) * 1.4);
      for (let x = shore; x < COLS; x++) water[y][x] = true;
    }
    for (let x = Math.floor(COLS * 0.42); x < COLS; x++) {
      const y = mouth + Math.round(Math.sin(x * 0.3 + s) * 1.4);
      for (let d = 0; d <= 1; d++) if (y + d >= 0 && y + d < ROWS) water[y + d][x] = true;
    }
  } else if (mapType === 'meet') {
    // dois rios que se encontram e seguem juntos, mais largos
    const mx = COLS * 0.55, my = ROWS * 0.5;
    for (let x = 0; x < COLS; x++) {
      const k = x / mx, up = my * k + 1, low = ROWS - 1 - (ROWS - my) * k;
      const rows = x < mx ? [Math.round(up + Math.sin(x * 0.4)), Math.round(low + Math.cos(x * 0.4))] : [Math.round(my + Math.sin(x * 0.4)), Math.round(my + Math.sin(x * 0.4)) + 1];
      for (const y of rows) for (let d = 0; d <= 1; d++) if (y + d >= 0 && y + d < ROWS) water[y + d][x] = true;
    }
  } else if (mapType === 'island') {
    // uma ilha no meio, com um canal de 2 células em volta e continente dos lados
    const rx = COLS * 0.27, ry = ROWS * 0.36;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const dx = x + 0.5 - COLS / 2, dy = y + 0.5 - ROWS / 2, d = Math.hypot(dx / rx, dy / ry), edge = Math.hypot(dx / (rx + 2.2), dy / (ry + 2.2));
        if (d > 1 && edge < 1) water[y][x] = true;
      }
    }
  } else if (mapType === 'lakes') {
    // várias lagoas espalhadas
    const rnd = mulberry32(seed * 911 + 5), n = Math.round((COLS * ROWS) / 120);
    for (let l = 0; l < n; l++) {
      const cx = COLS * ((l + 0.5) / n) + (rnd() - 0.5) * 3, cy = 4 + rnd() * (ROWS - 8), rx = 1.6 + rnd() * 1.6, ry = 1.4 + rnd() * 1.4;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 < 1) water[y][x] = true;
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

/**
 * Mapa sorteado pelo código: 1 ou 2 rios que serpenteiam (de cima a baixo ou de
 * um lado ao outro) e alguns lagos. Sempre deixa pelo menos ~70% de terra.
 * @param {number} seed @param {number} [tries]
 */
export function randomTerrain(seed, tries = 0) {
  const rnd = mulberry32(seed * 7919 + 13);
  const water = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const wet = (/** @type {number} */ x, /** @type {number} */ y) => {
    if (x >= 0 && x < COLS && y >= 0 && y < ROWS) water[y][x] = true;
  };
  const rivers = rnd() < 0.55 ? 1 : 2;
  for (let r = 0; r < rivers; r++) {
    const vertical = rnd() < 0.6;
    const len = vertical ? ROWS : COLS;
    const span = vertical ? COLS : ROWS;
    // os rios ficam longe das bordas e um do outro
    let pos = span * (rivers === 1 ? 0.35 + rnd() * 0.3 : r === 0 ? 0.22 + rnd() * 0.12 : 0.66 + rnd() * 0.12);
    const width = COLS * ROWS < 500 ? 2 : 2 + (rnd() < 0.4 ? 1 : 0); // mapa pequeno: rio mais estreito
    let drift = 0;
    for (let i = 0; i < len; i++) {
      drift = Math.max(-0.9, Math.min(0.9, drift + (rnd() - 0.5) * 0.7));
      pos = Math.max(3, Math.min(span - 4 - width, pos + drift));
      for (let w = 0; w < width; w++) {
        if (vertical) wet(Math.floor(pos) + w, i);
        else wet(i, Math.floor(pos) + w);
      }
    }
  }
  const lakes = Math.floor(rnd() * 3) + (COLS * ROWS > 1000 ? 1 : 0);
  for (let l = 0; l < lakes; l++) {
    const cx = 4 + rnd() * (COLS - 8), cy = 4 + rnd() * (ROWS - 8);
    const rx = 1.5 + rnd() * 2, ry = 1.2 + rnd() * 1.6;
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) {
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
        if (d < 1 + (rnd() - 0.5) * 0.35) wet(x, y);
      }
    }
  }
  // água demais: gera de novo a partir do código (determinístico, o mesmo código dá o mesmo mapa)
  const total = water.flat().filter(Boolean).length;
  if (total > COLS * ROWS * 0.3 && tries < 8) return randomTerrain(seed + 1000, tries + 1);
  return water;
}

/** Um código de mapa novo (5 dígitos). */
export const newSeed = () => 10000 + Math.floor(Math.random() * 90000);

/** Células cobertas pelo prédio de uma fábrica ou comércio (a fileira do meio). @param {{x:number,y:number}} b */
export const footprint = (b) => (/** @type {any} */ (b).deep ? [0, -1] : [0]).flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: b.x + dx, y: b.y + dy })));
/** O ponto (medido no mapa) cai no terreno deste prédio, com esta folga? O pátio fundo ocupa também a fileira de trás. @param {any} b @param {number} x @param {number} y @param {number} mx @param {number} my */
export const onYard = (b, x, y, mx, my) => Math.abs(x - b.x - 0.5) < mx && y - b.y - 0.5 < my && y - b.y - 0.5 > -my - (b.deep ? 1 : 0);
/**
 * Há espaço livre atrás para o pátio fundo (dois quadrados), sem rua, água, casa nem o terreno de outro prédio?
 * @param {number} x @param {number} y @param {any} [self]
 */
export function roomBehind(x, y, self) {
  for (const cx of [x - 1, x, x + 1]) {
    if (!isInside(cx, y - 1) || isWater(cx, y - 1) || game.adj.get(cellKey(cx, y - 1))?.size || game.zones.get(cellKey(cx, y - 1)) === 'R' || underExpress(cx + 0.5, y - 0.5, 0.95)) return false;
    if (game.homes.some((h) => h.x === cx && h.y === y - 1)) return false;
  }
  return !works().some((b) => b !== self && Math.abs(b.x - x) <= 2 && (b.y === y - 1 || b.y === y - 2)); // a rua de quem está atrás também conta
}

/** Estrada não pode passar por cima de fábrica nem de comércio. @param {number} x @param {number} y */
export function blocksRoad(x, y) {
  for (const b of works()) {
    if ((b.y === y || (b.deep && b.y - 1 === y)) && Math.abs(b.x - x) <= 1) return true;
  }
  return false;
}

/** Tem via expressa passando a menos de `r` deste ponto (em coordenadas do mapa)? @param {number} x @param {number} y @param {number} r */
export function underExpress(x, y, r) {
  return game.motorways.some((m) => nearest(curveOf(m), x, y).dist < r);
}

/** Célula ocupada por qualquer prédio ou por baixo de uma via expressa (para não nascer prédio em cima de prédio). @param {number} x @param {number} y */
export function isOccupied(x, y) {
  if (underExpress(x + 0.5, y + 0.5, 0.85)) return true;
  for (const r of game.homes) if (r.x === x && r.y === y) return true;
  for (const b of works()) {
    if (Math.abs(b.x - x) <= 1 && y - b.y <= 1 && y - b.y >= (b.deep ? -2 : -1)) return true;
  }
  return false;
}
