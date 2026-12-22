// render.js — o campo visto de cima: chão e enfeites de cada lugar, casinhas,
// crianças, bola (com sombra mostrando a altura), mira e anel da rebatida.
import { GROUNDS, bounds } from './venues.js';
import { baseY, IDEAL, CASINHA } from './match.js';
import { drawAround, drawDetails, AROUND } from './scenery.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
export const cam = { x: 0, y: 4, s: 30, w: 0, h: 0, dpr: 1, flip: 1 };
const PX = 18; // pixels por metro na imagem do campo
/** @type {{ id: string, c: HTMLCanvasElement, x0: number, y0: number } | null} */
let baked = null;

/** @param {number} w @param {number} h @param {number} dpr */
export function layout(w, h, dpr) { cam.w = w; cam.h = h; cam.dpr = dpr; }
const sx = (/** @type {number} */ x, /** @type {number} */ y) => cam.w / 2 + (x - cam.x) * cam.s * cam.flip + 0 * y;
const sy = (/** @type {number} */ y) => cam.h / 2 - (y - cam.y) * cam.s * cam.flip;
/** Tela → mundo. @param {number} px @param {number} py */
export const toWorld = (px, py) => ({ x: (px - cam.w / 2) / (cam.s * cam.flip) + cam.x, y: -(py - cam.h / 2) / (cam.s * cam.flip) + cam.y });

/** Pontinhos de textura. @param {Ctx} c @param {number} w @param {number} h @param {string} col @param {number} n @param {number} sz */
function speckle(c, w, h, col, n, sz) {
  c.fillStyle = col;
  let s = 99;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) { c.globalAlpha = 0.15 + r() * 0.3; c.beginPath(); c.arc(r() * w, r() * h, sz * (0.5 + r()), 0, 7); c.fill(); }
  c.globalAlpha = 1;
}
/** @param {Ctx} c */
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

/** Desenha o lugar uma vez (em metros, y para cima). @param {import('./venues.js').Venue} V */
function bake(V) {
  const B = bounds(V), M = 16;
  const x0 = B.x0 - M, y0 = B.y0 - M, W = (B.x1 - B.x0 + 2 * M) * PX, H = (B.y1 - B.y0 + 2 * M) * PX;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(W); cv.height = Math.ceil(H);
  const c = /** @type {Ctx} */ (cv.getContext('2d'));
  // mundo → imagem (y para cima)
  c.setTransform(PX, 0, 0, -PX, -x0 * PX, H + y0 * PX);
  const G = GROUNDS[V.ground];
  // em volta do campo
  c.fillStyle = AROUND[V.id] || '#555'; c.fillRect(x0, y0, W / PX, H / PX);
  c.fillStyle = G.color; c.fillRect(B.x0, B.y0, B.x1 - B.x0, B.y1 - B.y0);
  for (const p of V.patches || []) { c.fillStyle = GROUNDS[p.ground].color; c.fillRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h); }
  c.setTransform(1, 0, 0, 1, 0, 0);
  speckle(c, W, H, G.dark, (W * H) / 220, 2);
  c.setTransform(PX, 0, 0, -PX, -x0 * PX, H + y0 * PX);
  drawDetails(c, V, B);
  // enfeites de cada lugar
  if (V.id === 'quintal') {
    c.fillStyle = '#b45309'; // muro de tijolo em volta
    for (const [x, y, w, h] of [[B.x0 - 0.5, B.y0, 0.5, B.y1 - B.y0], [B.x1, B.y0, 0.5, B.y1 - B.y0], [B.x0 - 0.5, B.y1, B.x1 - B.x0 + 1, 0.5]]) c.fillRect(x, y, w, h);
    c.fillStyle = '#e5e7eb'; c.fillRect(B.x0 - 1, B.y0 - 3, B.x1 - B.x0 + 2, 3); // a casa
    c.fillStyle = '#dc2626'; c.fillRect(B.x0 - 1, B.y0 - 3, B.x1 - B.x0 + 2, 0.6);
    // varal
    const v = V.obstacles.find((o) => o.id === 'varal');
    if (v && v.w) {
      c.strokeStyle = '#f8fafc'; c.lineWidth = 0.06;
      c.beginPath(); c.moveTo(v.x - v.w / 2, v.y); c.lineTo(v.x + v.w / 2, v.y); c.stroke();
      const cols = ['#ef4444', '#3b82f6', '#facc15', '#22c55e'];
      for (let k = 0; k < 6; k++) { c.fillStyle = cols[k % 4]; c.fillRect(v.x - v.w / 2 + 0.8 + k * 1.3, v.y - 0.5, 0.7, 0.5); }
    }
  } else if (V.id === 'rua') {
    // calçadas e casas dos dois lados
    for (const side of [-1, 1]) {
      const xe = side < 0 ? B.x0 : B.x1;
      c.fillStyle = '#d1d5db'; c.fillRect(side < 0 ? xe - 1.6 : xe, B.y0 - M, 1.6, B.y1 - B.y0 + 2 * M);
      const cols = ['#fde68a', '#bfdbfe', '#fecaca', '#bbf7d0', '#e9d5ff'];
      for (let k = 0, y = B.y0 - M; y < B.y1 + M; k++, y += 9) {
        c.fillStyle = cols[(k + (side > 0 ? 2 : 0)) % cols.length];
        c.fillRect(side < 0 ? xe - 7.6 : xe + 1.6, y + 0.3, 6, 8.4);
        c.fillStyle = '#b91c1c'; c.fillRect(side < 0 ? xe - 7.6 : xe + 6.6, y + 0.3, 1, 8.4);
      }
    }
    // faixa no meio da rua
    c.strokeStyle = '#fde047'; c.lineWidth = 0.15; c.setLineDash([1.5, 1.5]);
    c.beginPath(); c.moveTo(0, B.y0); c.lineTo(0, B.y1); c.stroke(); c.setLineDash([]);
  } else if (V.id === 'praca') {
    c.strokeStyle = '#a16207'; c.lineWidth = 0.4;
    c.strokeRect(B.x0 + 0.3, B.y0 + 0.3, B.x1 - B.x0 - 0.6, B.y1 - B.y0 - 0.6);
  } else if (V.id === 'praia') {
    // mar do lado direito
    c.fillStyle = '#38bdf8'; c.fillRect(B.x1, B.y0 - M, M, B.y1 - B.y0 + 2 * M);
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 0.15;
    for (let y = B.y0 - M; y < B.y1 + M; y += 2) { c.beginPath(); c.arc(B.x1 + 0.6, y, 0.6, -Math.PI / 2, Math.PI / 2); c.stroke(); }
  }
  drawAround(c, V, B, { x0, y0, x1: x0 + W / PX, y1: y0 + H / PX });
  // obstáculos com forma
  for (const o of V.obstacles) {
    if (o.id === 'varal') continue;
    const col = { bounce: '#78716c', penalty: '#b91c1c', bonus: '#16a34a', lost: '#1d4ed8', stuck: '#7c3aed' }[o.effect];
    if (o.id.startsWith('arvore')) { c.fillStyle = '#166534'; c.beginPath(); c.arc(o.x, o.y, /** @type {number} */ (o.r), 0, 7); c.fill(); c.fillStyle = '#22c55e'; c.beginPath(); c.arc(o.x - 0.2, o.y + 0.2, /** @type {number} */ (o.r) * 0.7, 0, 7); c.fill(); continue; }
    if (o.id === 'chafariz') { c.fillStyle = '#94a3b8'; c.beginPath(); c.arc(o.x, o.y, /** @type {number} */ (o.r), 0, 7); c.fill(); c.fillStyle = '#38bdf8'; c.beginPath(); c.arc(o.x, o.y, /** @type {number} */ (o.r) * 0.8, 0, 7); c.fill(); continue; }
    if (o.id.startsWith('carro')) { c.fillStyle = o.id === 'carro1' ? '#dc2626' : '#2563eb'; rr(c, o.x - /** @type {number} */ (o.w) / 2, o.y - /** @type {number} */ (o.h) / 2, /** @type {number} */ (o.w), /** @type {number} */ (o.h), 0.5); c.fill(); c.fillStyle = '#bae6fd'; c.fillRect(o.x - 0.7, o.y - 0.4, 1.4, 1.3); continue; }
    if (o.id.startsWith('janela')) { c.fillStyle = '#7dd3fc'; c.fillRect(o.x - 0.2, o.y - 1, 0.4, 2); c.strokeStyle = '#fff'; c.lineWidth = 0.08; c.strokeRect(o.x - 0.2, o.y - 1, 0.4, 2); continue; }
    c.globalAlpha = 0.25; c.fillStyle = col;
    if (o.r) { c.beginPath(); c.arc(o.x, o.y, o.r, 0, 7); c.fill(); } else if (o.w && o.h) c.fillRect(o.x - o.w / 2, o.y - o.h / 2, o.w, o.h);
    c.globalAlpha = 1;
  }
  // bases: círculo de giz e linha entre elas
  c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 0.07;
  for (const y of [0, V.L]) { c.beginPath(); c.arc(0, y, 0.7, 0, 7); c.stroke(); }
  c.setLineDash([0.3, 0.3]); c.beginPath(); c.moveTo(0, 0.7); c.lineTo(0, V.L - 0.7); c.stroke(); c.setLineDash([]);
  c.beginPath(); c.moveTo(-0.6, V.L / 2); c.lineTo(0.6, V.L / 2); c.stroke();
  return { id: V.id, c: cv, x0, y0, w: W / PX, h: H / PX };
}

/** Espuma do mar indo e voltando. @param {Ctx} c @param {import('./venues.js').Venue} V @param {number} t */
function drawSurf(c, V, t) {
  const B = bounds(V);
  for (let n = 0; n < 2; n++) {
    const off = 0.25 + Math.sin(t * 1.4 + n * 2.5) * 0.3 + n * 1.6;
    c.strokeStyle = n ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.85)'; c.lineWidth = Math.max(2, cam.s * 0.14);
    c.beginPath();
    for (let y = B.y0 - 8; y <= B.y1 + 8; y += 0.5) { const x = B.x1 + off + Math.sin(y * 1.3 + t * 2 + n) * 0.18; c.lineTo(sx(x, y), sy(y)); }
    c.stroke();
  }
}

/** Casinha (garrafa, lata ou tripé). @param {Ctx} c @param {number} x @param {number} y @param {string} kind @param {number} fallen 0 = em pé, 1 = caída */
function drawCasinha(c, x, y, kind, fallen, s) {
  c.save(); c.translate(x, y); c.rotate(fallen * 1.4);
  if (kind === 'lata') { c.fillStyle = '#dc2626'; rr(c, -s * 0.18, -s * 0.28, s * 0.36, s * 0.5, s * 0.05); c.fill(); c.fillStyle = '#e5e7eb'; c.fillRect(-s * 0.18, -s * 0.28, s * 0.36, s * 0.07); }
  else if (kind === 'garrafa') { c.fillStyle = 'rgba(56,189,248,0.85)'; rr(c, -s * 0.15, -s * 0.15, s * 0.3, s * 0.45, s * 0.1); c.fill(); c.fillRect(-s * 0.06, -s * 0.35, s * 0.12, s * 0.22); c.fillStyle = '#16a34a'; c.fillRect(-s * 0.07, -s * 0.4, s * 0.14, s * 0.07); }
  else { c.strokeStyle = '#92400e'; c.lineWidth = s * 0.06; for (const a of [-0.35, 0, 0.35]) { c.beginPath(); c.moveTo(0, -s * 0.35); c.lineTo(Math.sin(a) * s * 0.3, s * 0.25); c.stroke(); } }
  c.restore();
}

/** Criança vista de cima, com a camiseta do time. @param {Ctx} c */
function drawKid(c, x, y, color, s, bat, a = 0) {
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(x + s * 0.05, y + s * 0.08, s * 0.32, s * 0.24, 0, 0, 7); c.fill();
  c.fillStyle = color; c.beginPath(); c.ellipse(x, y, s * 0.3, s * 0.22, 0, 0, 7); c.fill();
  c.fillStyle = '#f2c094'; c.beginPath(); c.arc(x, y, s * 0.15, 0, 7); c.fill();
  c.fillStyle = '#4a2c17'; c.beginPath(); c.arc(x, y - s * 0.03, s * 0.13, Math.PI, 0); c.fill();
  if (bat) { c.save(); c.translate(x + s * 0.25, y); c.rotate(a); c.fillStyle = '#a16207'; rr(c, 0, -s * 0.05, s * 0.75, s * 0.1, s * 0.05); c.fill(); c.restore(); }
}

/**
 * @param {Ctx} c @param {import('./match.js').Match} m
 * @param {{ t: number, dt: number, aimX: number | null, ring: boolean, fx: any[], fallen: [number, number], swingAnim: number, follow: boolean }} o
 */
export function render(c, m, o) {
  const V = m.V;
  if (!baked || baked.id !== V.id) baked = /** @type {any} */ (bake(V));
  const bk = /** @type {any} */ (baked);
  // câmera: casinha alvo embaixo; na jogada, segue a bola
  cam.flip = m.toward === 0 ? 1 : -1;
  const tY = baseY(m, m.toward), dir = m.toward === 0 ? 1 : -1;
  let fx = 0, fy = tY + dir * (V.L * 0.42), s = Math.min(cam.w / 9, (cam.h - 230) / (V.L + 4.5));
  if (o.follow && (m.phase === 'play' || m.phase === 'dead')) {
    // enquadra a bola, as duas casinhas e quem corre atrás dela
    const pts = [{ x: m.ball.x, y: m.ball.y }, { x: 0, y: 0 }, { x: 0, y: V.L }, ...m.fielders];
    const x0 = Math.min(...pts.map((p) => p.x)) - 2.5, x1 = Math.max(...pts.map((p) => p.x)) + 2.5;
    const y0 = Math.min(...pts.map((p) => p.y)) - 2.5, y1 = Math.max(...pts.map((p) => p.y)) + 2.5;
    fx = (x0 + x1) / 2; fy = (y0 + y1) / 2;
    const availH = cam.h - 230, availW = cam.w - 16;
    s = Math.max(6, Math.min(s, availW / (x1 - x0), availH / (y1 - y0)));
    // a área livre fica entre a barra de cima (~80px) e os botões (~150px): desloca um pouco
    fy += (cam.flip * (150 - 80) / 2) / s * 0;
  }
  const k = o.dt > 0 ? 1 - Math.exp(-o.dt * 4) : 1;
  cam.x += (fx - cam.x) * k; cam.y += (fy - cam.y) * k; cam.s += (s - cam.s) * k;
  c.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  c.fillStyle = AROUND[V.id] || '#1f2937'; c.fillRect(0, 0, cam.w, cam.h);
  // campo (a imagem tem y para cima; com flip, gira 180°)
  c.save();
  c.translate(sx(bk.x0, 0), sy(bk.y0));
  c.scale(cam.flip, cam.flip);
  c.drawImage(bk.c, 0, -bk.h * cam.s, bk.w * cam.s, bk.h * cam.s);
  c.restore();
  const S = cam.s;
  if (V.id === 'praia') drawSurf(c, V, o.t);
  // emojis dos obstáculos
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const ob of V.obstacles) {
    if (ob.id.startsWith('arvore') || ob.id.startsWith('carro') || ob.id.startsWith('janela')) continue;
    c.font = `${Math.max(12, S * 0.9)}px system-ui`;
    if (ob.id === 'varal') continue;
    c.fillText(ob.emoji, sx(ob.x, ob.y), sy(ob.y));
  }
  // casinhas
  const kind = { quintal: 'garrafa', rua: 'lata', praca: 'tripe', praia: 'garrafa' }[V.id] || 'tripe';
  drawCasinha(c, sx(0, 0), sy(0), kind, o.fallen[0], S);
  drawCasinha(c, sx(0, V.L), sy(V.L), kind, o.fallen[1], S);
  // mira do arremesso
  if (o.aimX !== null && m.phase === 'aim') {
    const ax = sx(o.aimX, tY), ay = sy(tY);
    c.strokeStyle = 'rgba(250,204,21,0.95)'; c.lineWidth = 3;
    c.beginPath(); c.arc(ax, ay, S * 0.35, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(ax - S * 0.5, ay); c.lineTo(ax + S * 0.5, ay); c.moveTo(ax, ay - S * 0.5); c.lineTo(ax, ay + S * 0.5); c.stroke();
    c.setLineDash([6, 6]); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(sx(0.3, baseY(m, /** @type {0 | 1} */ (1 - m.toward))), sy(baseY(m, /** @type {0 | 1} */ (1 - m.toward)))); c.lineTo(ax, ay); c.stroke(); c.setLineDash([]);
  }
  // anel da rebatida: fecha quando a bola chega no ponto ideal
  if (o.ring && m.phase === 'pitch') {
    const iy = tY + dir * IDEAL;
    const left = (m.ball.y - iy) * dir; // metros que faltam
    const ix = sx(m.pitch.contact.x, iy), iyS = sy(iy);
    c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2;
    c.beginPath(); c.arc(ix, iyS, S * 0.45, 0, 7); c.stroke();
    const r = S * (0.45 + Math.max(0, left) * 0.5);
    c.strokeStyle = Math.abs(left) < 0.5 ? '#4ade80' : left > 0 ? '#facc15' : '#f87171'; c.lineWidth = 4;
    c.beginPath(); c.arc(ix, iyS, Math.max(4, r), 0, 7); c.stroke();
  }
  // rebatedores (nas casinhas ou cruzando) e quem arremessa/pega
  const bt = m.teams[m.bat], bw = m.teams[1 - m.bat];
  const run = m.run;
  const kk = run.crossing ? Math.min(1, run.ct / Math.max(0.01, (m.V.L / 4.6) + 0.4)) : 0;
  const side = run.side;
  for (let i = 0; i < 2; i++) {
    const from = (i + side) % 2 === 0 ? 0 : V.L, to = from === 0 ? V.L : 0;
    const y = run.crossing ? from + (to - from) * kk : from;
    const x = run.crossing ? (i ? 0.45 : -0.45) : -0.55;
    const swinging = !run.crossing && Math.abs(from - tY) < 0.1 && o.swingAnim > 0;
    drawKid(c, sx(x, y), sy(y), bt.color, S, true, swinging ? -2 + o.swingAnim * 3 : -0.6);
  }
  for (const f of m.fielders) drawKid(c, sx(f.x, f.y), sy(f.y), bw.color, S, false);
  // bola: sombra no chão e bola mais alta/maior conforme a altura
  const b = m.ball;
  if (m.phase !== 'aim') {
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(sx(b.x, b.y), sy(b.y), S * 0.12, S * 0.08, 0, 0, 7); c.fill();
    const lift = Math.min(3, b.z) * S * 0.35;
    const R = S * (0.11 + Math.min(4, b.z) * 0.025);
    c.fillStyle = '#facc15'; c.strokeStyle = '#a16207'; c.lineWidth = Math.max(1, S * 0.03);
    c.beginPath(); c.arc(sx(b.x, b.y), sy(b.y) - lift, Math.max(3, R), 0, 7); c.fill(); c.stroke();
  }
  // textos que sobem
  for (const f of o.fx) {
    const a = Math.max(0, 1 - f.age / f.life);
    c.globalAlpha = a; c.font = `bold ${Math.max(16, S * 0.8)}px 'Baloo 2', system-ui`;
    c.lineWidth = 5; c.strokeStyle = '#111'; c.fillStyle = f.color || '#fff';
    c.strokeText(f.text, sx(f.x, f.y), sy(f.y) - f.age * 40); c.fillText(f.text, sx(f.x, f.y), sy(f.y) - f.age * 40);
    c.globalAlpha = 1;
  }
  void CASINHA;
}
