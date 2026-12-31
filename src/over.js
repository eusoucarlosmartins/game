// over.js — o que é desenhado por cima da cidade 3D: marcas no chão (cursor, seleção,
// tutorial, linhas de ônibus), barras de estoque, alertas e faíscas.
import { game, works } from './state.js';
import { cities, isSC } from './sc.js';
import { cam, view, worldToScreen } from './camera.js';
import { curveOf, handles, smooth, knots, along, expressY } from './express.js';
import { expressEnds } from './roads.js';
import { pendingStop, lineRuns } from './transit.js';
import { tutorialTargets } from './tutorial.js';
import { ui } from './render.js';
import { BASE } from './tech.js';
import { fitsYard } from './zones.js';
import { drawWhere, nearestYard } from './where.js';
import { ZONE_KINDS } from './zoning.js';
import { roomBehind } from './grid.js';

/** @param {CanvasRenderingContext2D} c @param {[number, number][]} pts @param {boolean} [close] */
function path(c, pts, close = false) {
  c.beginPath();
  pts.forEach(([x, y], i) => { const s = worldToScreen(x, y); if (i) c.lineTo(s.x, s.y); else c.moveTo(s.x, s.y); });
  if (close) c.closePath();
}
/** Círculo deitado no chão. @param {CanvasRenderingContext2D} c @param {number} x @param {number} y @param {number} r */
function ring(c, x, y, r) {
  path(c, Array.from({ length: 32 }, (_, i) => /** @type {[number, number]} */ ([x + Math.cos((i / 16) * Math.PI) * r, y + Math.sin((i / 16) * Math.PI) * r])), true);
}
/** Barrinha sobre um prédio. @param {CanvasRenderingContext2D} c @param {number} x @param {number} y @param {number} up @param {number} w @param {number} k @param {string} color */
function bar(c, x, y, up, w, k, color) {
  const s = worldToScreen(x, y, up), W = w * cam.z, H = Math.max(3, cam.z * 0.12);
  c.fillStyle = 'rgba(15,23,42,0.6)'; c.beginPath(); c.roundRect(s.x - W / 2 - 1, s.y - H / 2 - 1, W + 2, H + 2, H / 2 + 1); c.fill();
  if (k <= 0.01) return;
  c.fillStyle = color; c.beginPath(); c.roundRect(s.x - W / 2, s.y - H / 2, Math.max(H, W * Math.min(1, k)), H, H / 2); c.fill();
}

/** Áreas pintadas e o retângulo do arrasto: só com a ferramenta Zonear na mão. @param {CanvasRenderingContext2D} c */
export function drawZones(c) {
  if (ui.tool !== 'zone') return;
  for (const z of ZONE_KINDS) {
    c.beginPath();
    for (const [k, v] of game.zones) {
      if (v !== z.id) continue;
      const [x, y] = k.split(',').map(Number);
      for (const [i, [px, py]] of [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].entries()) { const s = worldToScreen(px, py); if (i) c.lineTo(s.x, s.y); else c.moveTo(s.x, s.y); }
      c.closePath();
    }
    c.fillStyle = z.color; c.globalAlpha = 0.42; c.fill(); c.globalAlpha = 0.5; c.strokeStyle = z.color; c.lineWidth = 1; c.stroke();
  }
  c.globalAlpha = 1;
  const a = ui.zoneFrom, b = ui.hover;
  if (!a || !b) return;
  const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x, b.x) + 1, y1 = Math.max(a.y, b.y) + 1, col = ZONE_KINDS.find((z) => z.id === ui.zoneBrush)?.color || '#ef4444';
  path(c, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], true);
  c.fillStyle = col; c.globalAlpha = 0.4; c.fill(); c.globalAlpha = 1; c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.stroke();
}
/** Onde ficam as barrinhas, em cima do telhado. @param {any} b @returns {[number, number]} */
const tag = (b) => (b.deep ? [b.x + 0.5, b.y - 0.7] : [b.x + 0.04, b.y + 0.2]);
/** Onde a transportadora vai ficar. @param {{ x: number, y: number }} hv @returns {[number, number][]} */
const lotAt = (hv) => { const y = hv.y - (roomBehind(hv.x, hv.y) ? 1 : 0); return [[hv.x - 1, y], [hv.x + 2, y], [hv.x + 2, hv.y + 1], [hv.x - 1, hv.y + 1]]; };

/** Nomes das cidades no mapa de Santa Catarina: de longe, todos; de perto, só as marcas discretas. @param {CanvasRenderingContext2D} c */
export function drawCityNames(c) {
  if (!isSC(game.map)) return;
  const k = Math.max(0.35, Math.min(1, 1.5 - cam.z / 60));
  c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.globalAlpha = k;
  const built = [...game.homes, ...works()];
  for (const t of cities()) {
    if (!t.big && cam.z < 11) continue; // muito de longe os nomes pequenos se amontoam
    // o nome procura um lugar sem prédio em volta da cidade
    const up = [1.1, 2.4, -1.6, 3.6, -2.9].find((u) => !built.some((b) => Math.abs(b.x + 0.5 - t.x) < 2.6 && Math.abs(b.y + 0.3 - t.y + u) < 1)) ?? 1.1;
    const s = worldToScreen(t.x, t.y - up), px = (t.big ? 13 : 11) + Math.min(4, cam.z * 0.06);
    c.font = `${t.big ? 800 : 600} ${px}px Inter, system-ui, sans-serif`; c.lineWidth = 3.5; c.strokeStyle = ui.dark ? 'rgba(8,14,28,.85)' : 'rgba(255,255,255,.9)'; c.strokeText(t.name, s.x, s.y);
    c.fillStyle = ui.dark ? '#e2e8f0' : '#1e293b'; c.fillText(t.name, s.x, s.y);
  }
  c.restore();
}

/** Onde cada bolinha de curva aparece na tela, na altura do tabuleiro. @param {import('./state.js').Motorway} m */
export function bendHandles(m) {
  const v = curveOf(m), ends = expressEnds(m);
  return handles(m).map((h) => { const up = view.tilt ? expressY(h.d, v.len, ends) : 0; return { ...h, m, up, s: worldToScreen(h.x, h.y, up) }; });
}
/** Bolinha sob o dedo, se houver. @param {number} x @param {number} y @param {number} r */
export function pickBend(x, y, r) {
  let best = null, d = r;
  for (const m of game.motorways) for (const h of bendHandles(m)) { const q = Math.hypot(h.s.x - x, h.s.y - y); if (q < d) { d = q; best = h; } }
  return best;
}
/** Bolinhas das curvas e o traçado enquanto o jogador arrasta. @param {CanvasRenderingContext2D} c */
export function drawBends(c) {
  if (ui.tool !== 'motorway' || !game.running) return;
  const b = ui.bend;
  if (b) {
    const v = smooth(knots({ ...b.m, via: b.via })), n = Math.ceil(v.len * 4);
    c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
    for (let i = 0; i <= n; i++) { const p = along(v, (v.len * i) / n), s = worldToScreen(p.x, p.y, view.tilt ? expressY((v.len * i) / n, v.len) : 0); if (i) c.lineTo(s.x, s.y); else c.moveTo(s.x, s.y); }
    c.globalAlpha = 0.6; c.strokeStyle = b.bad ? '#ef4444' : '#8b5cf6'; c.lineWidth = cam.z * 0.55; c.stroke(); c.globalAlpha = 1;
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
  }
  if (ui.motorwayStart) return;
  for (const m of game.motorways) if (!b || b.m !== m) for (const h of bendHandles(m)) {
    c.beginPath(); c.arc(h.s.x, h.s.y, h.ghost ? 9 : 12, 0, Math.PI * 2);
    c.fillStyle = h.ghost ? 'rgba(255,255,255,.8)' : '#7c3aed'; c.fill(); c.lineWidth = 3; c.strokeStyle = h.ghost ? '#7c3aed' : '#fff'; c.stroke();
  }
}

/** @param {CanvasRenderingContext2D} c @param {{ x: number, y: number, size: number, life: number, color: string }[]} particles */
export function drawAbove(c, particles) {
  const z = cam.z;
  drawCityNames(c);
  drawZones(c);
  drawWhere(c, ui.tool, ui.hover, worldToScreen, z);
  c.lineCap = 'round'; c.lineJoin = 'round';
  // linhas de ônibus
  for (const line of game.busLines) {
    c.strokeStyle = line.color; c.globalAlpha = 0.45; c.lineWidth = z * 0.1; c.setLineDash([z * 0.2, z * 0.2]);
    const o = ((game.busLines.indexOf(line) % 3) - 1) * 0.12; // linhas na mesma rua ficam lado a lado
    for (const run of lineRuns(line)) if (run.length > 1) { path(c, run.map(([x, y]) => /** @type {[number, number]} */ ([x + o, y + o]))); c.stroke(); }
  }
  c.setLineDash([]); c.globalAlpha = 1;
  if (pendingStop) { c.strokeStyle = '#f59e0b'; c.lineWidth = z * 0.09; ring(c, pendingStop.x + 0.5, pendingStop.y + 0.5, 0.42); c.stroke(); }

  // seleção
  const b = ui.selected;
  if (b) {
    const moving = 'kind' in b;
    c.strokeStyle = '#facc15'; c.lineWidth = Math.max(2, z * 0.07);
    if (!moving) c.setLineDash([z * 0.15, z * 0.12]);
    ring(c, moving ? b.x : b.x + 0.5, moving ? b.y : b.y + ('deep' in b && b.deep ? 0.03 : 0.5), moving ? (b.kind === 'car' ? 0.32 : 0.5) : 'entrance' in b ? ('deep' in b && b.deep ? 1.85 : 1.6) : 0.6);
    c.stroke(); c.setLineDash([]);
  }
  // destaque do tutorial
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
  for (const t of tutorialTargets()) {
    c.strokeStyle = `rgba(37,99,235,${0.5 + 0.5 * pulse})`; c.lineWidth = Math.max(2.5, z * 0.09);
    ring(c, t.x + 0.5, t.y + ('deep' in t && t.deep ? 0.03 : 0.5), ('entrance' in t ? ('deep' in t && t.deep ? 1.85 : 1.6) : 0.7) + pulse * 0.12); c.stroke();
    if ('entrance' in t) { c.fillStyle = `rgba(37,99,235,${0.4 + 0.4 * pulse})`; ring(c, t.entrance.x + 0.5, t.entrance.y + 0.5, 0.24); c.fill(); }
  }
  drawBends(c);
  // célula sob o dedo ou o mouse
  const hv = ui.tool === 'depot' && ui.hover ? nearestYard(ui.hover.x, ui.hover.y) || ui.hover : ui.hover;
  if (hv && game.running && ui.tool !== 'pan' && !ui.bend) {
    const erase = ui.tool === 'erase' || (ui.tool === 'depot' && !fitsYard(hv.x, hv.y)), a = 0.06, e = 0.94;
    path(c, ui.tool === 'depot' ? lotAt(hv) : [[hv.x + a, hv.y + a], [hv.x + e, hv.y + a], [hv.x + e, hv.y + e], [hv.x + a, hv.y + e]], true);
    c.fillStyle = erase ? 'rgba(239,68,68,0.25)' : 'rgba(96,165,250,0.28)'; c.fill();
    c.strokeStyle = erase ? '#ef4444' : '#ffffff'; c.lineWidth = Math.max(1.5, z * 0.05); c.stroke();
    const from = ui.tool === 'motorway' ? ui.motorwayStart : ui.tool === 'bus' ? pendingStop : null;
    if (from) {
      c.strokeStyle = ui.tool === 'bus' ? '#10b981' : '#a78bfa'; c.lineWidth = z * 0.09; c.setLineDash([z * 0.18, z * 0.18]);
      path(c, [[from.x + 0.5, from.y + 0.5], [hv.x + 0.5, hv.y + 0.5]]); c.stroke(); c.setLineDash([]);
    }
  }
  // produção e estoque
  for (const f of game.factories) if (f.progress > 0 && f.anim > 0.9) bar(c, ...tag(f), 0.78, 1.2, f.progress, '#ffffff');
  if (game.chain) for (const f of game.factories) if (f.anim > 0.9) bar(c, ...tag(f), 1, 1.2, f.raw / BASE.rawCap, '#84cc16');
  for (const s of game.shops) {
    if (s.anim < 0.9) continue;
    const k = s.goods / s.maxGoods; bar(c, ...tag(s), s.deep ? 1.15 : 0.78, 1.3, k, k > 0.25 ? '#facc15' : '#ef4444');
    if (s.alert <= 0) continue;
    const p = worldToScreen(s.x + 0.5, s.y + (s.deep ? -0.5 : 0.4), s.deep ? 1.6 : 1.35), r = Math.max(11, z * 0.38);
    c.fillStyle = ui.dark ? '#1e293b' : '#ffffff'; c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ef4444'; c.lineWidth = r * 0.28; c.beginPath(); c.arc(p.x, p.y, r * 0.8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.alert); c.stroke();
    c.fillStyle = '#ef4444'; c.fillRect(p.x - r * 0.08, p.y - r * 0.42, r * 0.16, r * 0.5); c.fillRect(p.x - r * 0.08, p.y + r * 0.2, r * 0.16, r * 0.16);
  }
  for (const p of particles) {
    const s = worldToScreen(p.x, p.y, 0.3 + (1 - p.life) * 0.4);
    c.globalAlpha = Math.max(0, p.life); c.fillStyle = p.color; c.beginPath(); c.arc(s.x, s.y, p.size * z * 0.8, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = 1;
}
