// render.js — desenha a fábrica vista de cima, com a câmera seguindo o Heitor,
// escuridão com a luz da lanterna e das lâmpadas, e os monstros.
import { KINDS, objective } from './sim.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
export const cam = { x: 0, y: 0, tile: 48, w: 0, h: 0, dpr: 1 };
/** @type {HTMLCanvasElement | null} */
let dark = null;

/** @param {number} w @param {number} h @param {number} dpr */
export function layout(w, h, dpr) {
  cam.w = w; cam.h = h; cam.dpr = dpr;
  cam.tile = Math.max(34, Math.min(60, Math.min(w, h) / 8.5));
}

/** @param {number} x */
const sx = (x) => (x - cam.x) * cam.tile + cam.w / 2;
const sy = (/** @type {number} */ y) => (y - cam.y) * cam.tile + cam.h / 2;

/** @param {import('./sim.js').Game} g @param {number} dt */
function follow(g, dt) {
  const W = g.W, t = cam.tile;
  const halfW = cam.w / 2 / t, halfH = cam.h / 2 / t;
  // a câmera pode passar um pouco da borda do mapa: em cima fica a barra do
  // jogo e embaixo os botões, e o Heitor não pode ficar escondido atrás deles
  const clamp = (/** @type {number} */ v, /** @type {number} */ half, /** @type {number} */ size, /** @type {number} */ lo, /** @type {number} */ hi) =>
    (size + lo + hi <= half * 2 ? (size + hi - lo) / 2 : Math.max(half - lo, Math.min(size - half + hi, v)));
  const bottom = (cam.h > cam.w ? 190 : 120) / t, top = 70 / t;
  const tx = clamp(g.hero.x, halfW, W.w, 0.5, 0.5), ty = clamp(g.hero.y, halfH, W.h, top, bottom);
  const k = dt > 0 ? 1 - Math.exp(-dt * 8) : 1;
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
}
export function snapCamera(/** @type {import('./sim.js').Game} */ g) { follow(g, 0); }

/** Retângulo arredondado. @param {Ctx} c */
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

/** Número "sorteado" fixo para cada casa do mapa. */
export const hash = (/** @type {number} */ x, /** @type {number} */ y) => (((x * 73856093) ^ (y * 19349663)) >>> 3) % 100;

/** Detalhes do piso: grades, manchas, faixas amarelas. @param {Ctx} c */
function floorDecor(c, x, y, px, py, T) {
  const h = hash(x, y);
  if (h < 7) { // grade de ventilação
    c.fillStyle = '#374151'; c.fillRect(px + T * 0.18, py + T * 0.18, T * 0.64, T * 0.64);
    c.fillStyle = '#111827'; for (let k = 0; k < 4; k++) c.fillRect(px + T * 0.24, py + T * (0.25 + k * 0.14), T * 0.52, T * 0.06);
  } else if (h < 14) { // mancha de óleo
    c.fillStyle = 'rgba(15,23,42,0.35)';
    c.beginPath(); c.ellipse(px + T * 0.45, py + T * 0.55, T * 0.28, T * 0.17, h, 0, 7); c.arc(px + T * 0.75, py + T * 0.35, T * 0.07, 0, 7); c.fill();
  } else if (h < 19) { // parafusos e porcas caídos
    c.strokeStyle = '#9ca3af'; c.lineWidth = T * 0.035;
    for (const [a, b] of [[0.3, 0.35], [0.62, 0.7], [0.72, 0.28]]) { c.beginPath(); c.arc(px + T * a, py + T * b, T * 0.055, 0, 7); c.stroke(); }
  } else if (h < 24) { // rachadura
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = T * 0.025;
    c.beginPath(); c.moveTo(px + T * 0.1, py + T * 0.3); c.lineTo(px + T * 0.38, py + T * 0.48); c.lineTo(px + T * 0.5, py + T * 0.42); c.lineTo(px + T * 0.85, py + T * 0.72); c.stroke();
  } else if (h < 28) { // faixa de atenção amarela e preta
    for (let k = 0; k < 6; k++) { c.fillStyle = k % 2 ? '#111827' : '#eab308'; c.fillRect(px + (k * T) / 6, py + T * 0.82, T / 6 + 1, T * 0.12); }
  }
}

/** Enfeites na frente das paredes: canos, engrenagens, janelas, luzes. @param {Ctx} c */
function wallDecor(c, x, y, px, py, T, t) {
  const h = hash(x, y);
  if (h < 16) { // cano com emendas
    c.fillStyle = '#64748b'; c.fillRect(px, py + T * 0.44, T + 1, T * 0.14);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(px, py + T * 0.46, T + 1, T * 0.03);
    c.fillStyle = '#334155'; c.fillRect(px + T * 0.42, py + T * 0.4, T * 0.14, T * 0.22);
    if (h < 4) { // vapor escapando
      const k = (t * 0.7 + h * 0.3) % 1;
      c.fillStyle = `rgba(226,232,240,${0.35 * (1 - k)})`;
      c.beginPath(); c.arc(px + T * 0.5, py + T * (0.4 - k * 0.5), T * (0.06 + k * 0.16), 0, 7); c.fill();
    }
  } else if (h < 24) { // engrenagem girando
    c.save(); c.translate(px + T * 0.5, py + T * 0.34); c.rotate(t * (h % 2 ? 0.8 : -0.8));
    c.fillStyle = '#a8a29e'; c.beginPath();
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, r = k % 2 ? T * 0.2 : T * 0.27; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fill();
    c.fillStyle = '#44403c'; c.beginPath(); c.arc(0, 0, T * 0.07, 0, 7); c.fill(); c.restore();
  } else if (h < 34) { // janela com a lua lá fora
    c.fillStyle = '#1e293b'; c.fillRect(px + T * 0.2, py + T * 0.12, T * 0.6, T * 0.42);
    c.fillStyle = '#60a5fa'; c.globalAlpha = 0.5; c.fillRect(px + T * 0.24, py + T * 0.16, T * 0.52, T * 0.34); c.globalAlpha = 1;
    c.fillStyle = '#1e293b'; c.fillRect(px + T * 0.48, py + T * 0.14, T * 0.04, T * 0.38);
  } else if (h < 40) { // luz piscando
    const on = Math.sin(t * 4 + h) > 0;
    c.fillStyle = on ? (h % 2 ? '#4ade80' : '#f87171') : '#475569';
    c.beginPath(); c.arc(px + T * 0.5, py + T * 0.22, T * 0.07, 0, 7); c.fill();
  }
}

/** @param {Ctx} c @param {import('./sim.js').Game} g @param {number} t */
function drawTiles(c, g, t) {
  const W = g.W, T = cam.tile;
  const x0 = Math.max(0, Math.floor(cam.x - cam.w / 2 / T) - 1), x1 = Math.min(W.w - 1, Math.ceil(cam.x + cam.w / 2 / T) + 1);
  const y0 = Math.max(0, Math.floor(cam.y - cam.h / 2 / T) - 1), y1 = Math.min(W.h - 1, Math.ceil(cam.y + cam.h / 2 / T) + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const k = W.tiles[y][x];
      const px = sx(x), py = sy(y);
      // piso: placas de metal (cada fase tem a sua cor)
      const floor = g.level?.floor || ['#5d6675', '#57606f'];
      c.fillStyle = floor[(x + y) % 2];
      c.fillRect(px, py, T + 1, T + 1);
      c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 1;
      c.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1);
      c.fillStyle = 'rgba(255,255,255,0.06)';
      for (const [a, b] of [[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]]) { c.beginPath(); c.arc(px + a * T, py + b * T, T * 0.035, 0, 7); c.fill(); }
      if (k === '.') floorDecor(c, x, y, px, py, T);
      if (k === '~') {
        c.fillStyle = '#4d7c0f';
        rr(c, px + 1, py + 1, T - 2, T - 2, T * 0.35); c.fill();
        c.fillStyle = 'rgba(190,242,100,0.45)';
        c.beginPath(); c.arc(px + T * (0.35 + Math.sin(t * 2 + x) * 0.1), py + T * 0.4, T * 0.09, 0, 7); c.fill();
        c.beginPath(); c.arc(px + T * 0.65, py + T * (0.65 + Math.cos(t * 1.7 + y) * 0.08), T * 0.06, 0, 7); c.fill();
      }
    }
  }
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const k = W.tiles[y][x];
      const px = sx(x), py = sy(y);
      if (k === '#') {
        // parede em bloco: topo claro e frente escura (parece alta)
        const below = y + 1 < W.h && W.tiles[y + 1][x] !== '#';
        c.fillStyle = '#0f172a';
        c.fillRect(px, py, T + 1, T + 1);
        c.fillStyle = g.level?.wall || '#7c5a3a';
        c.fillRect(px, py, T + 1, below ? T * 0.66 : T + 1);
        c.fillStyle = 'rgba(255,255,255,0.12)';
        c.fillRect(px, py, T + 1, T * 0.06);
        if (below) { c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(px, py + T * 0.66, T + 1, T * 0.34); }
        c.strokeStyle = 'rgba(0,0,0,0.3)';
        c.beginPath(); c.moveTo(px, py + T * 0.36); c.lineTo(px + T, py + T * 0.36);
        c.moveTo(px + T * (y % 2 ? 0.3 : 0.7), py); c.lineTo(px + T * (y % 2 ? 0.3 : 0.7), py + T * 0.36); c.stroke();
        if (below) wallDecor(c, x, y, px, py, T, t);
      } else if (k === 'x') {
        c.fillStyle = '#92400e'; rr(c, px + T * 0.08, py + T * 0.08, T * 0.84, T * 0.84, T * 0.08); c.fill();
        c.strokeStyle = '#78350f'; c.lineWidth = T * 0.06;
        c.beginPath(); c.moveTo(px + T * 0.15, py + T * 0.15); c.lineTo(px + T * 0.85, py + T * 0.85); c.moveTo(px + T * 0.85, py + T * 0.15); c.lineTo(px + T * 0.15, py + T * 0.85); c.stroke();
      } else if (k === 'T') {
        // gerador: apagado pede fusíveis; ligado fica verde
        c.fillStyle = '#334155'; rr(c, px + 1, py + 1, T - 2, T - 2, T * 0.12); c.fill();
        c.fillStyle = g.power ? '#22c55e' : '#64748b'; rr(c, px + T * 0.14, py + T * 0.14, T * 0.72, T * 0.5, T * 0.08); c.fill();
        c.font = `${T * 0.4}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('⚡', px + T / 2, py + T * 0.4);
        const n = g.fuses?.length || 0;
        for (let i = 0; i < n; i++) { c.fillStyle = g.power || g.fuses[i].taken ? '#facc15' : '#0f172a'; c.fillRect(px + T * (0.5 - n * 0.09 + i * 0.18), py + T * 0.72, T * 0.13, T * 0.18); }
        if (!g.power && Math.sin(t * 5) > 0) { c.strokeStyle = '#f87171'; c.lineWidth = 2; c.strokeRect(px + 1, py + 1, T - 2, T - 2); }
      } else if (k === 'D' || k === 'Q') {
        c.fillStyle = k === 'D' ? '#b91c1c' : '#1d4ed8'; c.fillRect(px, py, T + 1, T + 1);
        c.fillStyle = '#fde047';
        for (let i = -1; i < 4; i++) { c.beginPath(); c.moveTo(px + i * T * 0.3, py + T); c.lineTo(px + i * T * 0.3 + T * 0.15, py + T); c.lineTo(px + i * T * 0.3 + T * 0.45, py); c.lineTo(px + i * T * 0.3 + T * 0.3, py); c.fill(); }
        c.fillStyle = '#0f172a'; rr(c, px + T * 0.3, py + T * 0.32, T * 0.4, T * 0.36, T * 0.06); c.fill();
        c.font = `${T * 0.28}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🔑', px + T / 2, py + T / 2);
      } else if (k === 'E') {
        const glow = 0.5 + Math.sin(t * 3) * 0.2;
        c.fillStyle = '#0f766e'; c.fillRect(px, py, T + 1, T + 1);
        c.fillStyle = `rgba(94,234,212,${glow})`; rr(c, px + T * 0.18, py + T * 0.12, T * 0.64, T * 0.76, T * 0.1); c.fill();
        c.font = `${T * 0.42}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🚪', px + T / 2, py + T / 2);
      } else if (k === 'P') {
        c.fillStyle = '#7c3aed'; c.fillRect(px, py, T + 1, T + 1);
        c.fillStyle = '#a78bfa'; rr(c, px + T * 0.15, py + T * 0.12, T * 0.7, T * 0.76, T * 0.12); c.fill();
        c.font = `bold ${T * 0.5}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText('?', px + T / 2, py + T / 2 + T * 0.03);
      } else if (k === 'p') {
        c.strokeStyle = '#4ade80'; c.lineWidth = T * 0.08; c.strokeRect(px + T * 0.06, py + T * 0.06, T * 0.88, T * 0.88);
      } else if (k === 'H') {
        c.fillStyle = '#1d4ed8'; rr(c, px + T * 0.1, py + T * 0.04, T * 0.8, T * 0.92, T * 0.08); c.fill();
        c.fillStyle = '#1e3a8a';
        for (const yy of [0.18, 0.28, 0.38]) c.fillRect(px + T * 0.25, py + T * yy, T * 0.5, T * 0.05);
        c.fillStyle = '#93c5fd'; c.fillRect(px + T * 0.48, py + T * 0.1, T * 0.04, T * 0.82);
      } else if (k === 'C') {
        const on = g.checkpointsOn[g.W.checkpoints.findIndex((q) => Math.floor(q.x) === x && Math.floor(q.y) === y)];
        c.fillStyle = on ? 'rgba(74,222,128,0.35)' : 'rgba(148,163,184,0.25)';
        c.beginPath(); c.arc(px + T / 2, py + T / 2, T * 0.42, 0, 7); c.fill();
        c.strokeStyle = '#e2e8f0'; c.lineWidth = T * 0.05;
        c.beginPath(); c.moveTo(px + T * 0.4, py + T * 0.85); c.lineTo(px + T * 0.4, py + T * 0.15); c.stroke();
        c.fillStyle = on ? '#22c55e' : '#94a3b8';
        c.beginPath(); c.moveTo(px + T * 0.42, py + T * 0.15); c.lineTo(px + T * 0.8, py + T * 0.28); c.lineTo(px + T * 0.42, py + T * 0.42); c.fill();
      }
    }
  }
  // lâmpadas no teto
  for (const l of W.lamps) {
    c.fillStyle = '#fef9c3';
    c.beginPath(); c.arc(sx(l.x), sy(l.y), T * 0.14, 0, 7); c.fill();
  }
}

/** @param {Ctx} c @param {import('./sim.js').Game} g @param {number} t */
function drawItems(c, g, t) {
  const T = cam.tile;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  g.W.notes.forEach((n, i) => {
    if (g.notes[i]) return;
    const b = Math.sin(t * 3 + i) * T * 0.06;
    c.fillStyle = 'rgba(253,224,71,0.25)'; c.beginPath(); c.arc(sx(n.x), sy(n.y), T * 0.42, 0, 7); c.fill();
    c.font = `${T * 0.55}px system-ui`; c.fillText('📜', sx(n.x), sy(n.y) + b);
  });
  g.W.items.forEach((n, i) => {
    if (g.items[i]) return;
    const icon = g.riddle.items ? g.riddle.items[n.kind].icon : '⚙️';
    c.fillStyle = 'rgba(253,224,71,0.18)'; c.beginPath(); c.arc(sx(n.x), sy(n.y), T * 0.34, 0, 7); c.fill();
    if (icon !== '⚙️') { c.font = `${T * 0.48}px system-ui`; c.fillText(icon, sx(n.x), sy(n.y) + Math.sin(t * 3 + i) * T * 0.05); return; }
    c.save(); c.translate(sx(n.x), sy(n.y)); c.rotate(t * 1.5);
    c.fillStyle = '#facc15'; c.strokeStyle = '#a16207'; c.lineWidth = T * 0.04;
    c.beginPath();
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, r = k % 2 ? T * 0.22 : T * 0.3; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#a16207'; c.beginPath(); c.arc(0, 0, T * 0.08, 0, 7); c.fill();
    c.restore();
  });
  g.W.keys.forEach((n, i) => {
    if (g.keysTaken[i]) return;
    const x = sx(n.x), y = sy(n.y) + Math.sin(t * 4) * T * 0.05;
    const col = n.door === 'Q' ? '#3b82f6' : '#ef4444';
    c.fillStyle = n.door === 'Q' ? 'rgba(59,130,246,0.3)' : 'rgba(239,68,68,0.3)'; c.beginPath(); c.arc(x, y, T * 0.45, 0, 7); c.fill();
    c.fillStyle = col; rr(c, x - T * 0.26, y - T * 0.17, T * 0.52, T * 0.34, T * 0.06); c.fill();
    c.fillStyle = '#fff'; c.fillRect(x - T * 0.19, y - T * 0.09, T * 0.13, T * 0.1); c.fillRect(x - T * 0.19, y + T * 0.06, T * 0.38, T * 0.045);
  });
  for (const f of g.fuses || []) {
    if (f.taken) continue;
    const x = sx(f.x), y = sy(f.y) + Math.sin(t * 3 + f.x) * T * 0.05;
    c.fillStyle = 'rgba(250,204,21,0.25)'; c.beginPath(); c.arc(x, y, T * 0.38, 0, 7); c.fill();
    c.fillStyle = '#fde68a'; c.fillRect(x - T * 0.09, y - T * 0.18, T * 0.18, T * 0.36);
    c.fillStyle = '#94a3b8'; c.fillRect(x - T * 0.13, y - T * 0.24, T * 0.26, T * 0.09); c.fillRect(x - T * 0.13, y + T * 0.15, T * 0.26, T * 0.09);
    c.fillStyle = '#ea580c'; c.fillRect(x - T * 0.02, y - T * 0.14, T * 0.04, T * 0.28);
  }
  for (const f of g.toys || []) {
    if (f.taken) continue;
    c.fillStyle = 'rgba(244,114,182,0.25)'; c.beginPath(); c.arc(sx(f.x), sy(f.y), T * 0.38, 0, 7); c.fill();
    c.font = `${T * 0.48}px system-ui`; c.fillText('🐭', sx(f.x), sy(f.y));
  }
  if (g.lure) {
    // o ratinho de corda rodando e fazendo barulho
    const x = sx(g.lure.x), y = sy(g.lure.y);
    for (const k of [0, 0.5]) {
      const p = (t * 1.2 + k) % 1;
      c.strokeStyle = `rgba(244,114,182,${1 - p})`; c.lineWidth = 2; c.beginPath(); c.arc(x, y, T * (0.3 + p * 1.2), 0, 7); c.stroke();
    }
    c.font = `${T * 0.55}px system-ui`; c.fillText('🐭', x + Math.cos(t * 9) * T * 0.14, y + Math.sin(t * 9) * T * 0.1);
    c.font = `${T * 0.35}px system-ui`; c.fillText('🎵', x + T * 0.4, y - T * (0.4 + ((t * 0.8) % 0.4)));
  }
}

/** Mapinha no canto: o que já foi visto. @param {Ctx} c @param {any} g @param {number} t */
export function minimap(c, g, t) {
  const W = g.W;
  const s = Math.min(3.2, 128 / W.w, 100 / W.h);
  const x0 = cam.w - W.w * s - 10, y0 = 74;
  c.fillStyle = 'rgba(8,12,24,0.72)'; rr(c, x0 - 4, y0 - 4, W.w * s + 8, W.h * s + 8, 6); c.fill();
  const COLOR = /** @type {Record<string, string>} */ ({ D: '#ef4444', Q: '#3b82f6', T: g.power ? '#22c55e' : '#f59e0b', E: '#2dd4bf', H: '#60a5fa', C: '#a3e635' });
  for (let y = 0; y < W.h; y++) {
    for (let x = 0; x < W.w; x++) {
      if (!g.seen[y * W.w + x]) continue;
      const k = W.tiles[y][x];
      c.fillStyle = COLOR[k] || (k === '#' ? '#a8a29e' : k === 'x' ? '#78716c' : '#334155');
      c.fillRect(x0 + x * s, y0 + y * s, s + 0.4, s + 0.4);
    }
  }
  // a saída aparece sempre, para saber o rumo
  c.fillStyle = '#2dd4bf'; c.fillRect(x0 + W.exit.x * s - 1, y0 + W.exit.y * s - 1, s + 2, s + 2);
  c.fillStyle = Math.sin(t * 8) > 0 ? '#fff' : '#f97316';
  c.beginPath(); c.arc(x0 + g.hero.x * s, y0 + g.hero.y * s, s * 0.9 + 0.6, 0, 7); c.fill();
}

let helpAt = -1;
/** @type {{x:number,y:number} | null} */
let helpTo = null;
/** Muito tempo sem achar nada: uma setinha mostra o rumo. @param {Ctx} c @param {any} g @param {number} t */
function helpArrow(c, g, t) {
  if (g.t - g.lastProgress < 40) return;
  if (!helpTo || Math.abs(t - helpAt) > 1) { helpAt = t; helpTo = objective(g); }
  const a = Math.atan2(helpTo.y - g.hero.y, helpTo.x - g.hero.x);
  const d = cam.tile * (1.05 + Math.sin(t * 6) * 0.08);
  c.save(); c.translate(sx(g.hero.x), sy(g.hero.y)); c.rotate(a); c.translate(d, 0);
  c.fillStyle = 'rgba(250,204,21,0.9)';
  c.beginPath(); c.moveTo(cam.tile * 0.3, 0); c.lineTo(-cam.tile * 0.12, -cam.tile * 0.22); c.lineTo(-cam.tile * 0.12, cam.tile * 0.22); c.fill();
  c.restore();
}

/** Cone da lanterna do robô (para a criança ver para onde ele olha). @param {Ctx} c @param {import('./sim.js').Monster} m @param {string} col */
function cone(c, m, col) {
  const k = KINDS[m.kind];
  if (k.cone < -0.5 || m.state === 'chase') return;
  const half = Math.acos(k.cone);
  const T = cam.tile;
  c.fillStyle = col;
  c.beginPath(); c.moveTo(sx(m.x), sy(m.y));
  c.arc(sx(m.x), sy(m.y), k.sight * T, m.a - half, m.a + half); c.closePath(); c.fill();
}

/**
 * Um jogador (de frente, olhando para onde anda). O Heitor tem camisa laranja;
 * o Caçador do pega-pega, roxa com boné.
 * @param {Ctx} c @param {any} h @param {number} t @param {string} [shirt]
 */
function drawPerson(c, h, t, shirt = '#f97316') {
  const T = cam.tile;
  const x = sx(h.x), y = sy(h.y);
  if (h.hidden) {
    // espiando pela fresta do armário
    c.fillStyle = '#fff';
    for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * T * 0.09, y - T * 0.12, T * 0.05, 0, 7); c.fill(); }
    return;
  }
  if (h.grace > 0 && Math.floor(t * 10) % 2) c.globalAlpha = 0.5;
  const step = h.moving ? Math.sin(t * (h.running ? 18 : 12)) : 0;
  const lx = Math.cos(h.a), ly = Math.sin(h.a);
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(x, y + T * 0.3, T * 0.26, T * 0.1, 0, 0, 7); c.fill();
  // pernas
  c.fillStyle = '#1e3a8a';
  c.fillRect(x - T * 0.13, y + T * 0.08 + step * T * 0.04, T * 0.1, T * 0.2);
  c.fillRect(x + T * 0.03, y + T * 0.08 - step * T * 0.04, T * 0.1, T * 0.2);
  // camiseta (de time de futebol!)
  c.fillStyle = shirt; rr(c, x - T * 0.2, y - T * 0.12, T * 0.4, T * 0.28, T * 0.08); c.fill();
  c.fillStyle = '#fff'; c.font = `bold ${T * 0.15}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('10', x, y + T * 0.03);
  // cabeça
  c.fillStyle = '#f2c094'; c.beginPath(); c.arc(x, y - T * 0.3, T * 0.22, 0, 7); c.fill();
  c.fillStyle = '#4a2c17'; c.beginPath(); c.arc(x, y - T * 0.36, T * 0.22, Math.PI * 1.05, Math.PI * 1.95); c.fill();
  c.fillRect(x - T * 0.2, y - T * 0.42, T * 0.4, T * 0.07);
  if (h.cap) { c.fillStyle = h.cap; c.beginPath(); c.arc(x, y - T * 0.38, T * 0.2, Math.PI, 0); c.fill(); c.fillRect(x - T * 0.05, y - T * 0.4, T * 0.3, T * 0.06); }
  // olhos olhando para onde anda
  c.fillStyle = '#fff';
  for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * T * 0.08, y - T * 0.28, T * 0.055, 0, 7); c.fill(); }
  c.fillStyle = '#111827';
  for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * T * 0.08 + lx * T * 0.025, y - T * 0.28 + ly * T * 0.025, T * 0.03, 0, 7); c.fill(); }
  c.globalAlpha = 1;
}

/** @param {Ctx} c @param {import('./sim.js').Monster} m @param {import('./sim.js').Game} g @param {number} t @param {boolean} eyesOnly */
function drawMonster(c, m, g, t, eyesOnly) {
  const T = cam.tile;
  const x = sx(m.x), y = sy(m.y);
  const lx = Math.cos(Math.atan2(g.hero.y - m.y, g.hero.x - m.x)) * T * 0.03;
  const ly = Math.sin(Math.atan2(g.hero.y - m.y, g.hero.x - m.x)) * T * 0.03;
  const angry = m.state === 'chase';
  if (m.kind === 'gosma') {
    const wob = Math.sin(t * 5 + m.home.x) * T * 0.04;
    if (!eyesOnly) {
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(x, y + T * 0.3, T * 0.36, T * 0.1, 0, 0, 7); c.fill();
      c.fillStyle = angry ? '#65a30d' : '#84cc16';
      c.beginPath();
      c.moveTo(x - T * 0.4, y + T * 0.3);
      c.quadraticCurveTo(x - T * 0.45 - wob, y - T * 0.45, x, y - T * 0.48 + wob);
      c.quadraticCurveTo(x + T * 0.45 + wob, y - T * 0.45, x + T * 0.4, y + T * 0.3);
      for (let i = 3; i >= -3; i--) c.lineTo(x + (i / 3) * T * 0.4, y + T * (0.3 + (i % 2 ? 0.05 : -0.02)));
      c.fill();
      c.fillStyle = 'rgba(236,252,203,0.5)'; c.beginPath(); c.arc(x - T * 0.18, y - T * 0.25, T * 0.07, 0, 7); c.fill();
    }
    for (const s of [-1, 1]) {
      c.fillStyle = angry ? '#fecaca' : '#fff'; c.beginPath(); c.arc(x + s * T * 0.13, y - T * 0.14, T * 0.1, 0, 7); c.fill();
      c.fillStyle = '#111827'; c.beginPath(); c.arc(x + s * T * 0.13 + lx, y - T * 0.14 + ly, T * 0.05, 0, 7); c.fill();
    }
    if (!eyesOnly) { c.strokeStyle = '#365314'; c.lineWidth = T * 0.03; c.beginPath(); c.arc(x, y + T * 0.04, T * 0.1, 0.2, Math.PI - 0.2); c.stroke(); }
  } else {
    if (!eyesOnly) {
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(x, y + T * 0.32, T * 0.32, T * 0.1, 0, 0, 7); c.fill();
      c.strokeStyle = '#94a3b8'; c.lineWidth = T * 0.04;
      c.beginPath(); c.moveTo(x, y - T * 0.42); c.lineTo(x, y - T * 0.58); c.stroke();
      c.fillStyle = angry ? '#ef4444' : '#facc15'; c.beginPath(); c.arc(x, y - T * 0.6, T * 0.06, 0, 7); c.fill();
      c.fillStyle = '#9ca3af'; rr(c, x - T * 0.32, y - T * 0.42, T * 0.64, T * 0.5, T * 0.1); c.fill();
      c.fillStyle = '#6b7280'; rr(c, x - T * 0.24, y + T * 0.06, T * 0.48, T * 0.26, T * 0.06); c.fill();
      c.fillStyle = '#4b5563'; for (const s of [-1, 1]) c.fillRect(x + s * T * 0.36 - T * 0.04, y - T * 0.2, T * 0.08, T * 0.25);
    }
    c.fillStyle = '#111827'; rr(c, x - T * 0.24, y - T * 0.3, T * 0.48, T * 0.18, T * 0.08); c.fill();
    c.fillStyle = angry ? '#f87171' : '#fde047';
    c.beginPath(); c.arc(x - T * 0.1 + lx * 2, y - T * 0.21, T * 0.05, 0, 7); c.arc(x + T * 0.1 + lx * 2, y - T * 0.21, T * 0.05, 0, 7); c.fill();
  }
  if (angry && eyesOnly) {
    c.fillStyle = '#ef4444'; c.font = `bold ${T * 0.45}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('!', x, y - T * 0.85 + Math.sin(t * 12) * T * 0.04);
  }
}

/** Escuridão com furos de luz (lanterna do Heitor, lâmpadas, cones dos robôs). @param {Ctx} c @param {import('./sim.js').Game} g */
function drawDark(c, g) {
  const T = cam.tile;
  const W = Math.ceil(cam.w * cam.dpr), H = Math.ceil(cam.h * cam.dpr);
  if (!dark) dark = document.createElement('canvas');
  if (dark.width !== W || dark.height !== H) { dark.width = W; dark.height = H; }
  const d = /** @type {Ctx} */ (dark.getContext('2d'));
  d.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  d.globalCompositeOperation = 'source-over';
  d.clearRect(0, 0, cam.w, cam.h);
  // com o gerador ligado, a fábrica fica um pouco mais clara
  const lit = g.power && g.fuses?.length;
  d.fillStyle = `rgba(3,6,15,${g.levelIndex === 0 ? 0.72 : lit ? 0.62 : 0.86})`;
  d.fillRect(0, 0, cam.w, cam.h);
  d.globalCompositeOperation = 'destination-out';
  const hole = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {number} */ a = 1) => {
    const gr = d.createRadialGradient(sx(x), sy(y), 0, sx(x), sy(y), r * T);
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.6, `rgba(0,0,0,${a * 0.8})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = gr; d.beginPath(); d.arc(sx(x), sy(y), r * T, 0, 7); d.fill();
  };
  hole(g.hero.x, g.hero.y, 4.6);
  for (const l of g.W.lamps) hole(l.x, l.y, 3.2, 0.9);
  hole(g.W.exit.x + 0.5, g.W.exit.y + 0.5, 1.8, 0.8);
  for (const m of g.monsters) cone(d, m, 'rgba(0,0,0,0.35)');
  c.drawImage(dark, 0, 0, cam.w, cam.h);
}

/** @param {Ctx} c @param {import('./sim.js').Game} g @param {number} t @param {number} dt */
export function render(c, g, t, dt) {
  follow(g, dt);
  c.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  c.fillStyle = '#0b1020';
  c.fillRect(0, 0, cam.w, cam.h);
  drawTiles(c, g, t);
  drawItems(c, g, t);
  for (const m of g.monsters) cone(c, m, m.kind === 'robo' ? 'rgba(253,224,71,0.13)' : 'rgba(0,0,0,0)');
  const things = [...g.monsters.map((m) => ({ y: m.y, f: () => drawMonster(c, m, g, t, false) })), { y: g.hero.y, f: () => drawPerson(c, g.hero, t, g.hero.shirt) }];
  for (const o of g.others || []) if (o.visible) things.push({ y: o.y, f: () => drawPerson(c, o, t, o.shirt) });
  things.sort((a, b) => a.y - b.y).forEach((o) => o.f());
  drawDark(c, g);
  // olhos dos monstros brilham no escuro
  for (const m of g.monsters) drawMonster(c, m, g, t, true);
  for (const m of g.monsters) {
    if (!(m.sleep && m.sleep > 0)) continue;
    c.font = `${cam.tile * 0.45}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('💤', sx(m.x) + cam.tile * 0.3, sy(m.y) - cam.tile * (0.6 + ((t * 0.6) % 0.35)));
  }
  if (g.hero.hidden) drawPerson(c, g.hero, t);
  if (g.seen) { helpArrow(c, g, t); minimap(c, g, t); }
  // barulho de quem corre (o Caçador ouve os passos mesmo no escuro)
  for (const o of g.others || []) {
    if (!o.noise || o.visible) continue;
    const T = cam.tile;
    c.strokeStyle = `rgba(250,204,21,${Math.min(1, o.noise * 1.6)})`; c.lineWidth = 2;
    for (const k of [0.4, 0.75]) { c.beginPath(); c.arc(sx(o.x), sy(o.y), T * k * (1.6 - o.noise), 0, 7); c.stroke(); }
    c.font = `${T * 0.4}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('👣', sx(o.x), sy(o.y));
  }
}
