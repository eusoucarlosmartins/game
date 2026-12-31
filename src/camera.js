// camera.js — zoom e deslocamento do mapa. O mundo é medido em células; a câmera
// diz quantos pixels de tela vale uma célula e qual ponto do mundo fica no centro
// da área livre (descontando as barras de cima e de baixo).
import { COLS, ROWS } from './config.js';

// tilt = cidade em 3D: a câmera fica inclinada, olhando do sul para o norte
export const view = { w: 1, h: 1, dpr: 1, top: 0, bottom: 0, tilt: false };
export const cam = { cx: COLS / 2, cy: ROWS / 2, z: 32, fit: 32 };

const PAD = 8;

/** Centro (em pixels) da área livre entre as barras. */
const freeCenter = () => ({ x: view.w / 2, y: view.top + (view.h - view.top - view.bottom) / 2 });

// ---- câmera inclinada ----
/** Distância focal, em pixels. */
export const focal = () => view.h * 2.1;
/** Inclinação: de longe é quase um mapa; de perto deita mais. 0 = visto de cima. */
export const pitch = () => (view.tilt ? 0.58 + 0.16 * Math.min(1, Math.max(0, (cam.z - 12) / 40)) : 0);
/** Onde o centro do mapa aparece na tela. */
export { freeCenter };

/** Zoom que mostra o mapa inteiro na área livre. */
function fitZoom() {
  const fw = (view.w - PAD * 2) / COLS;
  const fh = (view.h - view.top - view.bottom - PAD * 2) / ROWS / (view.tilt ? 0.86 : 1);
  return Math.max(6, Math.min(fw, fh) * (view.tilt ? 0.94 : 1));
}

export const minZoom = () => cam.fit * 0.85;
// no celular a célula cabe em ~11px; deixa aproximar até uns 64px por célula
export const maxZoom = () => Math.max(cam.fit * 3, 64);

function clamp() {
  cam.z = Math.min(maxZoom(), Math.max(minZoom(), cam.z));
  const fw = (view.w / cam.z) / 2, fh = ((view.h - view.top - view.bottom) / cam.z) / 2 / Math.cos(pitch());
  // pode passar um pouco da borda, mas nunca perder o mapa de vista
  cam.cx = Math.min(COLS + fw - 2, Math.max(-fw + 2, cam.cx));
  cam.cy = Math.min(ROWS + fh - 2, Math.max(-fh + 2, cam.cy));
  if (fw * 2 >= COLS) cam.cx = Math.min(Math.max(cam.cx, COLS - fw), fw);
  if (fh * 2 >= ROWS) cam.cy = Math.min(Math.max(cam.cy, ROWS - fh), fh);
}

/** @param {number} w @param {number} h @param {number} dpr @param {number} top @param {number} bottom */
export function setViewport(w, h, dpr, top, bottom) {
  const first = view.w === 1;
  const oldFit = cam.fit;
  Object.assign(view, { w, h, dpr, top, bottom });
  cam.fit = fitZoom();
  if (first) resetCamera();
  else {
    cam.z *= cam.fit / oldFit;
    clamp();
  }
}

/**
 * Enquadra o mapa. Em tela estreita (celular em pé) o mapa inteiro fica minúsculo:
 * aí abre mais perto, centrado em `focus` (o miolo da cidade).
 * @param {{x:number,y:number}} [focus] @param {boolean} [close] começo de partida: no mapa gigante, abre já perto da cidade
 */
export function resetCamera(focus, close) {
  cam.fit = fitZoom();
  const freeH = view.h - view.top - view.bottom - PAD * 2;
  cam.z = Math.max(cam.fit, Math.min(freeH / ROWS, cam.fit * 2.2));
  if (view.tilt && view.h < 520) cam.z = Math.max(cam.z, cam.fit * 1.7); // celular deitado: abre mais perto
  if (close && focus && COLS > 50) cam.z = Math.max(cam.z, cam.fit * 1.9, 24);
  cam.cx = focus && cam.z > cam.fit * 1.05 ? focus.x : COLS / 2;
  cam.cy = focus && cam.z > cam.fit * 1.05 ? focus.y : ROWS / 2;
  clamp();
}

/** Começo de fase no celular: enquadra todos os prédios, com folga para o pátio e os portões. @param {{x:number,y:number}[]} list */
export function frameAll(list) {
  if (!list.length || view.w > 700) return;
  const xs = list.map((b) => b.x), ys = list.map((b) => b.y), x0 = Math.min(...xs) - 1.7, x1 = Math.max(...xs) + 2.7, y0 = Math.min(...ys) - 2.6, y1 = Math.max(...ys) + 2.6;
  const z = Math.min((view.w - 12) / (x1 - x0), (view.h - view.top - view.bottom) / (y1 - y0) / Math.cos(pitch()), 44);
  if (z < 9) return; // cidade espalhada demais: melhor começar perto do miolo
  cam.z = z; cam.cx = (x0 + x1) / 2; cam.cy = (y0 + y1) / 2;
  clamp();
}

/** Ponto do mapa → tela; `up` é a altura acima do chão, em células (só no 3D). @param {number} wx @param {number} wy @param {number} [up] */
export function worldToScreen(wx, wy, up = 0) {
  const c = freeCenter(), dx = wx - cam.cx, dy = wy - cam.cy;
  if (!view.tilt) return { x: dx * cam.z + c.x, y: dy * cam.z + c.y };
  const f = focal(), p = pitch(), s = Math.sin(p), k = Math.cos(p), depth = f / cam.z - dy * s - up * k;
  return { x: c.x + (f * dx) / depth, y: c.y + (f * (dy * k - up * s)) / depth };
}

/** @param {number} sx @param {number} sy */
export function screenToWorld(sx, sy) {
  const c = freeCenter();
  if (!view.tilt) return { x: (sx - c.x) / cam.z + cam.cx, y: (sy - c.y) / cam.z + cam.cy };
  const f = focal(), p = pitch(), v = (sy - c.y) / f, dy = (v * f) / cam.z / (Math.cos(p) + v * Math.sin(p));
  return { x: cam.cx + ((sx - c.x) / f) * (f / cam.z - dy * Math.sin(p)), y: cam.cy + dy };
}

/** Zoom mantendo parado o ponto sob (sx, sy). @param {number} sx @param {number} sy @param {number} factor */
export function zoomAt(sx, sy, factor) {
  const before = screenToWorld(sx, sy);
  cam.z *= factor;
  clamp();
  const after = screenToWorld(sx, sy);
  cam.cx += before.x - after.x;
  cam.cy += before.y - after.y;
  clamp();
}

/** @param {number} factor */
export function zoomCenter(factor) {
  const c = freeCenter();
  zoomAt(c.x, c.y, factor);
}

/** Arrasta o mapa (pixels de tela). @param {number} dx @param {number} dy */
export function panBy(dx, dy) {
  cam.cx -= dx / cam.z;
  cam.cy -= dy / cam.z / Math.cos(pitch());
  clamp();
}

/** Segue suavemente um ponto do mundo. @param {number} wx @param {number} wy @param {number} k 0–1 */
export function follow(wx, wy, k) {
  cam.cx += (wx - cam.cx) * k;
  cam.cy += (wy - cam.cy) * k;
  clamp();
}
