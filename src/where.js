// where.js — onde dá para construir com a ferramenta na mão: verde pode, vermelho não pode.
import { COLS, ROWS } from './config.js';
import { game, works } from './state.js';
import { isWater, blocksRoad } from './grid.js';
import { hasStock, neighbors } from './roads.js';
import { fitsYard } from './zones.js';

/** @typedef {{ x: number, y: number }} Cell */
let sig = '', owner = /** @type {any} */ (null), good = /** @type {Cell[]} */ ([]), bad = /** @type {Cell[]} */ ([]);

/** Centro mais próximo onde a transportadora cabe, até `reach` células do toque. @param {number} x @param {number} y */
export function nearestYard(x, y, reach = 2.3) {
  let best = null, bd = reach;
  for (let j = Math.floor(y - reach); j <= y + reach; j++) for (let i = Math.floor(x - reach); i <= x + reach; i++) {
    const d = Math.hypot(i - x, j - y);
    if (d <= bd && (d < bd || !best) && fitsYard(i, j)) { best = { x: i, y: j }; bd = d; }
  }
  return best;
}
/** Terreno inteiro de cada lugar possível, e o resto da terra firme. */
export function yards() {
  const s = `${game.graphVersion}|${game.homes.length}|${works().length}|${game.motorways.length}|${COLS}x${ROWS}`;
  if (s === sig && owner === game) return { good, bad };
  sig = s; owner = game;
  const ok = new Set();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (fitsYard(x, y)) for (const i of [x - 1, x, x + 1]) ok.add(y * COLS + i);
  good = []; bad = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (ok.has(y * COLS + x)) good.push({ x, y }); else if (!isWater(x, y)) bad.push({ x, y });
  return { good, bad };
}
/** Cruzamentos que ainda podem receber rotatória ou semáforo. */
export const crossings = () => [...game.nodes.values()].filter((n) => n.type === 'none' && neighbors(n.x, n.y, false).length > 2);

/**
 * Pinta as marcas no chão. `to` leva do mapa para a tela; `z` é o tamanho de uma célula.
 * @param {CanvasRenderingContext2D} c @param {string} tool @param {Cell | null} hover @param {(x: number, y: number) => { x: number, y: number }} to @param {number} z
 */
export function drawWhere(c, tool, hover, to, z) {
  if (!game.running) return;
  const cells = (/** @type {Cell[]} */ list, /** @type {string} */ color) => {
    c.beginPath();
    for (const { x, y } of list) { [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].forEach(([a, b], i) => { const p = to(a, b); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); }); c.closePath(); }
    c.fillStyle = color; c.fill();
  };
  if (tool === 'depot' && hasStock('depot')) {
    const w = yards(); cells(w.bad, 'rgba(239,68,68,0.24)'); cells(w.good, 'rgba(34,197,94,0.42)');
  } else if ((tool === 'roundabout' || tool === 'light') && hasStock(tool)) {
    c.strokeStyle = '#22c55e'; c.fillStyle = 'rgba(34,197,94,0.35)'; c.lineWidth = z * 0.09;
    for (const n of crossings()) {
      c.beginPath();
      for (let i = 0; i <= 20; i++) { const p = to(n.x + 0.5 + Math.cos(i * Math.PI / 10) * 0.55, n.y + 0.5 + Math.sin(i * Math.PI / 10) * 0.55); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); }
      c.fill(); c.stroke();
    }
  } else if (tool === 'avenue' && hasStock('avenue')) {
    c.strokeStyle = 'rgba(34,197,94,0.6)'; c.lineWidth = z * 0.16; c.beginPath();
    for (const e of game.edges.values()) if (!e.isAvenue) { const a = to(e.a.x + 0.5, e.a.y + 0.5), b = to(e.b.x + 0.5, e.b.y + 0.5); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
    c.stroke();
  } else if ((tool === 'road' || tool === 'bridge') && hover) {
    // só em volta do dedo: prédios e, sem ponte no estoque, a água
    const near = [];
    for (let y = hover.y - 3; y <= hover.y + 3; y++) for (let x = hover.x - 3; x <= hover.x + 3; x++) if (x >= 0 && y >= 0 && x < COLS && y < ROWS && (blocksRoad(x, y) || (isWater(x, y) && !hasStock('bridge')))) near.push({ x, y });
    cells(near, 'rgba(239,68,68,0.36)');
  }
}
