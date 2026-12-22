// scenery.js — a vida em volta do campo (casas, árvores, bancos, guarda-sóis)
// e detalhes no chão. Só enfeite: a bola não bate em nada daqui. Desenhado em
// metros, com o y para cima.
import { PIECES } from '../../tampinha/src/scenery.js';
import { rng } from '../../tampinha/src/race.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {{ x0: number, y0: number, x1: number, y1: number }} Box */
/** @typedef {import('./venues.js').Venue} Venue */

/** Cor do chão fora do campo. @type {Record<string, string>} */
export const AROUND = { quintal: '#5f8a45', rua: '#9ca3af', praca: '#7a9d52', praia: '#e9d29a' };

/** @type {Record<string, string[]>} */
const MIX = {
  quintal: ['tree', 'tree', 'house', 'house', 'bush', 'flowers', 'rock'],
  rua: ['house', 'house', 'tree', 'car'],
  praca: ['tree', 'tree', 'tree', 'bush', 'flowers', 'house', 'car'],
  praia: ['umbrella', 'umbrella', 'palm', 'palm', 'castle', 'shell', 'ball'],
};

const box = (/** @type {Ctx} */ c, /** @type {string} */ col, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

/** Detalhes rasteiros dentro do campo. @param {Ctx} c @param {Venue} V @param {Box} B */
export function drawDetails(c, V, B) {
  const r = rng(77 + V.L);
  const w = B.x1 - B.x0, h = B.y1 - B.y0;
  if (V.id === 'quintal') {
    // grama cortada em faixas, moitinhas e florzinhas perto do muro
    for (let y = B.y0; y < B.y1; y += 3) box(c, 'rgba(255,255,255,0.07)', B.x0, y, w, Math.min(1.5, B.y1 - y));
    for (let i = 0; i < 60; i++) {
      const left = r() < 0.5, x = left ? B.x0 + 0.4 + r() * 1.2 : B.x1 - 0.4 - r() * 1.2, y = B.y0 + r() * h;
      if (i % 3) PIECES.tuft[1](c, x, y, r);
      else { c.fillStyle = i % 2 ? '#fde047' : '#fda4af'; c.beginPath(); c.arc(x, y, 0.16, 0, 7); c.fill(); }
    }
  } else if (V.id === 'rua') {
    // remendos no asfalto, bueiros e uma faixa de pedestre lá longe
    for (let i = 0; i < 9; i++) box(c, 'rgba(0,0,0,0.12)', B.x0 + r() * (w - 2), B.y0 + r() * h, 0.6 + r() * 1.6, 0.5 + r());
    for (const y of [B.y0 + 3, B.y1 - 4]) for (let x = B.x0 + 1; x < B.x1 - 1; x += 1.6) box(c, 'rgba(255,255,255,0.6)', x, y, 0.8, 2);
    PIECES.drain[1](c, B.x0 + 1, V.L / 2 - 2, r); PIECES.drain[1](c, B.x1 - 1, V.L / 2 + 6, r);
    // amarelinha de giz
    c.strokeStyle = 'rgba(253,224,71,0.8)'; c.lineWidth = 0.08;
    for (const [a, b] of [[0, 0], [0, 1], [-0.5, 2], [0.5, 2], [0, 3]]) c.strokeRect(B.x0 + 2.4 + a - 0.5, V.L + 4 + b, 1, 1);
  } else if (V.id === 'praca') {
    // calçamento redondo no meio e marcas na terra
    c.strokeStyle = 'rgba(255,240,200,0.14)'; c.lineWidth = 0.4;
    for (const rad of [2.6, 3.8]) { c.beginPath(); c.arc(0, V.L / 2, rad, 0, 7); c.stroke(); }
    for (let i = 0; i < 40; i++) PIECES.leaf[1](c, B.x0 + r() * w, B.y0 + r() * h, r);
  } else if (V.id === 'praia') {
    // pegadas e conchinhas
    c.fillStyle = 'rgba(120,90,40,0.28)';
    for (let i = 0; i < 22; i++) { c.beginPath(); c.ellipse(B.x0 + 2 + (i % 2 ? 0.35 : 0) + i * 0.14, B.y0 + 1 + i * 0.9, 0.14, 0.26, 0.15, 0, 7); c.fill(); }
    for (let i = 0; i < 14; i++) PIECES.shell[1](c, B.x1 - 0.5 - r() * 2.5, B.y0 + r() * h, r);
  }
  nearPlay(c, V, r);
}

/** Miudezas dos lados das casinhas, para o chão não ficar liso na hora de jogar. Sem amarelo, para não confundir com a bola. @param {Ctx} c @param {Venue} V @param {() => number} r */
function nearPlay(c, V, r) {
  if (V.id === 'rua') return;
  const spot = () => ({ x: (r() < 0.5 ? -1 : 1) * (1.6 + r() * 3.4), y: -3 + r() * (V.L + 6) });
  for (let i = 0; i < 46; i++) {
    const { x, y } = spot();
    if (V.id === 'praia') {
      if (i % 5 === 0) PIECES.shell[1](c, x, y, r);
      else { c.strokeStyle = i % 2 ? 'rgba(160,120,50,0.35)' : 'rgba(255,255,255,0.45)'; c.lineWidth = 0.07; c.beginPath(); c.arc(x, y - 0.5, 0.7, 1, 2.1); c.stroke(); }
    } else if (V.id === 'quintal') {
      if (i % 4 === 0) { for (let k = 0; k < 3; k++) { c.fillStyle = '#f8fafc'; c.beginPath(); c.arc(x + (r() - 0.5) * 0.5, y + (r() - 0.5) * 0.5, 0.07, 0, 7); c.fill(); } }
      else PIECES.tuft[1](c, x, y, r);
    } else {
      if (i % 4 === 0) PIECES.tuft[1](c, x, y, r);
      else { c.fillStyle = i % 2 ? 'rgba(80,45,20,0.45)' : 'rgba(230,200,160,0.6)'; c.beginPath(); c.ellipse(x, y, 0.1 + r() * 0.09, 0.08, r() * 3, 0, 7); c.fill(); }
    }
  }
}

/** Espalha enfeites por fora do campo. @param {Ctx} c @param {Venue} V @param {Box} B campo @param {Box} A área desenhada */
export function drawAround(c, V, B, A) {
  const r = rng([...V.id].reduce((n, ch) => n * 31 + ch.charCodeAt(0), 3) >>> 0);
  const names = MIX[V.id] || MIX.praca;
  // faixa livre ao redor do campo (muro, casa, calçada ou mar)
  const gapX = V.id === 'rua' ? 7.8 : 1, gapTop = 1, gapBottom = V.id === 'quintal' ? 3.6 : 1;
  /** @type {{ name: string, x: number, y: number, size: number }[]} */
  const out = [];
  const CELL = 3.8;
  for (let gy = A.y0; gy < A.y1; gy += CELL) {
    for (let gx = A.x0; gx < A.x1; gx += CELL) {
      const x = gx + r() * CELL, y = gy + r() * CELL;
      const name = names[Math.floor(r() * names.length)], size = PIECES[name][0];
      const inside = x + size > B.x0 - gapX && x - size < B.x1 + gapX && y + size > B.y0 - gapBottom && y - size < B.y1 + gapTop;
      if (inside || (V.id === 'praia' && x + size > B.x1)) continue;
      if (V.id === 'rua' && Math.abs(x) < B.x1 + gapX) continue; // a rua continua livre
      if (out.some((q) => Math.hypot(q.x - x, q.y - y) < (q.size + size) * 0.8)) continue;
      out.push({ name, x, y, size });
    }
  }
  for (const p of out.sort((a, b) => b.y - a.y)) PIECES[p.name][1](c, p.x, p.y, r);
  if (V.id === 'quintal') {
    // canteiro de flores junto do muro, por fora
    for (const x of [B.x0 - 1.2, B.x1 + 1.2]) for (let y = B.y0; y < B.y1; y += 2.2) PIECES.flowers[1](c, x, y, r);
    for (let x = B.x0 + 1; x < B.x1; x += 4) { box(c, '#7dd3fc', x, B.y0 - 2, 1.4, 1); box(c, '#fff', x + 0.66, B.y0 - 2, 0.08, 1); }
    box(c, '#92400e', -0.8, B.y0 - 2.2, 1.6, 1.6);
  } else if (V.id === 'rua') {
    for (const side of [-1, 1]) for (let y = B.y0; y < B.y1; y += 8) {
      const x = side * (B.x1 + 0.9);
      c.fillStyle = '#57534e'; c.beginPath(); c.arc(x, y + 4, 0.22, 0, 7); c.fill(); // poste
      PIECES.bush[1](c, x, y + 7, r);
    }
  } else if (V.id === 'praca') {
    // bancos e postes de luz em volta
    for (const side of [-1, 1]) for (let y = B.y0 + 3; y < B.y1 - 2; y += 9) {
      const x = side < 0 ? B.x0 - 0.9 : B.x1 + 0.3;
      box(c, 'rgba(0,0,0,0.25)', x + 0.2, y - 0.2, 0.7, 2.2); box(c, '#92400e', x, y, 0.6, 2.2); box(c, '#d6a05c', x + 0.15, y, 0.15, 2.2);
      c.fillStyle = 'rgba(254,240,138,0.45)'; c.beginPath(); c.arc(x + 0.3, y + 4.5, 0.9, 0, 7); c.fill();
      c.fillStyle = '#334155'; c.beginPath(); c.arc(x + 0.3, y + 4.5, 0.25, 0, 7); c.fill();
    }
  }
}
