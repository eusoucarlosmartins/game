// render.js — chão, pista riscada a giz, poças, pedrinhas, tampinhas e efeitos.
// A pista (que não muda) é desenhada uma vez numa imagem; a cada quadro só
// entram as tampinhas, a mira e os efeitos.
import { SURFACES } from './tracks.js';
import { pointAt, inRange } from './track.js';
import { checkpointsFor } from './race.js';
import { drawScenery, themeOf, GROUND } from './scenery.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
export const cam = { x: 0, y: 0, z: 30, w: 0, h: 0, dpr: 1 };
const MARGIN = 14; // cenário desenhado além da pista (unidades)
/** @type {{ track: any, canvas: HTMLCanvasElement, area: import('./scenery.js').Box } | null} */
let baked = null;

/** @param {number} w @param {number} h @param {number} dpr */
export function layout(w, h, dpr) {
  cam.w = w; cam.h = h; cam.dpr = dpr;
  cam.z = Math.max(18, Math.min(42, Math.min(w, h) / 13));
}
const sx = (/** @type {number} */ x) => (x - cam.x) * cam.z + cam.w / 2;
const sy = (/** @type {number} */ y) => (y - cam.y) * cam.z + cam.h / 2;
/** Tela → mundo. @param {number} px @param {number} py */
export const toWorld = (px, py) => ({ x: (px - cam.w / 2) / cam.z + cam.x, y: (py - cam.h / 2) / cam.z + cam.y });

/** Ruído simples (pontinhos) para textura do chão. @param {Ctx} c @param {number} w @param {number} h @param {string} col @param {number} n @param {number} size */
function speckle(c, w, h, col, n, size) {
  c.fillStyle = col;
  let s = 12345;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) { c.globalAlpha = 0.15 + r() * 0.35; c.beginPath(); c.arc(r() * w, r() * h, size * (0.4 + r()), 0, 7); c.fill(); }
  c.globalAlpha = 1;
}

/** Desenha a pista uma vez. @param {import('./track.js').Track} T */
function bake(T) {
  const B = { x0: T.bounds.x0 - MARGIN, y0: T.bounds.y0 - MARGIN, x1: T.bounds.x1 + MARGIN, y1: T.bounds.y1 + MARGIN };
  // pixels por unidade: menos nas pistas gigantes (o celular limita o tamanho da imagem)
  const PX = Math.min(22, Math.sqrt(7e6 / ((B.x1 - B.x0) * (B.y1 - B.y0))));
  const W = Math.ceil((B.x1 - B.x0) * PX), H = Math.ceil((B.y1 - B.y0) * PX);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = /** @type {Ctx} */ (cv.getContext('2d'));
  const S = SURFACES[T.def.surface];
  // chão em volta, conforme o lugar (rua, praça, praia, autódromo...)
  const theme = themeOf(T.def);
  c.fillStyle = GROUND[theme]; c.fillRect(0, 0, W, H);
  speckle(c, W, H, theme === 'jardim' || theme === 'f1' || theme === 'mato' || theme === 'brasil' ? '#2f6326' : theme === 'neve' ? '#94a3b833' : '#00000055', (W * H) / 260, 2.2);
  if (theme === 'f1') {
    // grama cortada em faixas
    c.fillStyle = 'rgba(255,255,255,0.06)';
    for (let x = 0; x < W; x += PX * 8) c.fillRect(x, 0, PX * 4, H);
  }
  if (theme === 'rua') {
    // placas de cimento da calçada
    c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 2;
    for (let x = 0; x < W; x += PX * 5) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y < H; y += PX * 5) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  }
  c.setTransform(PX, 0, 0, PX, -B.x0 * PX, -B.y0 * PX);
  const pathLine = () => { c.beginPath(); T.pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); };
  c.lineJoin = 'round'; c.lineCap = 'round';
  drawScenery(c, T, B);
  // sombra em volta: a pista "salta" do chão
  pathLine(); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = T.def.width + 1.7; c.stroke();
  if (theme === 'f1' || theme === 'brasil') {
    // zebras vermelhas e brancas
    pathLine(); c.strokeStyle = '#f8fafc'; c.lineWidth = T.def.width + 0.95; c.stroke();
    c.lineCap = 'butt'; c.setLineDash([0.9, 0.9]); c.strokeStyle = '#dc2626'; c.stroke(); c.setLineDash([]); c.lineCap = 'round';
  }
  // borda de giz (um pouco tremida, como desenhado à mão)
  pathLine(); c.strokeStyle = S.chalk; c.lineWidth = T.def.width + 0.18; c.stroke();
  pathLine(); c.strokeStyle = S.color; c.lineWidth = T.def.width - 0.06; c.stroke();
  // textura da pista
  c.save();
  pathLine(); c.lineWidth = T.def.width - 0.1; c.strokeStyle = 'rgba(0,0,0,0)'; c.stroke();
  c.restore();
  c.setTransform(1, 0, 0, 1, 0, 0);
  const tex = document.createElement('canvas'); tex.width = W; tex.height = H;
  const tc = /** @type {Ctx} */ (tex.getContext('2d'));
  speckle(tc, W, H, S.dark, (W * H) / 140, T.def.surface === 'grama' ? 1.6 : 2.6);
  if (T.def.surface === 'grama') speckle(tc, W, H, '#86c66d', (W * H) / 300, 1.2);
  // só onde é pista
  const mask = document.createElement('canvas'); mask.width = W; mask.height = H;
  const mc = /** @type {Ctx} */ (mask.getContext('2d'));
  mc.setTransform(PX, 0, 0, PX, -B.x0 * PX, -B.y0 * PX);
  mc.lineJoin = 'round'; mc.lineCap = 'round';
  mc.beginPath(); T.pts.forEach((p, i) => (i ? mc.lineTo(p.x, p.y) : mc.moveTo(p.x, p.y))); mc.closePath();
  mc.lineWidth = T.def.width - 0.1; mc.strokeStyle = '#000'; mc.stroke();
  tc.globalCompositeOperation = 'destination-in'; tc.drawImage(mask, 0, 0);
  c.drawImage(tex, 0, 0);
  c.setTransform(PX, 0, 0, PX, -B.x0 * PX, -B.y0 * PX);
  // trechos da pista com outro piso (terreno misturado)
  for (const g of T.def.segments || []) {
    const G = SURFACES[g.surface];
    c.lineJoin = 'round'; c.lineCap = 'butt';
    c.beginPath();
    let on = false;
    for (let k = 0; k <= T.pts.length; k++) {
      const p = T.pts[k % T.pts.length];
      if (inRange(T, T.cum[k % T.pts.length], g)) { if (on) c.lineTo(p.x, p.y); else { c.moveTo(p.x, p.y); on = true; } }
      else on = false;
    }
    c.strokeStyle = G.color; c.lineWidth = T.def.width - 0.08; c.stroke();
    c.setLineDash([0.08, 0.5]); c.strokeStyle = G.dark; c.lineWidth = T.def.width * 0.85; c.stroke(); c.setLineDash([]);
  }
  // subidas (sombra e setas escuras) e descidas (claras)
  for (const g of T.def.slopes || []) {
    const up = g.grade > 0;
    const from = g.from * T.length, to = (g.to < g.from ? g.to + 1 : g.to) * T.length;
    for (let s = from + 1; s < to - 0.5; s += 2.2) {
      const p = pointAt(T, s);
      c.save(); c.translate(p.x, p.y); c.rotate(p.a);
      c.fillStyle = up ? 'rgba(0,0,0,0.13)' : 'rgba(255,255,255,0.13)';
      c.fillRect(-1.1, -T.def.width / 2, 2.2, T.def.width);
      c.strokeStyle = up ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.6)'; c.lineWidth = 0.16;
      c.beginPath(); c.moveTo(-0.4, -0.9); c.lineTo(0.3, 0); c.lineTo(-0.4, 0.9); c.stroke();
      c.restore();
    }
    const p0 = pointAt(T, from + 0.6);
    c.save(); c.translate(p0.x, p0.y); c.rotate(p0.a + Math.PI / 2);
    c.fillStyle = up ? '#7c2d12' : '#1e3a8a'; c.font = 'bold 0.75px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(up ? '⬆ SUBIDA' : '⬇ DESCIDA', 0, 0);
    c.restore();
  }
  // rampas de salto
  for (const j of T.def.jumps || []) {
    const p = pointAt(T, j.at * T.length);
    c.save(); c.translate(p.x, p.y); c.rotate(p.a);
    const w = T.def.width * 0.92;
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(-0.9, -w / 2 + 0.15, 1.9, w);
    c.fillStyle = '#b45309'; c.fillRect(-1, -w / 2, 1.8, w);
    c.strokeStyle = '#78350f'; c.lineWidth = 0.08;
    for (let k = -1; k <= 0.8; k += 0.45) { c.beginPath(); c.moveTo(k, -w / 2); c.lineTo(k, w / 2); c.stroke(); }
    c.fillStyle = '#fde047'; c.beginPath(); c.moveTo(0.5, 0); c.lineTo(-0.4, -0.6); c.lineTo(-0.4, 0.6); c.fill();
    c.restore();
  }
  // poças e trechos de outro piso
  for (const p of T.def.patches || []) {
    const P = SURFACES[p.surface];
    c.fillStyle = P.color;
    c.beginPath();
    for (let k = 0; k <= 20; k++) { const a = (k / 20) * Math.PI * 2, rr = p.r * (0.88 + 0.12 * Math.sin(k * 2.7 + p.x)); c.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr); }
    c.fill();
    if (p.surface === 'lama') { c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.ellipse(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.35, p.r * 0.15, -0.5, 0, 7); c.fill(); }
  }
  // setinhas de giz mostrando o sentido
  c.strokeStyle = S.chalk; c.lineWidth = 0.14; c.globalAlpha = 0.55;
  for (let s = 8; s < T.length - 4; s += 9) {
    const p = pointAt(T, s);
    c.save(); c.translate(p.x, p.y); c.rotate(p.a);
    c.beginPath(); c.moveTo(-0.6, -0.45); c.lineTo(0, 0); c.lineTo(-0.6, 0.45); c.stroke();
    c.restore();
  }
  c.globalAlpha = 1;
  // bandeirinhas (pontos de controle): linha tracejada de giz e bandeira
  checkpointsFor(T).forEach((q, k) => {
    c.save(); c.translate(q.x, q.y); c.rotate(q.a);
    c.strokeStyle = S.chalk; c.lineWidth = 0.12; c.setLineDash([0.35, 0.3]); c.globalAlpha = 0.8;
    c.beginPath(); c.moveTo(0, -T.def.width / 2); c.lineTo(0, T.def.width / 2); c.stroke();
    c.setLineDash([]); c.globalAlpha = 1;
    const fy = -T.def.width / 2 - 0.2;
    c.strokeStyle = '#1f2937'; c.lineWidth = 0.1;
    c.beginPath(); c.moveTo(0, fy); c.lineTo(0, fy - 1.3); c.stroke();
    c.fillStyle = '#ef4444'; c.beginPath(); c.moveTo(0, fy - 1.3); c.lineTo(0.9, fy - 1.05); c.lineTo(0, fy - 0.8); c.fill();
    c.rotate(-q.a);
    c.fillStyle = '#fff'; c.font = 'bold 0.7px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 0.15; c.strokeStyle = '#111';
    const tx = Math.cos(q.a) * 0 - Math.sin(q.a) * (fy - 1.9), ty = Math.sin(q.a) * 0 + Math.cos(q.a) * (fy - 1.9);
    c.strokeText(String(k + 1), tx, ty); c.fillText(String(k + 1), tx, ty);
    c.restore();
  });
  // largada/chegada quadriculada
  const p0 = pointAt(T, 0);
  c.save(); c.translate(p0.x, p0.y); c.rotate(p0.a);
  const w = T.def.width, n = 8, sq = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#111' : '#fff'; c.fillRect(-sq + j * sq, -w / 2 + i * sq, sq, sq); }
  c.restore();
  // pedrinhas
  for (const s of T.def.stones || []) {
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(s.x + 0.12, s.y + 0.15, s.r, s.r * 0.8, 0, 0, 7); c.fill();
    c.fillStyle = '#9ca3af'; c.beginPath(); c.ellipse(s.x, s.y, s.r, s.r * 0.85, 0.4, 0, 7); c.fill();
    c.fillStyle = '#d1d5db'; c.beginPath(); c.ellipse(s.x - s.r * 0.3, s.y - s.r * 0.3, s.r * 0.35, s.r * 0.25, 0.4, 0, 7); c.fill();
  }
  return { canvas: cv, area: B };
}

/** Tampinha (tampa de garrafa com serrilha e um adesivo no meio). @param {Ctx} c @param {any} cap @param {number} x @param {number} y @param {number} r @param {number} spin */
export function drawCap(c, cap, x, y, r, spin = 0) {
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(x + r * 0.18, y + r * 0.22, r, 0, 7); c.fill();
  c.save(); c.translate(x, y); c.rotate(spin);
  c.fillStyle = cap.color;
  c.beginPath();
  for (let k = 0; k < 42; k++) { const a = (k / 42) * Math.PI * 2, rr = k % 2 ? r : r * 0.9; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.closePath(); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = Math.max(1, r * 0.06); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.92)'; c.beginPath(); c.arc(0, 0, r * 0.66, 0, 7); c.fill();
  c.font = `${r * 0.95}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(cap.emblem, 0, r * 0.06);
  c.restore();
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.14, -0.6, 0, 7); c.fill();
}

/**
 * @param {Ctx} c @param {import('./race.js').Race} R @param {{ aim: number | null, power: number, fx: any[], t: number, follow: {x:number,y:number}, dt: number }} o
 */
export function render(c, R, o) {
  if (!baked || baked.track !== R.T) baked = { track: R.T, ...bake(R.T) };
  const k = o.dt > 0 ? 1 - Math.exp(-o.dt * 5) : 1;
  cam.x += (o.follow.x - cam.x) * k;
  cam.y += (o.follow.y - cam.y) * k;
  c.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  c.fillStyle = GROUND[themeOf(R.T.def)]; c.fillRect(0, 0, cam.w, cam.h);
  const B = baked.area;
  c.imageSmoothingEnabled = true;
  c.drawImage(baked.canvas, sx(B.x0), sy(B.y0), (B.x1 - B.x0) * cam.z, (B.y1 - B.y0) * cam.z);
  // rastro e efeitos
  for (const f of o.fx) {
    const a = Math.max(0, 1 - f.age / f.life);
    if (f.kind === 'dust') { c.fillStyle = `rgba(250,240,220,${a * 0.6})`; c.beginPath(); c.arc(sx(f.x), sy(f.y), cam.z * (0.3 + f.age * 1.2), 0, 7); c.fill(); }
    else if (f.kind === 'trail') { c.fillStyle = `rgba(255,255,255,${a * 0.35})`; c.beginPath(); c.arc(sx(f.x), sy(f.y), cam.z * 0.12, 0, 7); c.fill(); }
    else if (f.kind === 'text') {
      c.globalAlpha = a; c.font = `bold ${cam.z * 0.9}px 'Baloo 2', system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 5; c.strokeStyle = '#111'; c.strokeText(f.text, sx(f.x), sy(f.y) - f.age * cam.z);
      c.fillStyle = f.color || '#fff'; c.fillText(f.text, sx(f.x), sy(f.y) - f.age * cam.z); c.globalAlpha = 1;
    }
  }
  // mira: seta saindo da tampinha da vez
  const me = R.caps[R.turn];
  if (o.aim !== null && R.phase === 'aim') {
    const len = cam.z * (1.6 + o.power * 3.4);
    const x = sx(me.x), y = sy(me.y);
    c.save(); c.translate(x, y); c.rotate(o.aim);
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 4; c.setLineDash([8, 8]); c.lineDashOffset = -o.t * 30;
    c.beginPath(); c.moveTo(cam.z * 0.7, 0); c.lineTo(len, 0); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(len + 12, 0); c.lineTo(len - 4, -9); c.lineTo(len - 4, 9); c.fill();
    c.restore();
    c.strokeStyle = 'rgba(250,204,21,0.9)'; c.lineWidth = 3;
    c.beginPath(); c.arc(x, y, cam.z * 0.5 + 6 + Math.sin(o.t * 5) * 2, 0, 7); c.stroke();
  }
  // tampinhas (a da vez por cima)
  const order = R.caps.map((cp, i) => ({ cp, i })).sort((a, b) => (a.i === R.turn ? 1 : 0) - (b.i === R.turn ? 1 : 0));
  for (const { cp } of order) {
    // no ar: fica maior e a sombra se afasta
    const h = cp.air > 0 && cp.airT > 0 ? Math.sin(Math.PI * (1 - cp.air / cp.airT)) : 0;
    drawCap(c, cp, sx(cp.x), sy(cp.y) - h * cam.z * 0.6, cam.z * 0.5 * (1 + h * 0.45), /** @type {any} */ (cp).spin || 0);
  }
}
