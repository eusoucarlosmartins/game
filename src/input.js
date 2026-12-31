// input.js — mouse, toque e caneta no mapa.
// Toque curto = ação da ferramenta (ou inspecionar). Arrastar = construir/demolir
// com Estrada, Ponte, Avenida e Demolir; com as outras ferramentas arrastar move
// o mapa. Dois dedos = mover + pinça. Mouse: botão direito demole, botão do meio
// ou espaço + arrastar move, roda dá zoom.
import { game } from './state.js';
import { cellAt, blocksRoad } from './grid.js';
import { screenToWorld, zoomAt, panBy } from './camera.js';
import { buildEdge, edgeBetween, eraseAt, nearestEdge, placeJunction, setOneWay, stepCells, upgradeAvenue, widenRoundabout, buildMotorway, bendMotorway, bendProblem, hasStock, canBuildEdge, detour, homeAt, ways, neighbors } from './roads.js';
import { pickBend } from './over.js';
import { bendTo } from './express.js';
import { busClick } from './transit.js';
import { ui } from './render.js';
import { isInside, isWater } from './grid.js';
import { emit } from './state.js';
import { incidentEdge, repairIncident } from './events.js';
import { segDist, rec } from './roads.js';
import { buildDepot } from './zones.js';
import { nearestYard } from './where.js';
import { paintZone } from './zoning.js';

/** @typedef {{ x: number, y: number }} Pt */

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ inspect: (wx: number, wy: number) => boolean, keys: Set<string>, begin: () => void, end: () => void }} h
 */
export function attachInput(canvas, h) {
  /** @type {Map<number, Pt>} */
  const pts = new Map();
  /** @type {'none'|'pending'|'build'|'avenue'|'erase'|'zone'|'bend'|'pan'|'gesture'} */
  let mode = 'none';
  let start = { x: 0, y: 0 };
  /** @type {Pt | null} */
  let last = null; // última célula do arrasto
  let pinch = 0;
  let mid = { x: 0, y: 0 };
  let button = 0;
  let pointerType = 'mouse';
  const safari = 'ongesturechange' in window;
  let gesturing = false;

  /** @param {{ clientX: number, clientY: number }} e */
  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  /** @param {Pt} p */
  const cellOf = (p) => {
    const w = screenToWorld(p.x, p.y);
    return cellAt(w.x, w.y);
  };
  const two = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  /** Ferramenta ativa como arrasto. */
  function beginDrag() {
    const c = cellOf(start);
    if (button === 2) { mode = 'erase'; eraseAt(c.x, c.y); last = c; return; }
    if (button === 1 || h.keys.has(' ')) { mode = 'pan'; return; }
    switch (ui.tool) {
      case 'road':
      case 'bridge': mode = 'build'; last = c; break;
      case 'avenue': mode = 'avenue'; last = c; avenueAt(start, null); break;
      case 'erase': mode = 'erase'; eraseAt(c.x, c.y); last = c; break;
      case 'zone': mode = 'zone'; ui.zoneFrom = c; break;
      case 'motorway': {
        const g = ui.motorwayStart ? null : pickBend(start.x, start.y, pointerType === 'mouse' ? 16 : 28);
        if (!g) { mode = 'pan'; break; }
        const w = screenToWorld(start.x, start.y);
        mode = 'bend'; ui.bend = { m: g.m, h: g, dx: g.x - w.x, dy: g.y - w.y, via: g.m.via || [], bad: '' };
        break;
      }
      default: mode = 'pan';
    }
  }

  /** Pinta um retângulo de zona (dá para desfazer). @param {Pt} a @param {Pt} b */
  function zone(a, b) {
    const before = new Map(game.zones);
    if (paintZone(a, b, ui.zoneBrush)) { rec({ t: 'zone', z: before }); emit('sound', 'click'); }
  }

  /** @param {Pt} p @param {Pt | null} dir */
  function avenueAt(p, dir) {
    const w = screenToWorld(p.x, p.y);
    const e = nearestEdge(w.x, w.y);
    if (!e) return;
    if (dir && h.keys.has('shift')) setOneWay(e, dir);
    else if (!e.isAvenue && hasStock('avenue')) upgradeAvenue(e, false);
  }

  /** Tem prédio ou casa no caminho do dedo: quando ele sai do outro lado, a rua contorna. @param {Pt} n @param {Pt} c */
  function goAround(n, c) {
    if (!last) return;
    const why = canBuildEdge(last.x, last.y, n.x, n.y).reason;
    if ((why !== 'predio' && why !== 'casa') || blocksRoad(c.x, c.y) || (homeAt(c.x, c.y) && ways(c.x, c.y))) return;
    let from = last;
    if (homeAt(last.x, last.y) && ways(last.x, last.y)) from = neighbors(last.x, last.y, false)[0] || last; // a rua segue da esquina da casa
    const way = detour(from, c);
    if (!way || way.length > Math.max(Math.abs(c.x - from.x), Math.abs(c.y - from.y)) + 6) return;
    for (const q of way) {
      if (!buildEdge(from.x, from.y, q.x, q.y) && !edgeBetween(from.x, from.y, q.x, q.y)) break;
      last = from = q;
    }
  }

  /** @param {Pt} p */
  function dragTo(p) {
    if (mode === 'bend' && ui.bend) {
      const b = ui.bend, w = screenToWorld(p.x, p.y);
      b.via = bendTo(b.m, b.h, w.x + b.dx, w.y + b.dy); b.bad = bendProblem(b.m, b.via);
      return;
    }
    const c = cellOf(p);
    if (!last || (c.x === last.x && c.y === last.y)) return;
    if (mode === 'build') {
      for (const n of stepCells(last, c)) {
        if (buildEdge(last.x, last.y, n.x, n.y) || edgeBetween(last.x, last.y, n.x, n.y)) last = n;
        else { goAround(n, c); break; }
      }
    } else if (mode === 'erase') {
      for (const n of stepCells(last, c)) eraseAt(n.x, n.y);
      last = c;
    } else if (mode === 'avenue') {
      const dir = { x: Math.sign(c.x - last.x), y: Math.sign(c.y - last.y) };
      avenueAt(p, dir);
      last = c;
    }
  }

  /** Toque curto. @param {Pt} p */
  function tap(p) {
    const w = screenToWorld(p.x, p.y);
    const c = cellAt(w.x, w.y);
    // tocar no incidente conserta na hora
    const inc = incidentEdge();
    if (inc && segDist(w.x, w.y, inc.a.x + 0.5, inc.a.y + 0.5, inc.b.x + 0.5, inc.b.y + 0.5) < 0.7) {
      const r = repairIncident();
      if (r === 'stock') emit('toast', inc.blocked === 'ponte' ? 'Para consertar a ponte é preciso 1 ponte no estoque.' : 'Para liberar a rua são precisos 2 asfaltos.');
      return;
    }
    if (button === 2) { eraseAt(c.x, c.y); return; }
    switch (ui.tool) {
      case 'erase': eraseAt(c.x, c.y); return;
      case 'zone': zone({ x: c.x - 1, y: c.y - 1 }, { x: c.x + 1, y: c.y + 1 }); return;
      case 'depot': {
        // encaixa no lugar livre mais perto do toque; em cima de um prédio, abre a ficha dele
        const at = blocksRoad(c.x, c.y) || homeAt(c.x, c.y) ? null : nearestYard(w.x - 0.5, w.y - 0.5);
        if (at) buildDepot(at.x, at.y); else if (!h.inspect(w.x, w.y)) buildDepot(c.x, c.y);
        return;
      }
      case 'roundabout':
      case 'light':
        if (!placeJunction(c.x, c.y, ui.tool)) h.inspect(w.x, w.y);
        return;
      case 'bus': busClick(c.x, c.y); return;
      case 'motorway':
        if (!isInside(c.x, c.y) || isWater(c.x, c.y)) { emit('toast', 'Escolha um ponto em terra firme.'); return; }
        if (!ui.motorwayStart && pickBend(p.x, p.y, pointerType === 'mouse' ? 14 : 22)) { emit('toast', 'Arraste a bolinha para fazer a curva.'); return; }
        if (!ui.motorwayStart) {
          if (!hasStock('motorway')) { emit('toast', 'Sem vias expressas no estoque!'); return; }
          ui.motorwayStart = c;
          emit('toast', 'Agora toque no destino da Via Expressa.');
          emit('sound', 'click');
        } else if (ui.motorwayStart.x === c.x && ui.motorwayStart.y === c.y) {
          ui.motorwayStart = null;
        } else if (buildMotorway(ui.motorwayStart, c)) {
          ui.motorwayStart = null;
          emit('toast', 'Pronto! Arraste as bolinhas para fazer curvas.');
        }
        return;
      case 'avenue': {
        if (widenRoundabout(c.x, c.y)) return;
        if (h.inspect(w.x, w.y)) return;
        const e = nearestEdge(w.x, w.y);
        if (e) upgradeAvenue(e, true);
        else emit('toast', 'Toque ou arraste sobre uma estrada existente.');
        return;
      }
      default:
        h.inspect(w.x, w.y);
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!game.running) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ponteiro sintético */ }
    const p = local(e);
    pts.set(e.pointerId, p);
    pointerType = e.pointerType;
    if (pts.size === 1) {
      h.begin(); // tudo o que este toque construir vira uma ação desfazível
      start = p;
      button = e.button;
      mode = 'pending';
      if (e.pointerType === 'mouse' && (button === 1 || h.keys.has(' '))) mode = 'pan';
      else if (e.pointerType === 'mouse' && button === 2) beginDrag();
    } else if (pts.size === 2) {
      mode = 'gesture';
      ui.zoneFrom = null; ui.bend = null;
      const t = two();
      pinch = t.d;
      mid = t.m;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = local(e);
    if (e.pointerType === 'mouse' || mode !== 'none') ui.hover = cellOf(p);
    const prev = pts.get(e.pointerId);
    if (!prev) return;
    pts.set(e.pointerId, p);
    if (mode === 'gesture' && pts.size >= 2) {
      const t = two();
      if (pinch > 0 && !safari) zoomAt(t.m.x, t.m.y, t.d / pinch);
      panBy(t.m.x - mid.x, t.m.y - mid.y);
      pinch = t.d;
      mid = t.m;
      return;
    }
    if (gesturing) return;
    if (mode === 'pending') {
      const slop = e.pointerType === 'mouse' ? 5 : 10;
      if (Math.hypot(p.x - start.x, p.y - start.y) < slop) return;
      beginDrag();
    }
    if (mode === 'pan') panBy(p.x - prev.x, p.y - prev.y);
    else dragTo(p);
  });

  /** @param {PointerEvent} e */
  const end = (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = local(e);
    pts.delete(e.pointerId);
    if (pts.size > 0) {
      // sobrou um dedo depois da pinça: ele só move o mapa
      pinch = 0;
      mode = 'pan';
      return;
    }
    if (mode === 'pending' && e.type === 'pointerup') tap(p);
    if (mode === 'zone' && ui.zoneFrom && e.type === 'pointerup') zone(ui.zoneFrom, cellOf(p));
    if (mode === 'bend' && ui.bend && e.type === 'pointerup') {
      const b = ui.bend;
      if (b.bad) { emit('toast', b.bad === 'predio' ? 'A curva passaria por dentro de um prédio.' : b.bad === 'fechada' ? 'Curva fechada demais: abra um pouco.' : 'A curva sairia do mapa.'); emit('sound', 'alert'); }
      else bendMotorway(b.m, b.via);
    }
    ui.bend = null;
    ui.zoneFrom = null;
    h.end();
    mode = 'none';
    last = null;
    if (pointerType !== 'mouse') setTimeout(() => { if (!pts.size) ui.hover = null; }, 600);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pts.size) ui.hover = null; });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = local(e);
    zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Safari (iPhone/iPad): a pinça vem pelos gestos nativos
  if (safari) {
    let lastScale = 1;
    /** @param {Event} ev */
    const gesture = (ev) => {
      ev.preventDefault();
      const g = /** @type {any} */ (ev);
      if (ev.type === 'gesturestart') { gesturing = true; mode = 'gesture'; ui.zoneFrom = null; ui.bend = null; lastScale = 1; return; }
      if (ev.type === 'gestureend') { gesturing = false; return; }
      const p = local(g);
      if (g.scale > 0) zoomAt(p.x, p.y, g.scale / lastScale);
      lastScale = g.scale;
    };
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) canvas.addEventListener(t, gesture, { passive: false });
    document.addEventListener('gesturestart', (ev) => ev.preventDefault(), { passive: false });
  }
  canvas.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
}
