// camera.js — zoom e deslocamento do mapa. O mundo é medido em células; a câmera
// diz quantos pixels de tela vale uma célula e qual ponto do mundo fica no centro
// da área livre (descontando as barras de cima e de baixo).
import { COLS, ROWS } from './config.js';

export const view = { w: 1, h: 1, dpr: 1, top: 0, bottom: 0 };
export const cam = { cx: COLS / 2, cy: ROWS / 2, z: 32, fit: 32 };

const PAD = 8;

/** Centro (em pixels) da área livre entre as barras. */
const freeCenter = () => ({ x: view.w / 2, y: view.top + (view.h - view.top - view.bottom) / 2 });

/** Zoom que mostra o mapa inteiro na área livre. */
function fitZoom() {
  const fw = (view.w - PAD * 2) / COLS;
  const fh = (view.h - view.top - view.bottom - PAD * 2) / ROWS;
  return Math.max(6, Math.min(fw, fh));
}

export const minZoom = () => cam.fit * 0.85;
// no celular a célula cabe em ~11px; deixa aproximar até uns 64px por célula
export const maxZoom = () => Math.max(cam.fit * 3, 64);

function clamp() {
  cam.z = Math.min(maxZoom(), Math.max(minZoom(), cam.z));
  const fw = (view.w / cam.z) / 2, fh = ((view.h - view.top - view.bottom) / cam.z) / 2;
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
 * @param {{x:number,y:number}} [focus]
 */
export function resetCamera(focus) {
  cam.fit = fitZoom();
  const freeH = view.h - view.top - view.bottom - PAD * 2;
  cam.z = Math.max(cam.fit, Math.min(freeH / ROWS, cam.fit * 2.2));
  cam.cx = focus && cam.z > cam.fit * 1.05 ? focus.x : COLS / 2;
  cam.cy = focus && cam.z > cam.fit * 1.05 ? focus.y : ROWS / 2;
  clamp();
}

/** @param {number} wx @param {number} wy */
export function worldToScreen(wx, wy) {
  const c = freeCenter();
  return { x: (wx - cam.cx) * cam.z + c.x, y: (wy - cam.cy) * cam.z + c.y };
}

/** @param {number} sx @param {number} sy */
export function screenToWorld(sx, sy) {
  const c = freeCenter();
  return { x: (sx - c.x) / cam.z + cam.cx, y: (sy - c.y) / cam.z + cam.cy };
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
  cam.cy -= dy / cam.z;
  clamp();
}

/** Segue suavemente um ponto do mundo. @param {number} wx @param {number} wy @param {number} k 0–1 */
export function follow(wx, wy, k) {
  cam.cx += (wx - cam.cx) * k;
  cam.cy += (wy - cam.cy) * k;
  clamp();
}
