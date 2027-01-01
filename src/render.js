// render.js — desenha a cidade. Tudo em unidades de célula, com a câmera aplicada
// como transformação; textos flutuantes e avisos são desenhados em pixels de tela
// para ficarem nítidos em qualquer zoom.
import { looks } from './prizes.js';
import { loose } from './arrivals.js';
import { drawWhere, nearestYard } from './where.js';
import { highland, isSC } from './sc.js';
import { roadHalf, ringOf, stopSpot, clearOfRoads } from './roads.js';
import { RIG, GATES } from './lots.js';
import { COLS, ROWS, ZONE_PALETTE } from './config.js';
import { game, mulberry32, works } from './state.js';
import { cellKey, isWater, isInside } from './grid.js';
import { cam, view, worldToScreen } from './camera.js';
import { drawAbove, drawBends, drawCityNames, drawZones } from './over.js';
import { curveOf, along } from './express.js';
import { orderLeft } from './orders.js';
import { isConnected } from './zones.js';
import { pendingStop, lineRuns } from './transit.js';
import { eventOn, onStrike, incidentEdge } from './events.js';
import { tutorialTargets, tutorialDrag } from './tutorial.js';

/** @typedef {CanvasRenderingContext2D} Ctx */

export const ui = {
  dark: false,
  heatmap: false,
  /** @type {{x:number,y:number} | null} */ hover: null,
  tool: 'road',
  /** @type {{x:number,y:number} | null} */ motorwayStart: null,
  /** Curva da via expressa sendo arrastada. @type {{ m: import('./state.js').Motorway, h: { k: number, ghost: boolean }, dx: number, dy: number, via: {x:number,y:number}[], bad: string } | null} */ bend: null,
  /** Quanto é noite na imagem, 0 a 1. */ night: 0,
  zoneBrush: /** @type {import('./zoning.js').ZoneKind | null} */ ('R'),
  /** @type {{x:number,y:number} | null} início do retângulo de zona */ zoneFrom: null,
  /** @type {any} */ selected: null,
};

const THEMES = {
  light: {
    bg: '#e7e2d6', land: '#efe9db', speck: 'rgba(120,110,80,0.07)', grid: 'rgba(15,23,42,0.045)',
    water: '#8ecae6', shore: '#bfe3f0', waterLine: 'rgba(255,255,255,0.35)',
    casing: '#1e293b', road: '#3b4657', dash: 'rgba(255,255,255,0.55)', bridge: '#cbd5e1', rail: '#64748b',
    tree: ['#86b86a', '#6fa75a', '#9bc47f'], trunkShadow: 'rgba(40,60,30,0.18)', shadow: 'rgba(15,23,42,0.22)',
    text: '#0f172a', panel: '#ffffff',
  },
  dark: {
    bg: '#0b0e15', land: '#151a24', speck: 'rgba(255,255,255,0.03)', grid: 'rgba(255,255,255,0.035)',
    water: '#163554', shore: '#1f4568', waterLine: 'rgba(255,255,255,0.08)',
    casing: '#05070c', road: '#475569', dash: 'rgba(255,255,255,0.35)', bridge: '#64748b', rail: '#94a3b8',
    tree: ['#2f5233', '#284a2c', '#36603a'], trunkShadow: 'rgba(0,0,0,0.35)', shadow: 'rgba(0,0,0,0.45)',
    text: '#e2e8f0', panel: '#1e293b',
  },
};
export const theme = () => (ui.dark ? THEMES.dark : THEMES.light);

// ---------- partículas e textos (efeitos passageiros) ----------
/** @type {{x:number,y:number,vx:number,vy:number,life:number,size:number,color:string}[]} */
const particles = [];
/** @type {{x:number,y:number,text:string,color:string,life:number}[]} */
const texts = [];
/** @type {{x:number,y:number,r:number,life:number,deep?:boolean}[]} */
export const smoke = [];

/** @param {number} gx @param {number} gy @param {string} color @param {number} n */
export function burst(gx, gy, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.6 + Math.random() * 1.5;
    particles.push({ x: gx + 0.5, y: gy + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, size: 0.08 + Math.random() * 0.09, color });
  }
  if (particles.length > 500) particles.splice(0, particles.length - 500);
}

/** @param {number} gx @param {number} gy @param {string} text @param {string} color */
export function floatText(gx, gy, text, color) {
  texts.push({ x: gx + 0.5, y: gy + 0.15, text, color, life: 1 });
  if (texts.length > 40) texts.shift();
}

/** @param {number} dt */
export function updateEffects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt * 1.6;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = texts.length - 1; i >= 0; i--) {
    texts[i].y -= dt * 0.8;
    texts[i].life -= dt * 1.1;
    if (texts[i].life <= 0) texts.splice(i, 1);
  }
  for (let i = smoke.length - 1; i >= 0; i--) {
    const s = smoke[i];
    s.y -= dt * 0.35;
    s.x += dt * 0.12;
    s.r += dt * 0.12;
    s.life -= dt * 0.55;
    if (s.life <= 0) smoke.splice(i, 1);
  }
  if (game.running && game.speed > 0) {
    for (const f of game.factories) {
      if ((f.workers > 0 || f.progress > 0) && Math.random() < dt * 2.2) {
        smoke.push(f.deep ? { x: f.x + 0.5 + (Math.random() < 0.5 ? 1.3 : 1.05), y: f.y + 0.5 - 1.3, r: 0.08, life: 1, deep: true } : { x: f.x + 0.5 - 0.42 + Math.random() * 0.1, y: f.y + 0.5 - 0.55, r: 0.08, life: 1 });
      }
    }
  }
}

// ---------- terreno em cache ----------
/** @type {HTMLCanvasElement | null} */
let terrain = null;
let terrainKey = '';

/** @param {number} res pixels por célula */
function buildTerrain(res) {
  const t = theme();
  const c = document.createElement('canvas');
  c.width = COLS * res;
  c.height = ROWS * res;
  const g = /** @type {Ctx} */ (c.getContext('2d'));
  g.scale(res, res);
  g.fillStyle = t.land;
  g.fillRect(0, 0, COLS, ROWS);
  const rnd = mulberry32(42);
  g.fillStyle = t.speck;
  for (let i = 0; i < COLS * ROWS * 3; i++) {
    const r = 0.04 + rnd() * 0.1;
    g.beginPath();
    g.arc(rnd() * COLS, rnd() * ROWS, r, 0, Math.PI * 2);
    g.fill();
  }
  // fora da área de obra: mais escuro
  g.fillStyle = ui.dark ? 'rgba(0,0,0,.4)' : 'rgba(24,52,30,.5)'; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!isInside(x, y)) g.fillRect(x, y, 1, 1);
  // margem clara e depois a água, com cantos suavizados
  for (const [col, grow] of [[t.shore, 0.12], [t.water, 0]]) {
    g.fillStyle = /** @type {string} */ (col);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (!isWater(x, y)) continue;
        const gw = /** @type {number} */ (grow);
        g.beginPath();
        g.roundRect(x - gw, y - gw, 1 + gw * 2, 1 + gw * 2, 0.22);
        g.fill();
        // emenda com a vizinha para não ficar serrilhado
        if (isWater(x + 1, y)) g.fillRect(x + 0.5, y - gw, 1, 1 + gw * 2);
        if (isWater(x, y + 1)) g.fillRect(x - gw, y + 0.5, 1 + gw * 2, 1);
      }
    }
  }
  g.strokeStyle = t.waterLine;
  g.lineWidth = 0.035;
  for (let i = 0; i < COLS * ROWS * 0.4; i++) {
    const x = rnd() * COLS, y = rnd() * ROWS;
    if (!isWater(Math.floor(x), Math.floor(y))) continue;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 0.15, y - 0.06, x + 0.3, y);
    g.stroke();
  }
  g.strokeStyle = t.grid;
  g.lineWidth = 1 / res;
  for (let x = 0; x <= COLS; x++) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ROWS); g.stroke(); }
  for (let y = 0; y <= ROWS; y++) { g.beginPath(); g.moveTo(0, y); g.lineTo(COLS, y); g.stroke(); }
  return c;
}

// ---------- árvores decorativas (somem sob estradas e prédios) ----------
/** @type {{x:number,y:number,r:number,c:number}[]} */
export let trees = [];
let treesMap = '';
/** Identifica o terreno: tipo, tamanho e código do mapa. */
export const mapKey = () => `${game.map}|${COLS}x${ROWS}|${game.seed}|${game.water.length}`;
export function plantTrees() {
  trees = [];
  const serra = isSC(game.map);
  const rnd = mulberry32(game.map.length * 97 + 13 + game.seed * 31 + COLS);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (isWater(x, y) || rnd() > 0.16) continue;
      const n = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) trees.push({ x: x + 0.2 + rnd() * 0.6, y: y + 0.2 + rnd() * 0.6, r: 0.12 + rnd() * 0.12, c: serra && rnd() < 0.85 && highland(x, y) ? 1 : Math.floor(rnd() * 3) });
    }
  }
  treesMap = mapKey();
}

/** Células ocupadas (estrada, prédio, ponto) — para não desenhar árvore em cima. */
export function occupiedCells() {
  const s = new Set(game.adj.keys());
  for (const h of game.homes) s.add(cellKey(h.x, h.y));
  for (const b of works()) {
    for (let dy = b.deep ? -2 : -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s.add(cellKey(b.x + dx, b.y + dy));
  }
  for (const m of game.motorways) { // nada de árvore debaixo da via expressa
    const v = curveOf(m);
    for (let d = 0; d <= v.len; d += 0.33) for (const o of [-0.35, 0.35]) { const p = along(v, d); s.add(cellKey(Math.floor(p.x + o), Math.floor(p.y + o))); }
  }
  return s;
}

// ---------- peças ----------
/** @param {Ctx} c @param {number} x @param {number} y @param {number} w @param {number} h @param {number} r */
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

/** Caixa com volume: sombra, parede frontal e teto. @param {Ctx} c */
function block(c, x, y, w, h, height, roof, wall) {
  const t = theme();
  c.fillStyle = t.shadow;
  rr(c, x + height * 0.6, y + height * 0.9, w, h, 0.12);
  c.fill();
  c.fillStyle = wall;
  rr(c, x, y + height, w, h, 0.12);
  c.fill();
  c.fillRect(x, y + h * 0.5, w, height + h * 0.5 - 0.06);
  c.fillStyle = roof;
  rr(c, x, y, w, h, 0.12);
  c.fill();
}

/** @param {import('./state.js').Edge} e @param {number} maxFlow */
export function heatColor(e, maxFlow) {
  if (e.heat > 0.55) return '#ef4444';
  const r = (e.flow || 0) / maxFlow;
  if (r < 0.04) return ui.dark ? '#334155' : '#94a3b8'; // quase sem movimento
  if (r < 0.33) return '#22c55e';
  if (r < 0.66) return '#eab308';
  return '#f97316';
}

/** @param {Ctx} c */
function drawRoads(c) {
  const t = theme();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const edges = [...game.edges.values()];
  const seg = (/** @type {any} */ e) => {
    c.beginPath();
    c.moveTo(e.a.x + 0.5, e.a.y + 0.5);
    c.lineTo(e.b.x + 0.5, e.b.y + 0.5);
    c.stroke();
  };
  // pontes: tabuleiro e guarda-corpo
  for (const e of edges) {
    if (!e.isBridge) continue;
    c.strokeStyle = t.rail;
    c.lineWidth = roadHalf(e) * 2 + 0.24;
    seg(e);
    c.strokeStyle = t.bridge;
    c.lineWidth = roadHalf(e) * 2 + 0.16;
    seg(e);
  }
  c.strokeStyle = t.casing;
  for (const e of edges) {
    c.lineWidth = roadHalf(e) * 2 + 0.08;
    seg(e);
  }
  // mapa de calor: cor pelo movimento recente da rua; vermelho = travada
  let maxFlow = 3;
  if (ui.heatmap) for (const e of edges) maxFlow = Math.max(maxFlow, e.flow || 0);
  for (const e of edges) {
    let col = t.road;
    if (ui.heatmap) col = heatColor(e, maxFlow);
    c.strokeStyle = col;
    c.lineWidth = roadHalf(e) * 2;
    seg(e);
  }
  // faixas
  c.lineCap = 'butt';
  for (const e of edges) {
    c.strokeStyle = e.isAvenue ? (e.oneWay ? '#facc15' : 'rgba(250,204,21,0.8)') : t.dash;
    c.lineWidth = e.isAvenue ? 0.045 : 0.03;
    c.setLineDash(e.isAvenue ? [] : [0.12, 0.12]);
    seg(e);
  }
  c.setLineDash([]);
  c.lineCap = 'round';
  // setas de mão única
  c.fillStyle = '#facc15';
  for (const e of edges) {
    if (!e.oneWay) continue;
    const from = e.oneWay === 1 ? e.a : e.b, to = e.oneWay === 1 ? e.b : e.a;
    c.save();
    c.translate((from.x + to.x) / 2 + 0.5, (from.y + to.y) / 2 + 0.5);
    c.rotate(Math.atan2(to.y - from.y, to.x - from.x));
    c.beginPath();
    c.moveTo(0.16, 0);
    c.lineTo(-0.1, -0.13);
    c.lineTo(-0.1, 0.13);
    c.closePath();
    c.fill();
    c.restore();
  }
}

/** @param {Ctx} c */
function drawJunctions(c) {
  const t = theme();
  for (const n of game.nodes.values()) {
    const x = n.x + 0.5, y = n.y + 0.5;
    if (n.type === 'roundabout') {
      const g = ringOf(n.x, n.y);
      c.fillStyle = t.casing;
      c.beginPath(); c.arc(x, y, g.r + 0.03, 0, Math.PI * 2); c.fill();
      c.fillStyle = t.road;
      c.beginPath(); c.arc(x, y, g.r, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#86b86a';
      c.beginPath(); c.arc(x, y, 0.2 * g.island, 0, Math.PI * 2); c.fill();
      c.strokeStyle = t.dash;
      c.lineWidth = 0.03;
      c.setLineDash([0.08, 0.08]);
      c.beginPath(); c.arc(x, y, g.lanes.length > 1 ? (g.lanes[0] + g.lanes[1]) / 2 : g.r - 0.04, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
    } else if (n.type === 'light') {
      const ns = n.phase === 'NS';
      const r = 0.38;
      for (const [dx, dy, green] of [[0, -r, ns], [0, r, ns], [-r, 0, !ns], [r, 0, !ns]]) {
        c.fillStyle = '#0f172a';
        c.beginPath(); c.arc(x + /** @type {number} */ (dx), y + /** @type {number} */ (dy), 0.1, 0, Math.PI * 2); c.fill();
        c.fillStyle = green ? '#22c55e' : '#ef4444';
        c.beginPath(); c.arc(x + /** @type {number} */ (dx), y + /** @type {number} */ (dy), 0.065, 0, Math.PI * 2); c.fill();
      }
    }
  }
}

/** Trecho de rua do prédio até a entrada. @param {Ctx} c @param {any} b @param {string} col */
function driveway(c, b, col) {
  const t = theme();
  if (b.deep) { // pátio fundo: terreno cinza com entrada à direita e saída à esquerda; o prédio fica atrás
    c.fillStyle = '#8b929c'; rr(c, b.x - 1, b.y - 1, 3, 2.05, 0.08); c.fill();
    c.lineCap = 'butt'; c.lineWidth = 0.3;
    for (const [g, k] of /** @type {const} */ ([[GATES.in, '#22a05a'], [GATES.out, '#d9483b']])) { c.strokeStyle = t.casing; c.beginPath(); c.moveTo(b.x + 0.5 + g, b.y + 1); c.lineTo(b.x + 0.5 + g, b.y + 1.5); c.stroke(); c.strokeStyle = k; c.beginPath(); c.moveTo(b.x + 0.5 + g, b.y + 0.98); c.lineTo(b.x + 0.5 + g, b.y + 1.06); c.stroke(); }
    c.translate(0, -0.75);
    return;
  }
  c.lineCap = 'butt'; c.lineWidth = 0.3; c.strokeStyle = t.casing; c.beginPath(); c.moveTo(b.x + 0.5 + GATES.out, b.y + 0.9); c.lineTo(b.x + 0.5 + GATES.out, b.y + 1.5); c.stroke(); // saída, à esquerda
  c.strokeStyle = '#d9483b'; c.beginPath(); c.moveTo(b.x + 0.5 + GATES.out, b.y + 0.98); c.lineTo(b.x + 0.5 + GATES.out, b.y + 1.06); c.stroke();
  c.lineCap = 'round';
  c.strokeStyle = t.casing;
  c.lineWidth = 0.34;
  c.beginPath(); c.moveTo(b.x + 0.5, b.y + 0.5); c.lineTo(b.entrance.x + 0.5, b.entrance.y + 0.5); c.stroke();
  c.strokeStyle = col;
  c.lineWidth = 0.26;
  c.beginPath(); c.moveTo(b.x + 0.5, b.y + 0.5); c.lineTo(b.entrance.x + 0.5, b.entrance.y + 0.42); c.stroke();
}

/** @param {Ctx} c */
function drawFactories(c) {
  const p = ZONE_PALETTE.industrial;
  for (const f of game.factories) {
    c.save();
    c.translate(f.x + 0.5, f.y + 0.5);
    c.scale(f.anim, f.anim);
    c.translate(-(f.x + 0.5), -(f.y + 0.5));
    driveway(c, f, p.dark);
    const w = 1.8, h = 1.15, x = f.x + 0.5 - w / 2, y = f.y + 0.5 - h / 2 - 0.08;
    // chaminés atrás do telhado
    c.fillStyle = '#7c2d12';
    c.fillRect(x + 0.18, y - 0.42, 0.18, 0.55);
    c.fillRect(x + 0.44, y - 0.3, 0.16, 0.43);
    c.fillStyle = '#ef4444';
    c.fillRect(x + 0.18, y - 0.42, 0.18, 0.06);
    block(c, x, y, w, h, 0.16, p.main, p.dark);
    // telhado em dente de serra
    c.fillStyle = p.light;
    for (let i = 0; i < 4; i++) c.fillRect(x + 0.12 + i * 0.42, y + 0.1, 0.2, h - 0.2);
    // caixas prontas
    for (let i = 0; i < f.goods; i++) {
      c.fillStyle = '#fff7ed';
      c.fillRect(x + 0.14 + (i % 6) * 0.26, y + h - 0.32, 0.2, 0.2);
      c.strokeStyle = '#b45309';
      c.lineWidth = 0.02;
      c.strokeRect(x + 0.14 + (i % 6) * 0.26, y + h - 0.32, 0.2, 0.2);
    }
    if (f.progress > 0) {
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.fillRect(x + 0.12, y + 0.08, w - 0.24, 0.08);
      c.fillStyle = '#ffffff';
      c.fillRect(x + 0.12, y + 0.08, (w - 0.24) * f.progress, 0.08);
    }
    c.restore();
  }
}

/** Fazendas e transportadoras na imagem clássica. @param {Ctx} c */
function drawFarmsAndDepots(c) {
  for (const b of [...game.farms, ...game.depots]) {
    const farm = 'goods' in b;
    c.save();
    c.translate(b.x + 0.5, b.y + 0.5); c.scale(b.anim, b.anim); c.translate(-(b.x + 0.5), -(b.y + 0.5));
    driveway(c, b, farm ? '#4d7c0f' : '#1e3a8a');
    const w = 1.8, h = 1.1, x = b.x + 0.5 - w / 2, y = b.y + 0.5 - h / 2 - 0.08;
    block(c, x, y, w, h, 0.14, farm ? '#84cc16' : '#3b82f6', farm ? '#4d7c0f' : '#1e3a8a');
    if (farm) {
      for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#a16207' : '#facc15'; c.fillRect(x + 0.1, y + 0.14 + i * 0.2, 0.75, 0.12); }
      c.fillStyle = '#b91c1c'; rr(c, x + 1, y + 0.16, 0.66, 0.6, 0.08); c.fill();
      c.fillStyle = '#ffffff'; c.fillRect(x + 1.25, y + 0.5, 0.16, 0.26);
      for (let i = 0; i < Math.min(6, 'goods' in b ? b.goods : 0); i++) { c.fillStyle = '#fef3c7'; c.fillRect(x + 0.98 + i * 0.12, y + 0.88, 0.09, 0.1); }
    } else {
      c.fillStyle = '#e2e8f0';
      for (const o of [0.16, 0.98]) { rr(c, x + o, y + 0.3, 0.66, 0.62, 0.06); c.fill(); }
      c.fillStyle = '#ffc53d'; c.fillRect(x + 0.5, y + 0.1, 0.8, 0.12);
    }
    c.restore();
  }
}

/** @param {Ctx} c */
function drawShops(c) {
  const t = theme();
  for (const s of game.shops) {
    const mall = s.type === 'mall';
    const p = mall ? ZONE_PALETTE.mall : ZONE_PALETTE.supermarket;
    c.save();
    c.translate(s.x + 0.5, s.y + 0.5);
    c.scale(s.anim, s.anim);
    c.translate(-(s.x + 0.5), -(s.y + 0.5));
    driveway(c, s, p.dark);
    const w = mall ? 2.2 : 1.7, h = mall ? 1.3 : 1.1;
    const x = s.x + 0.5 - w / 2, y = s.y + 0.5 - h / 2 - 0.1;
    block(c, x, y, w, h, mall ? 0.22 : 0.14, p.main, p.dark);
    if (mall) {
      c.fillStyle = 'rgba(255,255,255,0.28)';
      rr(c, x + 0.5, y + 0.18, w - 1, 0.32, 0.12);
      c.fill();
    } else {
      // toldo listrado na frente
      for (let i = 0; i < 6; i++) {
        c.fillStyle = i % 2 ? '#ffffff' : '#ef4444';
        c.fillRect(x + 0.08 + i * ((w - 0.16) / 6), y + h - 0.16, (w - 0.16) / 6, 0.14);
      }
    }
    // estoque
    const ratio = s.goods / s.maxGoods;
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.fillRect(x + 0.12, y + 0.06, w - 0.24, 0.09);
    c.fillStyle = ratio > 0.25 ? '#facc15' : '#ef4444';
    c.fillRect(x + 0.12, y + 0.06, (w - 0.24) * ratio, 0.09);
    // clientes esperando
    const per = mall ? 5 : 4;
    for (let i = 0; i < Math.min(s.queue, mall ? 10 : 8); i++) {
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(s.x + 0.5 + ((i % per) - (per - 1) / 2) * 0.22, y + (mall ? 0.66 : 0.5) + Math.floor(i / per) * 0.22, 0.075, 0, Math.PI * 2);
      c.fill();
    }
    if (s.alert > 0) {
      const ay = y - 0.42;
      c.fillStyle = t.panel;
      c.beginPath(); c.arc(s.x + 0.5, ay, 0.4, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#ef4444';
      c.lineWidth = 0.11;
      c.beginPath(); c.arc(s.x + 0.5, ay, 0.32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.alert); c.stroke();
      c.fillStyle = '#ef4444';
      c.fillRect(s.x + 0.47, ay - 0.17, 0.06, 0.2);
      c.fillRect(s.x + 0.47, ay + 0.07, 0.06, 0.06);
    }
    c.restore();
  }
}

/** @param {Ctx} c */
function drawHomes(c) {
  const p = ZONE_PALETTE.residential;
  for (const h of game.homes) {
    const size = (0.56 + (h.tier - 1) * 0.09) * h.anim;
    const height = [0.08, 0.14, 0.26, 0.42][h.tier - 1] * h.anim;
    const x = h.x + 0.5 - size / 2, y = h.y + 0.5 - size / 2 - height * 0.5;
    if (h.tier <= 2) {
      // casa: sombra, parede clara e telhado de duas águas (o lado direito na sombra)
      c.fillStyle = theme().shadow;
      rr(c, x + 0.06, y + 0.1, size, size, 0.08);
      c.fill();
      c.fillStyle = ui.dark ? '#cbd5e1' : '#fff7ed';
      rr(c, x + 0.04, y + size * 0.35, size - 0.08, size * 0.65 + height, 0.06);
      c.fill();
      const roof = looks.roof[h.tier === 1 ? 0 : 1]; // telha: verde sumia no gramado
      c.fillStyle = roof;
      rr(c, x - 0.03, y, size + 0.06, size * 0.72, 0.06);
      c.fill();
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fillRect(x + size / 2, y + 0.02, size / 2 + 0.01, size * 0.72 - 0.04);
      c.fillStyle = ui.dark ? '#1e293b' : '#475569'; // porta
      c.fillRect(x + size / 2 - 0.05, y + size * 0.78, 0.1, size * 0.22 + height - 0.02);
      if (h.tier === 2) {
        c.fillStyle = '#7dd3fc';
        c.fillRect(x + 0.1, y + size * 0.8, 0.09, 0.08);
        c.fillRect(x + size - 0.19, y + size * 0.8, 0.09, 0.08);
      }
    } else {
      block(c, x, y, size, size, height, h.tier === 4 ? '#059669' : p.main, p.dark);
      c.fillStyle = 'rgba(255,255,255,0.85)';
      const n = h.tier === 3 ? 2 : 3;
      const cell = size / (n + 1);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c.fillRect(x + cell * (i + 0.75), y + cell * (j + 0.75), cell * 0.5, cell * 0.5);
      if (h.tier === 4) {
        c.strokeStyle = '#facc15';
        c.lineWidth = 0.05;
        c.strokeRect(x + 0.06, y + 0.06, size - 0.12, size - 0.12);
      }
    }
  }
}

/** @param {Ctx} c */
function drawTransit(c) {
  for (const line of game.busLines) {
    c.strokeStyle = line.color;
    c.globalAlpha = 0.35;
    c.lineWidth = 0.1;
    c.setLineDash([0.2, 0.2]);
    for (const run of lineRuns(line)) {
      c.beginPath();
      run.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    }
    c.setLineDash([]);
    c.globalAlpha = 1;
  }
  for (const s of game.busStops) {
    const pending = s === pendingStop, q = stopSpot(s);
    c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(q.x, q.y, 0.19, 0, Math.PI * 2); c.fill();
    c.fillStyle = pending ? '#f59e0b' : '#10b981';
    c.beginPath(); c.arc(q.x, q.y, 0.155, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff';
    c.fillRect(q.x - 0.08, q.y - 0.065, 0.16, 0.105);
    c.fillRect(q.x - 0.065, q.y + 0.04, 0.035, 0.035);
    c.fillRect(q.x + 0.03, q.y + 0.04, 0.035, 0.035);
  }
  for (const m of game.motorways) {
    // começa e termina na beira da pista, sem cobrir o cruzamento
    const v = curveOf(m), trim = (/** @type {boolean} */ back) => { let d = 0; while (d < 1) { const p = along(v, back ? v.len - d : d); if (clearOfRoads(p.x, p.y) >= 0) break; d += 0.05; } return d; };
    const ta = trim(false), tb = v.len - trim(true), n = Math.max(1, Math.ceil((tb - ta) * 4)), P = Array.from({ length: n + 1 }, (_, i) => along(v, ta + ((tb - ta) * i) / n));
    const line = (/** @type {number} */ ox, /** @type {number} */ oy) => { c.beginPath(); P.forEach((p, i) => (i ? c.lineTo(p.x + ox, p.y + oy) : c.moveTo(p.x + ox, p.y + oy))); c.stroke(); };
    c.lineCap = ta || tb < v.len ? 'butt' : 'round';
    c.strokeStyle = theme().shadow;
    c.lineWidth = 0.66;
    line(0.15, 0.25);
    // pilares
    c.fillStyle = '#6d28d9';
    for (let d = ta + 1; d < tb; d += 1.5) { const p = along(v, d); c.fillRect(p.x - 0.05, p.y, 0.1, 0.2); }
    c.strokeStyle = '#7c3aed';
    c.lineWidth = 0.6;
    line(0, 0);
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 0.035;
    c.setLineDash([0.2, 0.16]);
    line(0, 0);
    c.setLineDash([]);
  }
}

/** @param {Ctx} c */
function drawVehicles(c) {
  const t = theme();
  const ring = (/** @type {any} */ v, /** @type {number} */ r) => {
    if (ui.selected !== v) return;
    c.strokeStyle = '#facc15';
    c.lineWidth = 0.06;
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
  };
  for (const car of game.cars) {
    if (car.state === 'IDLE' || car.lot) continue; // no desenho clássico, quem está no pátio fica dentro do prédio
    const w = 0.39, h = 0.18;
    c.save();
    c.translate(car.x, car.y);
    c.rotate(car.angle);
    ring(car, 0.32);
    c.fillStyle = t.shadow;
    rr(c, -w / 2 + 0.04, -h / 2 + 0.05, w, h, 0.07); c.fill();
    c.fillStyle = looks.car[car.purpose === 'WORK' ? 0 : 1];
    rr(c, -w / 2, -h / 2, w, h, 0.07); c.fill();
    c.fillStyle = 'rgba(15,23,42,0.55)';
    c.fillRect(w * 0.06, -h * 0.34, w * 0.16, h * 0.68);
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect(-w * 0.3, -h * 0.3, w * 0.3, h * 0.6);
    if (ui.dark) {
      c.fillStyle = 'rgba(253,224,71,0.85)';
      c.fillRect(w / 2 - 0.02, -h / 2 + 0.02, 0.03, 0.05);
      c.fillRect(w / 2 - 0.02, h / 2 - 0.07, 0.03, 0.05);
    }
    c.restore();
  }
  for (const tr of game.trucks) {
    if (tr.lot) continue;
    if (tr.rig) { // carreta: baú articulado atrás do cavalo
      c.save(); c.translate(tr.x, tr.y);
      c.save(); c.rotate(tr.angle); ring(tr, 0.5); c.fillStyle = '#ea580c'; rr(c, -0.14, -0.115, 0.29, 0.23, 0.05); c.fill(); c.fillStyle = 'rgba(15,23,42,0.5)'; c.fillRect(0.09, -0.09, 0.04, 0.18); c.restore();
      c.translate(-Math.cos(tr.angle) * RIG.pin, -Math.sin(tr.angle) * RIG.pin); c.rotate(tr.tow);
      c.fillStyle = tr.cargo > 0 ? '#f8fafc' : '#94a3b8'; rr(c, -RIG.rear, -0.12, RIG.rear + 0.04, 0.24, 0.03); c.fill(); c.strokeStyle = '#d97706'; c.lineWidth = 0.03; c.stroke();
      c.restore(); continue;
    }
    const w = 0.68, h = 0.24;
    c.save();
    c.translate(tr.x, tr.y);
    c.rotate(tr.angle);
    ring(tr, 0.5);
    c.fillStyle = t.shadow;
    rr(c, -w / 2 + 0.05, -h / 2 + 0.06, w, h, 0.08); c.fill();
    c.fillStyle = tr.cargo > 0 ? '#f8fafc' : '#94a3b8';
    rr(c, -w * 0.48, -h * 0.48, w * 0.64, h * 0.96, 0.05); c.fill();
    c.strokeStyle = '#d97706';
    c.lineWidth = 0.03;
    c.stroke();
    c.fillStyle = tr.role === 'farm' ? '#4d7c0f' : tr.role === 'depot' ? '#2563eb' : '#ea580c';
    rr(c, w * 0.2, -h * 0.44, w * 0.28, h * 0.88, 0.06); c.fill();
    c.fillStyle = 'rgba(15,23,42,0.5)';
    c.fillRect(w * 0.36, -h * 0.32, w * 0.07, h * 0.64);
    c.restore();
  }
  for (const b of game.buses) {
    const w = 0.88, h = 0.24;
    c.save();
    c.translate(b.x, b.y);
    c.rotate(b.angle);
    ring(b, 0.5);
    c.fillStyle = t.shadow;
    rr(c, -w / 2 + 0.05, -h / 2 + 0.06, w, h, 0.08); c.fill();
    c.fillStyle = b.line.color;
    rr(c, -w / 2, -h / 2, w, h, 0.08); c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 0.03;
    c.stroke();
    for (let i = 0; i < b.passengers.length; i++) {
      c.fillStyle = b.passengers[i].purpose === 'WORK' ? '#fbbf24' : '#38bdf8';
      c.beginPath(); c.arc(-w * 0.3 + i * w * 0.11, 0, 0.045, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }
}

/** @param {Ctx} c */
function drawCursor(c) {
  drawWhere(c, ui.tool, ui.hover, (x, y) => ({ x, y }), 1);
  const hv = ui.tool === 'depot' && ui.hover ? nearestYard(ui.hover.x, ui.hover.y) || ui.hover : ui.hover;
  if (!hv || !game.running || ui.tool === 'pan') return;
  const erase = ui.tool === 'erase';
  c.strokeStyle = erase ? '#ef4444' : '#2563eb';
  c.fillStyle = erase ? 'rgba(239,68,68,0.12)' : 'rgba(37,99,235,0.1)';
  c.lineWidth = 0.05;
  if (ui.tool === 'depot') rr(c, hv.x - 0.94, hv.y + 0.06, 2.88, 0.88, 0.18); else rr(c, hv.x + 0.06, hv.y + 0.06, 0.88, 0.88, 0.18);
  c.fill();
  c.stroke();
  const from = ui.tool === 'motorway' ? ui.motorwayStart : ui.tool === 'bus' ? pendingStop : null;
  if (from) {
    c.strokeStyle = ui.tool === 'bus' ? '#10b981' : '#8b5cf6';
    c.lineWidth = 0.08;
    c.setLineDash([0.18, 0.18]);
    c.beginPath(); c.moveTo(from.x + 0.5, from.y + 0.5); c.lineTo(hv.x + 0.5, hv.y + 0.5); c.stroke();
    c.setLineDash([]);
  }
}

/** Avisos em pixels de tela: prédio sem estrada e textos flutuantes. @param {Ctx} c */
function drawOverlay(c) {
  const t = theme();
  const blink = Math.floor(performance.now() / 500) % 2 === 0;
  const px = Math.max(16, Math.min(26, cam.z * 0.6));
  for (const b of [...game.homes, ...works()]) {
    if (isConnected(b) || game.time - b.bornAt < 4 || !blink) continue;
    const s = view.tilt ? worldToScreen(b.x + 0.5, b.y + 0.4 - ('deep' in b && b.deep ? 0.8 : 0), 'entrance' in b ? 1.3 : 1.05) : worldToScreen(b.x + 0.5, b.y - ('entrance' in b ? 0.55 : 0.15));
    c.fillStyle = '#ef4444';
    c.beginPath(); c.arc(s.x, s.y, px / 2, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2;
    c.stroke();
    // ícone de estrada
    c.strokeStyle = '#ffffff';
    c.lineWidth = Math.max(1.5, px * 0.1);
    c.beginPath();
    c.moveTo(s.x - px * 0.18, s.y + px * 0.26); c.lineTo(s.x - px * 0.08, s.y - px * 0.26);
    c.moveTo(s.x + px * 0.18, s.y + px * 0.26); c.lineTo(s.x + px * 0.08, s.y - px * 0.26);
    c.stroke();
  }
  // ícones sobre o mapa: greve e incidente
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const badge = (/** @type {number} */ wx, /** @type {number} */ wy, /** @type {string} */ icon, /** @type {string} */ ring) => {
    const s = worldToScreen(wx, wy, 0.45);
    const r = px * 0.62;
    c.fillStyle = t.panel;
    c.beginPath(); c.arc(s.x, s.y, r, 0, Math.PI * 2); c.fill();
    c.strokeStyle = ring;
    c.lineWidth = 2.5;
    c.stroke();
    c.font = `${Math.round(r * 1.15)}px system-ui, sans-serif`;
    c.fillText(icon, s.x, s.y + 1);
  };
  for (const f of game.factories) if (onStrike(f)) badge(f.x + 0.5, f.y - (f.deep ? 1.4 : 0.6), '✊', '#ef4444');
  if (game.chain > 1 && blink) for (const f of game.factories) if (f.raw <= 0 && f.goods < f.maxGoods) badge(f.x + 0.5, f.y - (f.deep ? 1.4 : 0.6), '🌾', '#f59e0b');
  if (game.economy) for (const b of works()) { // prédio ampliado: estrelas na placa
    if (!b.lvl || cam.z < 16) continue;
    const s = worldToScreen(b.x + 0.04, b.y + 0.86, 0.05);
    c.font = `700 ${Math.round(Math.max(9, cam.z * 0.26))}px system-ui, sans-serif`; c.lineWidth = 3; c.strokeStyle = 'rgba(15,23,42,.75)';
    c.strokeText('★'.repeat(b.lvl), s.x, s.y); c.fillStyle = '#facc15'; c.fillText('★'.repeat(b.lvl), s.x, s.y);
  }
  const wetEdge = [...game.edges.values()].find((e) => e.flooded);
  if (wetEdge && blink) badge((wetEdge.a.x + wetEdge.b.x) / 2 + 0.5, (wetEdge.a.y + wetEdge.b.y) / 2 + 0.1, '🌊', '#0ea5e9');
  const inc = incidentEdge();
  if (inc && blink) badge((inc.a.x + inc.b.x) / 2 + 0.5, (inc.a.y + inc.b.y) / 2 + 0.1, inc.blocked === 'ponte' ? '🚧' : '💥', '#ef4444');

  for (const s of game.shops) { // pedido em andamento, em cima da loja
    const left = orderLeft(s), o = game.order;
    if (!left || !o) continue;
    const p = worldToScreen(s.x + 0.5, s.y - 0.1, 1.15), text = `📦 ${o.got}/${o.need} · ${Math.ceil(o.left)}s`;
    c.font = '700 13px Inter, system-ui, sans-serif';
    const w = c.measureText(text).width + 16, y = p.y - 20;
    c.fillStyle = t.panel; c.strokeStyle = o.left < 25 ? '#ef4444' : '#f59e0b'; c.lineWidth = 2;
    rr(c, p.x - w / 2, y - 12, w, 24, 12); c.fill(); c.stroke();
    c.fillStyle = ui.dark ? '#f8fafc' : '#0f172a'; c.fillText(text, p.x, y + 1);
  }
  if (!view.tilt) { drawZones(c); drawBends(c); drawCityNames(c); c.textAlign = 'center'; c.textBaseline = 'middle'; }
  c.font = `700 ${Math.round(Math.max(11, Math.min(16, cam.z * 0.4)))}px Inter, system-ui, sans-serif`;
  for (const ft of texts) {
    const s = worldToScreen(ft.x, ft.y, 0.7);
    c.globalAlpha = Math.max(0, ft.life);
    c.lineWidth = 3;
    c.strokeStyle = t.panel;
    c.strokeText(ft.text, s.x, s.y);
    c.fillStyle = ft.color;
    c.fillText(ft.text, s.x, s.y);
  }
  c.globalAlpha = 1;
  drawPointers(c);
  drawHand(c);
}

/** A mãozinha percorre o caminho a construir, em pixels: vale para o mapa 3D e para o clássico. @param {Ctx} c */
function drawHand(c) {
  const way = tutorialDrag().map((p) => worldToScreen(p.x + 0.5, p.y + 0.5));
  if (way.length < 2) return;
  const seg = way.slice(1).map((p, i) => Math.hypot(p.x - way[i].x, p.y - way[i].y)), t = (performance.now() / 2600) % 1;
  let d = Math.min(1, Math.max(0, (t - 0.12) / 0.7)) * seg.reduce((a, b) => a + b, 0), k = 0;
  while (k < seg.length - 1 && d > seg[k]) d -= seg[k++];
  const f = seg[k] ? Math.min(1, d / seg[k]) : 0, x = way[k].x + (way[k + 1].x - way[k].x) * f, y = way[k].y + (way[k + 1].y - way[k].y) * f;
  const line = () => { c.beginPath(); way.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke(); };
  c.save();
  c.lineCap = c.lineJoin = 'round'; c.setLineDash([0.1, 13]);
  c.lineWidth = 9; c.strokeStyle = 'rgba(37,99,235,.9)'; line(); c.lineWidth = 5; c.strokeStyle = '#fff'; line();
  c.fillStyle = 'rgba(37,99,235,.4)'; c.beginPath(); c.arc(x, y, 15, 0, Math.PI * 2); c.fill();
  c.font = '34px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'top'; c.fillStyle = '#000'; c.fillText('👆', x + 2, y - 3);
  c.restore();
}

/** Prédio esperando rua fora da tela: uma seta na borda mostra para que lado ele está. @param {Ctx} c */
function drawPointers(c) {
  if (game.mode !== 'scenarios' || !game.running) return;
  const m = 30, top = view.top + m + 34, bottom = view.h - view.bottom - m, cx = view.w / 2, cy = (top + bottom) / 2;
  for (const b of loose()) {
    const p = worldToScreen(b.x + 0.5, b.y + 0.5);
    if (p.x > 6 && p.x < view.w - 6 && p.y > view.top && p.y < view.h - view.bottom) continue;
    const dx = p.x - cx, dy = p.y - cy, k = Math.min((view.w / 2 - m) / Math.max(1, Math.abs(dx)), (bottom - top) / 2 / Math.max(1, Math.abs(dy))), x = cx + dx * k, y = cy + dy * k;
    c.save();
    c.translate(x, y);
    c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 8;
    c.fillStyle = '#2563eb'; c.beginPath(); c.arc(0, 0, 19, 0, Math.PI * 2); c.fill();
    c.shadowBlur = 0; c.rotate(Math.atan2(dy, dx));
    c.beginPath(); c.moveTo(29, 0); c.lineTo(17, -9); c.lineTo(17, 9); c.closePath(); c.fill();
    c.rotate(-Math.atan2(dy, dx));
    c.font = '18px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#000';
    c.fillText('tier' in b ? '🏠' : 'maxQueue' in b ? '🏪' : '🏭', 0, 1);
    c.restore();
  }
}

// gotas de chuva em pixels de tela
/** @type {{x:number,y:number,l:number}[]} */
const drops = [];
/** @param {Ctx} c */
function drawRain(c) {
  const { w, h } = view;
  while (drops.length < 140) drops.push({ x: Math.random() * w, y: Math.random() * h, l: 8 + Math.random() * 10 });
  c.fillStyle = ui.dark ? 'rgba(15,23,42,0.25)' : 'rgba(30,58,95,0.12)';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = ui.dark ? 'rgba(148,163,184,0.45)' : 'rgba(255,255,255,0.7)';
  c.lineWidth = 1.2;
  c.beginPath();
  for (const d of drops) {
    d.y += d.l * 0.9;
    d.x -= d.l * 0.25;
    if (d.y > h) { d.y = -d.l; d.x = Math.random() * (w + 60); }
    c.moveTo(d.x, d.y);
    c.lineTo(d.x - d.l * 0.25, d.y + d.l);
  }
  c.stroke();
}

/** @param {Ctx} c */
export function render(c) {
  const t = theme();
  const { w, h, dpr } = view;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (view.tilt) {
    // a cidade 3D está por baixo: aqui só entram marcas, avisos e números
    c.clearRect(0, 0, w, h);
    drawAbove(c, particles);
    if (eventOn('chuva')) drawRain(c);
    drawOverlay(c);
    return;
  }
  c.fillStyle = t.bg;
  c.fillRect(0, 0, w, h);

  const o = worldToScreen(0, 0);
  c.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * o.x, dpr * o.y);

  // terreno em cache, numa resolução proporcional ao zoom
  const res = Math.min(64, Math.max(12, 2 ** Math.ceil(Math.log2(cam.z * dpr))));
  const key = `${mapKey()}|${ui.dark}|${res}`;
  if (key !== terrainKey) {
    terrain = buildTerrain(res);
    terrainKey = key;
  }
  c.fillStyle = theme().shadow;
  c.fillRect(0.15, 0.2, COLS, ROWS);
  if (terrain) c.drawImage(terrain, 0, 0, COLS, ROWS);

  if (treesMap !== mapKey()) plantTrees();
  const busy = occupiedCells();
  for (const tr of trees) {
    if (busy.has(cellKey(Math.floor(tr.x), Math.floor(tr.y)))) continue;
    c.fillStyle = t.trunkShadow;
    c.beginPath(); c.arc(tr.x + 0.05, tr.y + 0.07, tr.r, 0, Math.PI * 2); c.fill();
    c.fillStyle = t.tree[tr.c];
    c.beginPath(); c.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2); c.fill();
  }

  drawRoads(c);
  drawJunctions(c);
  drawTransit(c);
  drawHomes(c);
  drawFactories(c);
  drawFarmsAndDepots(c);
  drawShops(c);
  drawVehicles(c);

  for (const s of smoke) {
    c.globalAlpha = Math.max(0, s.life) * 0.5;
    c.fillStyle = ui.dark ? '#64748b' : '#cbd5e1';
    c.beginPath(); c.arc(s.x, s.y, s.r, 0, Math.PI * 2); c.fill();
  }
  for (const p of particles) {
    c.globalAlpha = Math.max(0, p.life);
    c.fillStyle = p.color;
    c.beginPath(); c.arc(p.x, p.y, p.size, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = 1;
  if (ui.selected && !('kind' in ui.selected)) {
    const b = ui.selected;
    c.strokeStyle = '#facc15';
    c.lineWidth = 0.07;
    c.setLineDash([0.15, 0.1]);
    c.beginPath(); c.arc(b.x + 0.5, b.y + ('deep' in b && b.deep ? 0 : 0.5), 'entrance' in b ? ('deep' in b && b.deep ? 1.7 : 1.25) : 0.55, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
  }
  // ruas alagadas: lâmina d'água sobre o asfalto, com reflexo que ondula
  const wave = performance.now() / 600;
  for (const e of game.edges.values()) {
    if (!e.flooded) continue;
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(56,189,248,0.75)';
    c.lineWidth = 0.5;
    c.beginPath(); c.moveTo(e.a.x + 0.5, e.a.y + 0.5); c.lineTo(e.b.x + 0.5, e.b.y + 0.5); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 0.04;
    c.setLineDash([0.1, 0.18]);
    c.lineDashOffset = -wave;
    c.beginPath(); c.moveTo(e.a.x + 0.5, e.a.y + 0.45); c.lineTo(e.b.x + 0.5, e.b.y + 0.45); c.stroke();
    c.setLineDash([]);
    c.lineDashOffset = 0;
  }
  // trecho fechado por incidente: faixa zebrada sobre a rua
  const inc = incidentEdge();
  if (inc) {
    c.lineCap = 'butt';
    c.lineWidth = 0.5;
    c.strokeStyle = '#ef4444';
    c.beginPath(); c.moveTo(inc.a.x + 0.5, inc.a.y + 0.5); c.lineTo(inc.b.x + 0.5, inc.b.y + 0.5); c.stroke();
    c.strokeStyle = '#ffffff';
    c.setLineDash([0.12, 0.12]);
    c.beginPath(); c.moveTo(inc.a.x + 0.5, inc.a.y + 0.5); c.lineTo(inc.b.x + 0.5, inc.b.y + 0.5); c.stroke();
    c.setLineDash([]);
    c.lineCap = 'round';
  }
  // destaque do tutorial
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
  for (const b of tutorialTargets()) {
    c.strokeStyle = `rgba(37,99,235,${0.45 + 0.5 * pulse})`;
    c.lineWidth = 0.09;
    const r = ('entrance' in b ? 1.35 : 0.6) + pulse * 0.12;
    c.beginPath(); c.arc(b.x + 0.5, b.y + 0.5, r, 0, Math.PI * 2); c.stroke();
    if ('entrance' in b) {
      c.fillStyle = `rgba(37,99,235,${0.35 + 0.4 * pulse})`;
      c.beginPath(); c.arc(b.entrance.x + 0.5, b.entrance.y + 0.5, 0.22, 0, Math.PI * 2); c.fill();
    }
  }
  drawCursor(c);

  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (ui.night > 0.02 && !ui.dark) { c.fillStyle = `rgba(12,22,58,${0.42 * ui.night})`; c.fillRect(0, 0, w, h); } // anoitecer na imagem clássica
  if (eventOn('chuva')) drawRain(c);
  drawOverlay(c);
}

/** Miniatura da cidade para a lista de saves (PNG pequeno em data URL). */
export function thumbnail() {
  const S = 4;
  const c = document.createElement('canvas');
  c.width = COLS * S;
  c.height = ROWS * S;
  const g = /** @type {Ctx} */ (c.getContext('2d'));
  const t = THEMES.light;
  g.scale(S, S);
  g.fillStyle = t.land;
  g.fillRect(0, 0, COLS, ROWS);
  g.fillStyle = t.water;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (isWater(x, y)) g.fillRect(x, y, 1, 1);
  g.strokeStyle = '#334155';
  g.lineCap = 'round';
  for (const e of game.edges.values()) {
    g.lineWidth = e.isAvenue ? 0.7 : 0.45;
    g.beginPath(); g.moveTo(e.a.x + 0.5, e.a.y + 0.5); g.lineTo(e.b.x + 0.5, e.b.y + 0.5); g.stroke();
  }
  g.strokeStyle = '#7c3aed';
  for (const m of game.motorways) {
    g.lineWidth = 0.5;
    g.beginPath(); for (const p of curveOf(m).pts) g.lineTo(p.x, p.y); g.stroke();
  }
  for (const h of game.homes) {
    g.fillStyle = h.tier >= 3 ? '#a03f33' : '#c4553a';
    g.fillRect(h.x + 0.1, h.y + 0.1, 0.8, 0.8);
  }
  g.fillStyle = ZONE_PALETTE.industrial.main;
  for (const f of game.factories) g.fillRect(f.x - 0.4, f.y - 0.1, 1.8, 1.2);
  g.fillStyle = '#84cc16';
  for (const f of game.farms) g.fillRect(f.x - 0.4, f.y - 0.1, 1.8, 1.2);
  g.fillStyle = '#3b82f6';
  for (const d of game.depots) g.fillRect(d.x - 0.4, d.y - 0.1, 1.8, 1.2);
  for (const s of game.shops) {
    g.fillStyle = ZONE_PALETTE[s.type].main;
    g.fillRect(s.x - 0.4, s.y - 0.1, 1.8, 1.2);
  }
  try { return c.toDataURL('image/png'); } catch { return ''; }
}
