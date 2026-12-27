// input.js — joystick na metade esquerda da tela, botões Correr (segurar) e
// Usar (toque), e teclado: setas/WASD, Shift corre, Espaço/E usa.
export const pad = { jx: 0, jy: 0, run: false };
/** @type {Set<string>} */
const keys = new Set();
let useQueued = false;
let toyQueued = false;

/** Comando atual (o "usar" dispara uma vez por toque). */
export function readInput() {
  let x = pad.jx, y = pad.jy;
  const kx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
  const ky = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
  if (kx || ky) { const d = Math.hypot(kx, ky); x = kx / d; y = ky / d; }
  const out = { x, y, run: pad.run || keys.has('shift'), use: useQueued, toy: toyQueued };
  useQueued = toyQueued = false;
  return out;
}

export function clearInput() { keys.clear(); pad.jx = pad.jy = 0; pad.run = false; useQueued = toyQueued = false; }

/** @param {HTMLElement} stick @param {HTMLElement} knob @param {HTMLElement} base @param {HTMLElement} runBtn @param {HTMLElement} useBtn @param {HTMLElement} toyBtn */
export function attachInput(stick, knob, base, runBtn, useBtn, toyBtn) {
  let id = -1, cx = 0, cy = 0;
  const R = 56;
  const move = (/** @type {PointerEvent} */ e) => {
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    pad.jx = dx / R; pad.jy = dy / R;
  };
  // segurar o dedo abriria a lupa de texto do iPhone
  for (const el of [stick, runBtn, useBtn, toyBtn]) el.addEventListener('touchstart', (/** @type {TouchEvent} */ e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  stick.addEventListener('pointerdown', (e) => {
    if (id !== -1) return;
    id = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    cx = e.clientX; cy = e.clientY;
    const r = stick.getBoundingClientRect();
    base.style.left = `${cx - r.left}px`;
    base.style.top = `${cy - r.top}px`;
    base.classList.add('on');
    move(e);
  });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = (/** @type {PointerEvent} */ e) => {
    if (e.pointerId !== id) return;
    id = -1; pad.jx = pad.jy = 0;
    knob.style.transform = '';
    base.classList.remove('on');
  };
  stick.addEventListener('pointerup', end);
  stick.addEventListener('pointercancel', end);

  runBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); pad.run = true; runBtn.classList.add('down'); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) runBtn.addEventListener(t, () => { pad.run = false; runBtn.classList.remove('down'); });
  useBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); useQueued = true; });
  toyBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); toyQueued = true; });

  window.addEventListener('keydown', (e) => {
    if (/** @type {HTMLElement} */ (e.target).closest('input, .modal')) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'e' || k === 'enter') { e.preventDefault(); useQueued = true; }
    else if (k === 'q') toyQueued = true;
    else keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', clearInput);
}
