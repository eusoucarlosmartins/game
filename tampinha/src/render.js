// render.js — chão, pista riscada a giz, poças, pedrinhas, tampinhas e efeitos.
// A pista (que não muda) é desenhada uma vez numa imagem; a cada quadro só
// entram as tampinhas, a mira e os efeitos.
import { SURFACES } from './tracks.js';
import { pointAt } from './track.js';
import { checkpointsFor } from './race.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
export const cam = { x: 0, y: 0, z: 30, w: 0, h: 0, dpr: 1 };
const PX = 22; // pixels por unidade na imagem da pista
/** @type {{ track: any, canvas: HTMLCanvasElement } | null} */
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
  const B = T.bounds;
  const W = Math.ceil((B.x1 - B.x0) * PX), H = Math.ceil((B.y1 - B.y0) * PX);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = /** @type {Ctx} */ (cv.getContext('2d'));
  const S = SURFACES[T.def.surface];
  // chão em volta: calçada para asfalto, terra para barro, gramado para grama
  const ground = T.def.surface === 'asfalto' ? '#9ca3af' : T.def.surface === 'grama' ? '#3f7d32' : '#8a5a33';
  c.fillStyle = ground; c.fillRect(0, 0, W, H);
  speckle(c, W, H, T.def.surface === 'grama' ? '#2f6326' : '#00000055', (W * H) / 260, 2.2);
  if (T.def.surface === 'asfalto') {
    // placas de cimento da calçada
    c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 2;
    for (let x = 0; x < W; x += PX * 5) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y < H; y += PX * 5) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  }
  c.setTransform(PX, 0, 0, PX, -B.x0 * PX, -B.y0 * PX);
  const pathLine = () => { c.beginPath(); T.pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); };
  c.lineJoin = 'round'; c.lineCap = 'round';
  // borda de giz (um pouco tremida, como desenhado à mão)
  pathLine(); c.strokeStyle = S.chalk; c.lineWidth = T.def.width + 0.36; c.stroke();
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
  return cv;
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
  if (!baked || baked.track !== R.T) baked = { track: R.T, canvas: bake(R.T) };
  const k = o.dt > 0 ? 1 - Math.exp(-o.dt * 5) : 1;
  cam.x += (o.follow.x - cam.x) * k;
  cam.y += (o.follow.y - cam.y) * k;
  c.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  c.fillStyle = '#1f2937'; c.fillRect(0, 0, cam.w, cam.h);
  const B = R.T.bounds;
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
  for (const { cp } of order) drawCap(c, cp, sx(cp.x), sy(cp.y), cam.z * 0.5, /** @type {any} */ (cp).spin || 0);
}
