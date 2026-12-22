// render.js — desenha o campo visto de cima. Cada jogador vê o próprio time
// atacando "para a frente": para a direita com o aparelho deitado, para cima
// com ele em pé. `view` guarda essa transformação e a usa também no joystick.
import { FIELD, CORNER, POWER_COOLDOWN } from './sim.js';
import { CREATURE_BY_ID } from './creatures.js';

/** @typedef {CanvasRenderingContext2D} Ctx */

export const TEAM = [
  { main: '#2563eb', dark: '#1e3a8a', light: '#93c5fd' },
  { main: '#ef4444', dark: '#991b1b', light: '#fca5a5' },
];

export const view = { w: 1, h: 1, dpr: 1, me: /** @type {0 | 1} */ (0), portrait: false, s: 10, ox: 0, oy: 0, top: 0, bottom: 0 };

/** Recalcula escala e posição do campo. @param {number} w @param {number} h @param {number} dpr @param {number} top @param {number} bottom */
export function layout(w, h, dpr, top, bottom) {
  Object.assign(view, { w, h, dpr, top, bottom });
  view.portrait = h > w * 1.1;
  const fw = FIELD.w + FIELD.goalDepth * 2 + 4, fh = FIELD.h + 4;
  const availW = w, availH = h - top - bottom;
  const [ww, hh] = view.portrait ? [fh, fw] : [fw, fh];
  view.s = Math.min(availW / ww, availH / hh);
  view.ox = (w - (view.portrait ? FIELD.h : FIELD.w) * view.s) / 2;
  view.oy = top + (availH - (view.portrait ? FIELD.w : FIELD.h) * view.s) / 2;
}

/** Matriz mundo → tela (sem o dpr). */
function matrix() {
  const { s, ox, oy, me, portrait } = view;
  if (!portrait) return me === 0 ? [s, 0, 0, s, ox, oy] : [-s, 0, 0, -s, ox + s * FIELD.w, oy + s * FIELD.h];
  return me === 0 ? [0, -s, s, 0, ox, oy + s * FIELD.w] : [0, s, -s, 0, ox + s * FIELD.h, oy];
}

/** Ponto do mundo na tela. @param {number} x @param {number} y */
export function toScreen(x, y) {
  const [a, b, c, d, e, f] = matrix();
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}

/** Joystick da tela → direção no mundo. @param {number} jx @param {number} jy */
export function screenToWorldDir(jx, jy) {
  const [a, b, c, d] = matrix();
  // inversa da parte linear (escala some porque é só direção)
  const det = a * d - b * c;
  return { x: (d * jx - c * jy) / det * view.s, y: (-b * jx + a * jy) / det * view.s };
}

// ---------- peças ----------
/** @param {Ctx} c @param {number} x @param {number} y @param {number} w @param {number} h @param {number} r */
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** @param {Ctx} c */
function drawField(c) {
  const W = FIELD.w, H = FIELD.h;
  // gramado com faixas
  c.save();
  rr(c, 0, 0, W, H, CORNER);
  c.clip();
  for (let i = 0; i < 10; i++) {
    c.fillStyle = i % 2 ? '#3f9b4b' : '#46a853';
    c.fillRect((i * W) / 10, 0, W / 10 + 0.1, H);
  }
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,0.9)';
  c.lineWidth = 0.45;
  rr(c, 0.6, 0.6, W - 1.2, H - 1.2, CORNER - 0.6);
  c.stroke();
  c.beginPath(); c.moveTo(W / 2, 0.6); c.lineTo(W / 2, H - 0.6); c.stroke();
  c.beginPath(); c.arc(W / 2, H / 2, 8, 0, Math.PI * 2); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.9)';
  c.beginPath(); c.arc(W / 2, H / 2, 0.6, 0, Math.PI * 2); c.fill();
  // áreas
  for (const [x0, dir] of [[0.6, 1], [W - 0.6, -1]]) {
    c.strokeRect(Math.min(x0, x0 + dir * 14), H / 2 - 15, 14, 30);
    c.strokeRect(Math.min(x0, x0 + dir * 5), H / 2 - 9, 5, 18);
    c.beginPath(); c.arc(x0 + dir * 10, H / 2, 0.5, 0, Math.PI * 2); c.fill();
  }
  // gols com rede
  const g0 = FIELD.goalTop, g1 = FIELD.goalBottom, D = FIELD.goalDepth;
  for (const [x, dir, team] of [[0, -1, 0], [W, 1, 1]]) {
    const gx = Math.min(x, x + dir * D);
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.fillRect(gx, g0, D, g1 - g0);
    c.strokeStyle = 'rgba(255,255,255,0.45)';
    c.lineWidth = 0.12;
    for (let i = 0; i <= D; i += 1) { c.beginPath(); c.moveTo(gx + i, g0); c.lineTo(gx + i, g1); c.stroke(); }
    for (let j = g0; j <= g1; j += 1) { c.beginPath(); c.moveTo(gx, j); c.lineTo(gx + D, j); c.stroke(); }
    c.strokeStyle = TEAM[/** @type {number} */ (team)].main;
    c.lineWidth = 0.9;
    c.beginPath(); c.moveTo(x, g0); c.lineTo(x + dir * D, g0); c.lineTo(x + dir * D, g1); c.lineTo(x, g1); c.stroke();
    c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(x, g0, 0.7, 0, Math.PI * 2); c.arc(x, g1, 0.7, 0, Math.PI * 2); c.fill();
  }
}

/**
 * O estádio em volta: pista, placas, arquibancada com torcida e refletores.
 * @param {Ctx} c @param {number} t
 */
function drawStadium(c, t) {
  const W = FIELD.w, H = FIELD.h, GAP = FIELD.goalDepth + 1.5;
  c.fillStyle = '#1f6b3a'; c.fillRect(-GAP, -3.5, W + GAP * 2, H + 7);
  // placas coloridas rente ao gramado
  const ads = ['#f59e0b', '#2563eb', '#e11d48', '#f8fafc', '#7c3aed'];
  for (let x = 0, k = 0; x < W; x += 10, k++) {
    c.fillStyle = ads[k % ads.length]; c.fillRect(x + 0.2, -3.2, 9.6, 1.6); c.fillRect(x + 0.2, H + 1.6, 9.6, 1.6);
  }
  // arquibancadas: fileiras de torcedores (os azuis de um lado, os vermelhos do outro)
  const fans = ['#fde047', '#f8fafc', '#fb923c', '#4ade80', '#e879f9'];
  for (let row = 0; row < 7; row++) {
    const off = 3.6 + row * 2.4, offGoal = GAP + row * 2.4;
    c.fillStyle = row % 2 ? '#334155' : '#3f4d63';
    c.fillRect(-offGoal - 2.4, -off - 2.4, W + (offGoal + 2.4) * 2, 2.4);
    c.fillRect(-offGoal - 2.4, H + off, W + (offGoal + 2.4) * 2, 2.4);
    c.fillRect(-offGoal - 2.4, -off, 2.4, H + off * 2);
    c.fillRect(W + offGoal, -off, 2.4, H + off * 2);
    const fan = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ i) => {
      const seed = (i * 131 + row * 977) % 97;
      if (seed % 9 === 0) return;
      const team = x < W / 2 ? TEAM[0] : TEAM[1];
      c.fillStyle = seed % 3 ? (seed % 2 ? team.main : team.light) : fans[seed % fans.length];
      const hop = Math.max(0, Math.sin(t * 3 + seed)) * 0.25;
      c.beginPath(); c.arc(x, y - hop, 0.75, 0, Math.PI * 2); c.fill();
    };
    for (let x = -offGoal, i = 0; x <= W + offGoal; x += 2.1, i++) { fan(x, -off - 1.2, i); fan(x, H + off + 1.2, i + 50); }
    for (let y = -off + 1, i = 0; y <= H + off - 1; y += 2.1, i++) { fan(-offGoal - 1.2, y, i + 100); fan(W + offGoal + 1.2, y, i + 150); }
  }
  // refletores nos cantos
  for (const [x, y] of [[-GAP - 1, -5], [W + GAP + 1, -5], [-GAP - 1, H + 5], [W + GAP + 1, H + 5]]) {
    c.fillStyle = 'rgba(254,249,195,0.18)'; c.beginPath(); c.arc(x, y, 6, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fef9c3'; c.beginPath(); c.arc(x, y, 1.6, 0, Math.PI * 2); c.fill();
  }
}

/** Monstrinho (o jogador). @param {Ctx} c @param {string} id @param {number} t @param {number} [dx] */
function drawCreature(c, id, t, dx = -2.4) {
  const cr = CREATURE_BY_ID[id];
  const bob = Math.sin(t * 8) * 0.12;
  c.save();
  c.translate(dx, bob);
  // corpo
  c.fillStyle = cr.color;
  c.strokeStyle = cr.dark;
  c.lineWidth = 0.18;
  c.beginPath(); c.arc(0, 0, 1.25, 0, Math.PI * 2); c.fill(); c.stroke();
  // detalhe de cada um
  c.fillStyle = cr.dark;
  if (id === 'faisca') {
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(-0.2, s * 0.6); c.lineTo(-1.6, s * 1.6); c.lineTo(-0.7, s * 0.4); c.fill(); }
  } else if (id === 'gotinha') {
    c.fillStyle = cr.light;
    c.beginPath(); c.moveTo(-0.6, 0); c.lineTo(-1.9, 0); c.lineTo(-0.6, 0.5); c.fill();
  } else if (id === 'brasinha') {
    c.fillStyle = '#facc15';
    c.beginPath(); c.moveTo(-1.1, -0.4); c.quadraticCurveTo(-2.4 - Math.sin(t * 20) * 0.3, 0, -1.1, 0.4); c.fill();
  } else {
    c.fillStyle = cr.dark;
    c.beginPath(); c.ellipse(-0.4, 0, 0.9, 0.4, 0, 0, Math.PI * 2); c.fill();
  }
  // olhos
  c.fillStyle = '#ffffff';
  for (const s of [-1, 1]) { c.beginPath(); c.arc(0.55, s * 0.45, 0.32, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#111827';
  for (const s of [-1, 1]) { c.beginPath(); c.arc(0.65, s * 0.45, 0.16, 0, Math.PI * 2); c.fill(); }
  c.restore();
}

/** @param {Ctx} c @param {import('./sim.js').Player} p @param {number} t @param {boolean} mine */
function drawPlayer(c, p, t, mine) {
  const team = TEAM[p.side];
  c.save();
  c.translate(p.x, p.y);
  // sombra
  c.fillStyle = 'rgba(0,0,0,0.22)';
  c.beginPath(); c.ellipse(0.4, 0.6, 2.6, 2.3, 0, 0, Math.PI * 2); c.fill();
  // efeitos
  if (p.slow > 0) {
    c.fillStyle = 'rgba(125,211,252,0.35)';
    c.strokeStyle = 'rgba(255,255,255,0.7)';
    c.lineWidth = 0.2;
    c.beginPath(); c.arc(0, 0, 4.2 + Math.sin(t * 6) * 0.2, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  if (mine) {
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = 0.25;
    c.setLineDash([0.6, 0.5]);
    c.beginPath(); c.arc(0, 0, 4.3, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
  }
  c.rotate(p.a);
  if (p.dash > 0) {
    c.strokeStyle = 'rgba(250,204,21,0.8)';
    c.lineWidth = 0.35;
    for (const y of [-1.2, 0, 1.2]) { c.beginPath(); c.moveTo(-2.6, y); c.lineTo(-6.5 - Math.random() * 2, y); c.stroke(); }
  }
  if (p.fire > 0) {
    c.fillStyle = `rgba(251,146,60,${0.35 + Math.sin(t * 14) * 0.15})`;
    c.beginPath(); c.arc(1.2, 0, 2.8, 0, Math.PI * 2); c.fill();
  }
  // pezinhos: alternam enquanto corre
  const stride = Math.sin((p.x + p.y) * 0.9) * Math.min(1, p.v / 8) * 0.9;
  c.fillStyle = '#1f2937';
  for (const s of [-1, 1]) { c.beginPath(); c.ellipse(stride * s, s * 1.15, 0.75, 0.45, 0, 0, Math.PI * 2); c.fill(); }
  // camisa do time (anel) e o monstrinho por cima
  c.fillStyle = team.main;
  c.strokeStyle = team.dark;
  c.lineWidth = 0.3;
  c.beginPath(); c.arc(0, 0, 2.15, 0, Math.PI * 2); c.fill(); c.stroke();
  c.scale(1.35, 1.35);
  drawCreature(c, p.creature, t, 0);
  c.restore();
}

/** @param {Ctx} c @param {import('./sim.js').Match} m @param {number} t */
function drawBall(c, m, t) {
  const b = m.ball;
  if (b.fire > 0) {
    const sp = Math.hypot(b.vx, b.vy) || 1;
    for (let i = 1; i <= 6; i++) {
      c.fillStyle = `rgba(${i < 3 ? '250,204,21' : '249,115,22'},${0.5 - i * 0.07})`;
      c.beginPath(); c.arc(b.x - (b.vx / sp) * i * 1.1, b.y - (b.vy / sp) * i * 1.1, 1.5 - i * 0.12, 0, Math.PI * 2); c.fill();
    }
  }
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath(); c.arc(b.x + 0.35, b.y + 0.45, 1.5, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffffff';
  c.strokeStyle = '#1f2937';
  c.lineWidth = 0.15;
  c.beginPath(); c.arc(b.x, b.y, 1.5, 0, Math.PI * 2); c.fill(); c.stroke();
  // gomos que giram com a bola
  const spin = (b.x + b.y) * 0.9;
  c.fillStyle = '#1f2937';
  c.beginPath(); c.arc(b.x, b.y, 0.45, 0, Math.PI * 2); c.fill();
  for (let i = 0; i < 5; i++) {
    const a = spin + (i * Math.PI * 2) / 5;
    c.beginPath(); c.arc(b.x + Math.cos(a) * 1.05, b.y + Math.sin(a) * 1.05, 0.28, 0, Math.PI * 2); c.fill();
  }
  void t;
}

/** Cipó do Brotinho até a bola. @param {Ctx} c @param {import('./sim.js').Match} m */
function drawVines(c, m) {
  for (const p of m.players) {
    if (p.vine <= 0) continue;
    c.strokeStyle = '#16a34a';
    c.lineWidth = 0.5;
    c.beginPath();
    c.moveTo(p.x, p.y);
    const mx = (p.x + m.ball.x) / 2 + Math.sin(m.t * 20) * 1.5, my = (p.y + m.ball.y) / 2;
    c.quadraticCurveTo(mx, my, m.ball.x, m.ball.y);
    c.stroke();
  }
}

/** @param {Ctx} c @param {import('./sim.js').Match} m */
export function render(c, m) {
  const { w, h, dpr } = view;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = '#14532d';
  c.fillRect(0, 0, w, h);
  const [a, b, cc, d, e, f] = matrix();
  c.setTransform(a * dpr, b * dpr, cc * dpr, d * dpr, e * dpr, f * dpr);
  drawStadium(c, m.t);
  drawField(c);
  drawVines(c, m);
  const t = m.t;
  // quem está mais "embaixo" na tela é desenhado por último
  for (const p of [...m.players].sort((p1, p2) => toScreen(p1.x, p1.y).y - toScreen(p2.x, p2.y).y)) drawPlayer(c, p, t, p.side === view.me);
  drawBall(c, m, t);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/** Carga do poder (0–1) do jogador. @param {import('./sim.js').Player} p */
export const powerCharge = (p) => Math.min(1, p.power / POWER_COOLDOWN);

/** Retrato do monstrinho para a escolha no menu. @param {HTMLCanvasElement} cv @param {string} id */
export function drawCreatureIcon(cv, id) {
  const c = /** @type {Ctx} */ (cv.getContext('2d'));
  const px = cv.width;
  c.setTransform(px / 3.4, 0, 0, px / 3.4, px / 2, px / 2);
  c.rotate(-Math.PI / 2);
  drawCreature(c, id, 0, 0);
}
