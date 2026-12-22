// scenery.js — o que fica em volta da pista: árvores, carros, arquibancadas,
// guarda-sóis, mar... Só enfeite (não bate em nada). Desenhado em unidades do
// mundo, uma vez, dentro da imagem da pista.
import { rng } from './race.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {{ x0: number, y0: number, x1: number, y1: number }} Box */

/** Que tipo de lugar é esta pista. @param {any} def */
export function themeOf(def) {
  if (def.group === 'f1') return 'f1';
  if (def.group === 'praia' || def.surface === 'areia') return 'praia';
  if (def.surface === 'neve') return 'neve';
  if (def.surface === 'grama') return 'jardim';
  if (def.group === 'rally' || def.surface === 'cascalho') return 'mato';
  if (def.group === 'brasil') return 'brasil';
  if (def.surface === 'asfalto') return 'rua';
  return 'terra';
}

/** Cor do chão em volta, por tema. */
export const GROUND = { f1: '#4d8b3a', praia: '#f3e2b3', neve: '#f1f5f9', jardim: '#3f7d32', mato: '#5f7f3a', brasil: '#6a9a45', rua: '#9ca3af', terra: '#a0744a' };

const circle = (/** @type {Ctx} */ c, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {string} */ col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const shadow = (/** @type {Ctx} */ c, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ rx, ry = rx * 0.8) => { c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(x + 0.4, y + 0.45, rx, ry, 0, 0, 7); c.fill(); };
const pick = (/** @type {() => number} */ r, /** @type {string[]} */ a) => a[Math.floor(r() * a.length)];

/** Peças: [raio que ocupa, desenho] (o Taco de Rua também usa). @type {Record<string, [number, (c: Ctx, x: number, y: number, r: () => number) => void]>} */
export const PIECES = {
  tree: [1.6, (c, x, y, r) => {
    shadow(c, x, y, 1.6);
    circle(c, x, y, 1.5, '#1f5f2c');
    for (let k = 0; k < 5; k++) circle(c, x + Math.cos(k * 1.3) * 0.8, y + Math.sin(k * 1.3) * 0.8, 0.75, pick(r, ['#2f7d3a', '#3c9143', '#347f35']));
    circle(c, x - 0.4, y - 0.4, 0.55, '#5cb458');
  }],
  pine: [1.3, (c, x, y) => {
    shadow(c, x, y, 1.2);
    for (const [rad, col] of /** @type {[number, string][]} */ ([[1.3, '#14532d'], [0.9, '#1b6b39'], [0.5, '#25854a']])) {
      c.fillStyle = col; c.beginPath();
      for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, d = k % 2 ? rad * 0.6 : rad; c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
      c.fill();
    }
  }],
  snowpine: [1.3, (c, x, y, r) => { PIECES.pine[1](c, x, y, r); for (let k = 0; k < 6; k++) circle(c, x + Math.cos(k) * 0.7, y + Math.sin(k) * 0.7, 0.2, '#fff'); }],
  palm: [1.8, (c, x, y) => {
    shadow(c, x, y, 1.4);
    circle(c, x, y, 0.3, '#8b5a2b');
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + 0.3;
      c.fillStyle = k % 2 ? '#2e8b45' : '#3aa655';
      c.beginPath(); c.ellipse(x + Math.cos(a) * 0.95, y + Math.sin(a) * 0.95, 1, 0.3, a, 0, 7); c.fill();
    }
    circle(c, x - 0.15, y, 0.2, '#7a4a21'); circle(c, x + 0.2, y + 0.1, 0.2, '#7a4a21');
  }],
  bush: [0.8, (c, x, y) => { shadow(c, x, y, 0.8); for (const [a, b, d] of [[-0.35, 0, 0.5], [0.35, 0.05, 0.5], [0, -0.3, 0.55]]) circle(c, x + a, y + b, d, '#3c8a3c'); circle(c, x - 0.1, y - 0.35, 0.22, '#63ad54'); }],
  flowers: [0.9, (c, x, y, r) => {
    const col = pick(r, ['#f43f5e', '#facc15', '#e879f9', '#fff', '#fb923c']);
    for (let k = 0; k < 6; k++) {
      const fx = x + (r() - 0.5) * 1.6, fy = y + (r() - 0.5) * 1.6;
      circle(c, fx, fy, 0.22, col); circle(c, fx, fy, 0.08, '#854d0e');
    }
  }],
  tuft: [0.5, (c, x, y) => { c.strokeStyle = '#4d7c2f'; c.lineWidth = 0.1; for (const d of [-0.3, -0.1, 0.1, 0.3]) { c.beginPath(); c.moveTo(x + d * 0.6, y + 0.3); c.lineTo(x + d * 1.4, y - 0.3); c.stroke(); } }],
  rock: [0.9, (c, x, y, r) => {
    shadow(c, x, y, 0.8, 0.6);
    c.fillStyle = pick(r, ['#8b8f96', '#7c746c', '#9ca3af']); c.beginPath();
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, d = 0.55 + r() * 0.35; c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    c.fill(); circle(c, x - 0.2, y - 0.25, 0.18, 'rgba(255,255,255,0.45)');
  }],
  car: [2.2, (c, x, y, r) => {
    c.save(); c.translate(x, y); c.rotate(Math.floor(r() * 4) * Math.PI / 2);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(-1.6, -0.6, 3.6, 2);
    c.fillStyle = '#111'; for (const [a, b] of [[-1.3, -1], [0.7, -1], [-1.3, 0.75], [0.7, 0.75]]) c.fillRect(a, b, 0.6, 0.25);
    c.fillStyle = pick(r, ['#dc2626', '#2563eb', '#f59e0b', '#10b981', '#e5e7eb']);
    c.beginPath(); c.roundRect(-1.8, -0.9, 3.6, 1.8, 0.5); c.fill();
    c.fillStyle = '#bae6fd'; c.fillRect(0.35, -0.7, 0.55, 1.4); c.fillRect(-1.05, -0.65, 0.4, 1.3);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(-0.6, -0.7, 0.9, 1.4);
    c.restore();
  }],
  house: [3.2, (c, x, y, r) => {
    const roof = pick(r, ['#b91c1c', '#c2410c', '#7c3aed', '#0369a1']);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x - 2.2, y - 1.6, 5, 4.2);
    c.fillStyle = roof; c.fillRect(x - 2.5, y - 2, 5, 4);
    c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x - 2.5, y - 2, 5, 2);
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 0.08;
    for (let k = -2; k <= 2; k += 0.6) { c.beginPath(); c.moveTo(x + k, y - 2); c.lineTo(x + k, y + 2); c.stroke(); }
    c.beginPath(); c.moveTo(x - 2.5, y); c.lineTo(x + 2.5, y); c.stroke();
    c.fillStyle = '#57534e'; c.fillRect(x + 1.2, y - 1.5, 0.7, 0.7);
  }],
  hopscotch: [2.2, (c, x, y) => {
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 0.1; c.font = 'bold 0.6px system-ui'; c.fillStyle = 'rgba(255,255,255,0.75)'; c.textAlign = 'center'; c.textBaseline = 'middle';
    [[0, 1.6], [0, 0.6], [-0.5, -0.4], [0.5, -0.4], [0, -1.4]].forEach(([a, b], k) => { c.strokeRect(x + a - 0.5, y + b - 0.5, 1, 1); c.fillText(String(k + 1), x + a, y + b); });
  }],
  chalk: [1.2, (c, x, y, r) => {
    const col = pick(r, ['#fde047', '#f9a8d4', '#93c5fd', '#fff']);
    c.strokeStyle = col; c.lineWidth = 0.12;
    c.beginPath();
    if (r() < 0.5) { // sol
      c.arc(x, y, 0.5, 0, 7);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; c.moveTo(x + Math.cos(a) * 0.65, y + Math.sin(a) * 0.65); c.lineTo(x + Math.cos(a), y + Math.sin(a)); }
    } else { // coração
      c.moveTo(x, y + 0.7); c.bezierCurveTo(x - 1.3, y - 0.2, x - 0.5, y - 1, x, y - 0.3); c.bezierCurveTo(x + 0.5, y - 1, x + 1.3, y - 0.2, x, y + 0.7);
    }
    c.stroke();
  }],
  drain: [0.9, (c, x, y) => { c.fillStyle = '#4b5563'; c.fillRect(x - 0.8, y - 0.55, 1.6, 1.1); c.fillStyle = '#111827'; for (let k = -0.6; k < 0.6; k += 0.3) c.fillRect(x + k, y - 0.4, 0.14, 0.8); }],
  leaf: [0.5, (c, x, y, r) => { for (let k = 0; k < 3; k++) { c.fillStyle = pick(r, ['#ca8a04', '#b45309', '#65a30d']); c.beginPath(); c.ellipse(x + (r() - 0.5), y + (r() - 0.5), 0.28, 0.14, r() * 3, 0, 7); c.fill(); } }],
  umbrella: [2, (c, x, y, r) => {
    const col = pick(r, ['#ef4444', '#2563eb', '#16a34a', '#db2777']);
    c.fillStyle = pick(r, ['#60a5fa', '#f472b6', '#fbbf24']); c.save(); c.translate(x + 1, y + 0.9); c.rotate(0.3); c.fillRect(-0.7, -0.4, 1.9, 1.1); c.restore();
    shadow(c, x, y, 1.5);
    for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? col : '#fff'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, 1.5, (k / 8) * Math.PI * 2, ((k + 1) / 8) * Math.PI * 2); c.fill(); }
    circle(c, x, y, 0.18, '#334155');
  }],
  shell: [0.6, (c, x, y, r) => {
    const a = r() * 6;
    c.fillStyle = pick(r, ['#fda4af', '#fed7aa', '#fff']); c.beginPath(); c.moveTo(x, y); c.arc(x, y, 0.45, a, a + 2.2); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = 0.04; for (let k = 0.3; k < 2; k += 0.45) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a + k) * 0.45, y + Math.sin(a + k) * 0.45); c.stroke(); }
  }],
  ball: [1, (c, x, y) => { shadow(c, x, y, 0.75); ['#ef4444', '#fff', '#3b82f6', '#fff', '#facc15', '#fff'].forEach((col, k) => { c.fillStyle = col; c.beginPath(); c.moveTo(x, y); c.arc(x, y, 0.75, k, k + 1.1); c.fill(); }); }],
  castle: [1.4, (c, x, y) => {
    shadow(c, x, y, 1.2);
    c.fillStyle = '#d9b36a'; c.fillRect(x - 0.9, y - 0.9, 1.8, 1.8);
    for (const [a, b] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) { circle(c, x + a, y + b, 0.45, '#c99d52'); circle(c, x + a, y + b, 0.22, '#e8c787'); }
    c.fillStyle = '#ef4444'; c.beginPath(); c.moveTo(x, y - 0.5); c.lineTo(x + 0.8, y - 0.25); c.lineTo(x, y); c.fill();
  }],
  snowman: [1.2, (c, x, y) => { shadow(c, x, y, 1); circle(c, x, y + 0.3, 0.85, '#fff'); circle(c, x, y - 0.55, 0.55, '#fff'); circle(c, x - 0.18, y - 0.65, 0.08, '#111'); circle(c, x + 0.18, y - 0.65, 0.08, '#111'); c.fillStyle = '#f97316'; c.beginPath(); c.moveTo(x, y - 0.5); c.lineTo(x + 0.55, y - 0.4); c.lineTo(x, y - 0.35); c.fill(); }],
  tires: [1.2, (c, x, y, r) => { for (const [a, b] of [[-0.55, -0.3], [0.55, -0.3], [0, 0.55]]) { shadow(c, x + a, y + b, 0.55); circle(c, x + a, y + b, 0.55, '#111827'); circle(c, x + a, y + b, 0.25, r() < 0.5 ? '#dc2626' : '#e5e7eb'); } }],
  stand: [4.2, (c, x, y, r) => {
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x - 3.1, y - 1.7, 7, 4.3);
    c.fillStyle = '#64748b'; c.fillRect(x - 3.5, y - 2.1, 7, 4.2);
    for (let row = 0; row < 4; row++) {
      c.fillStyle = '#475569'; c.fillRect(x - 3.3, y - 1.9 + row, 6.6, 0.75);
      for (let k = 0; k < 14; k++) if (r() < 0.8) circle(c, x - 3.05 + k * 0.47, y - 1.55 + row, 0.2, pick(r, ['#ef4444', '#facc15', '#3b82f6', '#fff', '#22c55e', '#f97316']));
    }
    c.fillStyle = '#e11d48'; c.fillRect(x - 3.5, y - 2.3, 7, 0.3);
  }],
  flag: [0.9, (c, x, y, r) => { c.strokeStyle = '#334155'; c.lineWidth = 0.12; c.beginPath(); c.moveTo(x, y + 0.8); c.lineTo(x, y - 0.9); c.stroke(); c.fillStyle = pick(r, ['#ef4444', '#22c55e', '#facc15', '#3b82f6']); c.beginPath(); c.moveTo(x, y - 0.9); c.lineTo(x + 1.1, y - 0.6); c.lineTo(x, y - 0.3); c.fill(); }],
};

/** O que aparece em cada tema (repetir um nome = aparecer mais). */
const MIX = {
  rua: ['house', 'house', 'house', 'car', 'car', 'tree', 'tree', 'hopscotch', 'chalk', 'drain', 'leaf', 'leaf', 'ball'],
  terra: ['tree', 'tree', 'house', 'rock', 'tuft', 'tuft', 'tuft', 'leaf', 'ball', 'bush'],
  jardim: ['tree', 'tree', 'bush', 'bush', 'flowers', 'flowers', 'flowers', 'tuft', 'rock', 'ball'],
  praia: ['umbrella', 'umbrella', 'umbrella', 'palm', 'palm', 'shell', 'shell', 'shell', 'ball', 'castle', 'rock'],
  neve: ['snowpine', 'snowpine', 'snowpine', 'snowman', 'rock', 'house'],
  mato: ['pine', 'pine', 'pine', 'tree', 'tree', 'bush', 'rock', 'rock', 'tuft', 'flag'],
  brasil: ['palm', 'palm', 'tree', 'house', 'stand', 'flag', 'flowers', 'bush', 'car'],
  f1: ['stand', 'stand', 'tires', 'tires', 'flag', 'flag', 'tree', 'bush'],
};

/**
 * Espalha os enfeites numa grade sorteada (sempre igual para a mesma pista),
 * longe da pista para não atrapalhar a leitura.
 * @param {import('./track.js').Track} T @param {Box} area
 */
export function placements(T, area) {
  const def = /** @type {any} */ (T.def);
  const theme = themeOf(def);
  const names = /** @type {Record<string, string[]>} */ (MIX)[theme];
  const r = rng([...String(def.id)].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7));
  const half = def.width / 2;
  // no mar da praia não nasce nada
  const bottom = theme === 'praia' ? T.bounds.y1 + 1 : area.y1;
  /** @type {{ name: string, x: number, y: number, size: number }[]} */
  const out = [];
  const CELL = 5.4;
  for (let gy = area.y0; gy < bottom; gy += CELL) {
    for (let gx = area.x0; gx < area.x1; gx += CELL) {
      if (r() < 0.25) continue;
      const x = gx + r() * CELL, y = gy + r() * CELL;
      const name = names[Math.floor(r() * names.length)];
      const size = PIECES[name][0];
      if (y + size > bottom) continue;
      const min = half + size + 0.9;
      if (T.pts.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < min * min)) continue;
      if (out.some((q) => Math.hypot(q.x - x, q.y - y) < (q.size + size) * 0.85)) continue;
      out.push({ name, x, y, size });
    }
  }
  return out;
}

/** @param {Ctx} c @param {import('./track.js').Track} T @param {Box} area */
export function drawScenery(c, T, area) {
  const theme = themeOf(T.def);
  if (theme === 'praia') {
    // mar embaixo, com espuma na beira
    const y = T.bounds.y1 + 2;
    const wave = (/** @type {number} */ dy, /** @type {string} */ col) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(area.x0, area.y1);
      for (let x = area.x0; x <= area.x1 + 2; x += 1) c.lineTo(x, y + dy + Math.sin(x * 0.7 + dy) * 0.45);
      c.lineTo(area.x1, area.y1); c.fill();
    };
    wave(-1.2, '#c9b27a'); wave(0, '#e0f2fe'); wave(0.5, '#38bdf8'); wave(3, '#0ea5e9'); wave(6.5, '#0284c7');
  }
  const r = rng(4242);
  for (const p of placements(T, area).sort((a, b) => a.y - b.y)) PIECES[p.name][1](c, p.x, p.y, r);
}
