// input.js — joystick na tela (aparece onde o polegar encosta, na metade
// esquerda), botões de chutar e de poder, e teclado (setas/WASD, espaço, shift).
import { screenToWorldDir } from './render.js';

export const pad = { jx: 0, jy: 0, kick: false, power: false };
/** @type {Set<string>} */
const keys = new Set();
let kickQueued = false, powerQueued = false;

/** Comando atual no mundo (o chute e o poder disparam uma vez por toque). */
export function readInput() {
  let jx = pad.jx, jy = pad.jy;
  const kx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
  const ky = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
  if (kx || ky) {
    const d = Math.hypot(kx, ky);
    jx = kx / d;
    jy = ky / d;
  }
  const dir = jx || jy ? screenToWorldDir(jx, jy) : { x: 0, y: 0 };
  const out = { x: dir.x, y: dir.y, kick: kickQueued || pad.kick, power: powerQueued };
  kickQueued = false;
  powerQueued = false;
  return out;
}

/** @param {HTMLElement} stick área do joystick @param {HTMLElement} knob @param {HTMLElement} base @param {HTMLElement} kickBtn @param {HTMLElement} powerBtn */
export function attachInput(stick, knob, base, kickBtn, powerBtn) {
  let id = -1, cx = 0, cy = 0;
  const R = 56;
  const move = (/** @type {PointerEvent} */ e) => {
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    pad.jx = dx / R;
    pad.jy = dy / R;
  };
  // segurar o dedo abriria a lupa de texto do iPhone
  const noLens = (/** @type {TouchEvent} */ e) => { if (e.cancelable) e.preventDefault(); };
  stick.addEventListener('touchstart', noLens, { passive: false });
  stick.addEventListener('pointerdown', (e) => {
    if (id !== -1) return;
    id = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    cx = e.clientX;
    cy = e.clientY;
    base.style.left = `${cx - stick.getBoundingClientRect().left}px`;
    base.style.top = `${cy - stick.getBoundingClientRect().top}px`;
    base.classList.add('on');
    move(e);
  });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = (/** @type {PointerEvent} */ e) => {
    if (e.pointerId !== id) return;
    id = -1;
    pad.jx = pad.jy = 0;
    knob.style.transform = '';
    base.classList.remove('on');
  };
  stick.addEventListener('pointerup', end);
  stick.addEventListener('pointercancel', end);

  // botões: dispara no toque (não no soltar) para ser rápido
  const hold = (/** @type {HTMLElement} */ el, /** @type {(v: boolean) => void} */ set) => {
    el.addEventListener('touchstart', noLens, { passive: false });
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); el.classList.add('down'); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, () => { set(false); el.classList.remove('down'); });
  };
  hold(kickBtn, (v) => { pad.kick = v; if (v) kickQueued = true; });
  hold(powerBtn, (v) => { if (v) powerQueued = true; });

  window.addEventListener('keydown', (e) => {
    if (/** @type {HTMLElement} */ (e.target).closest('input')) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'j') { e.preventDefault(); kickQueued = true; }
    else if (k === 'shift' || k === 'k') powerQueued = true;
    else keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); pad.jx = pad.jy = 0; });
}
